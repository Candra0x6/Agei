import {
  type Action,
  type Address,
  type ErrorCode,
  type Hex,
  MOCK_STUDIO_ORIGIN,
  nodesOfType,
  PortError,
  readToolResult,
  TOKENS,
  toolNameFromSlug,
  triggerInputNames,
} from "@/lib/contracts";
import type { ConnectionProbe } from "@/lib/ports/types";
import { EXTERNAL_DELEGATE_B } from "./presets";
import { ACCOUNT_B, INVOICE_RECIPIENT } from "./accounts";
import { deriveDelegate, findAgent } from "./agent-records";
import { runAgent } from "./agent";
import { delay } from "./delay";
import { callToolAs, listToolsAs } from "./mcp";
import { newId } from "./ids";
import type { AgentRecord, MockWorld } from "./state";
import { bumpEpoch, getWorld, transact } from "./store";
import { clock } from "./clock";

export const SIMULATION_KINDS = ["pays_invoice", "swaps", "exceeds_cap", "after_revoke", "x402_external"] as const;
export type SimulationKind = (typeof SIMULATION_KINDS)[number];

export type SimulationTarget = { owner: Address; agentId: string | null };

export type SimulationResult = "executed" | "pending_approval" | "rejected" | "failed" | "settled";

export type SimulationOutcome =
  | { kind: "no_agent" }
  | { kind: "no_action"; needs: "transfer" | "swap" | "paid" }
  | {
      kind: "done";
      simulation: SimulationKind;
      agent: string;
      action: string;
      result: SimulationResult;
      code: ErrorCode | null;
      approvalId: string | null;
      transaction: Hex | null;
      message: string;
    };

const AMOUNTS: Record<"pays_invoice" | "swaps" | "exceeds_cap", string> = {
  pays_invoice: "0.03",
  swaps: "0.05",
  exceeds_cap: "0.20",
};

function hasNode(action: Action, type: "qusdc_transfer" | "qiedex_swap"): boolean {
  return nodesOfType(action.draftGraph, type).length > 0;
}

function liveAgents(world: MockWorld, owner: Address): AgentRecord[] {
  return world.agents.filter(
    (record) =>
      record.ownerAddress === owner &&
      record.delegateMode === "managed" &&
      record.chainStatus === "active" &&
      record.keyRevokedAt === null,
  );
}

function pickAgent(world: MockWorld, target: SimulationTarget): AgentRecord | null {
  const live = liveAgents(world, target.owner);
  if (target.agentId !== null) {
    const chosen = world.agents.find((record) => record.id === target.agentId && record.ownerAddress === target.owner);
    if (chosen) {
      return chosen;
    }
  }
  return live[0] ?? null;
}

function revokedAgentFor(owner: Address, actionId: string, template: AgentRecord | null): AgentRecord {
  const existing = getWorld().agents.find(
    (record) => record.ownerAddress === owner && record.keyRevokedAt !== null && record.allowedActionIds.includes(actionId),
  );
  if (existing) {
    return existing;
  }
  return transact((world) => {
    const id = newId(world, "agt");
    const record: AgentRecord = {
      id,
      ownerAddress: owner,
      label: "Revoked agent",
      delegateMode: "managed",
      delegateAddress: deriveDelegate(owner, id),
      keyHash: `revoked-${id}`,
      keyPrefix: "agei_live_rv00",
      keyExpiresAt: null,
      keyRevokedAt: clock.nowIso(),
      allowedActionIds: [actionId],
      grant: template
        ? { ...template.grant }
        : {
            token: TOKENS.QUSDC.address,
            perTxLimit: "50000",
            periodLimit: "100000",
            periodSeconds: 86_400,
            expiresAt: 0,
            templates: ["transfer", "swap"],
            recipients: [],
            recipientAllowlistOn: true,
            assetsOut: [TOKENS.WQIE.address],
            maxSlippageBps: 50,
          },
      chainStatus: "revoked",
      lastUsedAt: null,
      createdAt: clock.nowIso(),
    };
    world.agents.push(record);
    return record;
  });
}

function actionFor(world: MockWorld, agent: AgentRecord, type: "qusdc_transfer" | "qiedex_swap"): Action | null {
  for (const id of agent.allowedActionIds) {
    const action = world.actions.find((candidate) => candidate.id === id);
    if (action && action.status === "published" && hasNode(action, type)) {
      return action;
    }
  }
  return null;
}

function inputFor(action: Action, agent: AgentRecord, amount: string): Record<string, string> {
  const names = triggerInputNames(action.draftGraph);
  const recipient = agent.grant.recipients[0] ?? INVOICE_RECIPIENT;
  const input: Record<string, string> = {};
  for (const name of names) {
    input[name] = name === "to" ? recipient : amount;
  }
  return input;
}

async function runAsAgent(kind: "pays_invoice" | "swaps" | "exceeds_cap" | "after_revoke", agent: AgentRecord, action: Action): Promise<SimulationOutcome> {
  const amount = kind === "after_revoke" ? AMOUNTS.pays_invoice : AMOUNTS[kind];
  const url = `${MOCK_STUDIO_ORIGIN}/api/mcp/${agent.ownerAddress}`;
  const result = await callToolAs(agent, url, toolNameFromSlug(action.slug), inputFor(action, agent, amount));
  const outcome = readToolResult(result);
  bumpEpoch();
  const base = { kind: "done" as const, simulation: kind, agent: agent.label, action: action.name };
  if (outcome.kind === "pending_approval") {
    return { ...base, result: "pending_approval", code: null, approvalId: outcome.approvalId, transaction: null, message: outcome.summary };
  }
  if (outcome.kind === "ok") {
    const structured = outcome.output;
    const transaction =
      typeof structured === "object" && structured !== null ? Object.fromEntries(Object.entries(structured)).transaction : null;
    return {
      ...base,
      result: "executed",
      code: null,
      approvalId: null,
      transaction: typeof transaction === "string" ? (transaction as Hex) : null,
      message: `${action.name} ran for ${amount} QUSDC.`,
    };
  }
  if (outcome.kind === "error") {
    const refused = outcome.code === "unauthorized" || outcome.code === "policy_revoked" || outcome.code === "policy_expired";
    return {
      ...base,
      result: refused ? "rejected" : "failed",
      code: outcome.code,
      approvalId: null,
      transaction: null,
      message: outcome.message,
    };
  }
  return { ...base, result: "failed", code: "payment_required", approvalId: null, transaction: null, message: "The action asked for payment." };
}

async function runExternal(): Promise<SimulationOutcome> {
  const world = getWorld();
  const paid = world.actions.find((action) => action.status === "published" && action.pricing !== null);
  if (!paid) {
    return { kind: "no_action", needs: "paid" };
  }
  const lines: { kind: "step" | "ok" | "error"; text: string }[] = [];
  const hasGrant = world.grants.some((grant) => grant.owner === ACCOUNT_B && grant.agent === EXTERNAL_DELEGATE_B);
  await runAgent({
    actionId: paid.id,
    payer: hasGrant
      ? { kind: "delegate", owner: ACCOUNT_B, delegate: EXTERNAL_DELEGATE_B }
      : { kind: "self", owner: ACCOUNT_B },
    input: { address: ACCOUNT_B },
    repeat: 1,
    onLine: (line) => lines.push(line),
  });
  bumpEpoch();
  const last = lines.at(-1);
  const failed = last?.kind === "error";
  return {
    kind: "done",
    simulation: "x402_external",
    agent: "External agent",
    action: paid.name,
    result: failed ? "failed" : "settled",
    code: null,
    approvalId: null,
    transaction: null,
    message: last?.text ?? "No steps ran.",
  };
}

export async function runSimulation(kind: SimulationKind, target: SimulationTarget): Promise<SimulationOutcome> {
  if (kind === "x402_external") {
    return runExternal();
  }
  const world = getWorld();
  const agent = pickAgent(world, target);
  if (agent === null) {
    return { kind: "no_agent" };
  }
  const needs = kind === "swaps" ? "qiedex_swap" : "qusdc_transfer";
  if (kind === "after_revoke") {
    const published = world.actions.find(
      (candidate) => candidate.ownerAddress === target.owner && candidate.status === "published" && hasNode(candidate, "qusdc_transfer"),
    );
    if (!published) {
      return { kind: "no_action", needs: "transfer" };
    }
    return runAsAgent(kind, revokedAgentFor(target.owner, published.id, agent), published);
  }
  const action = actionFor(world, agent, needs);
  if (action === null) {
    return { kind: "no_action", needs: kind === "swaps" ? "swap" : "transfer" };
  }
  return runAsAgent(kind, agent, action);
}

export async function probeConnection(agentId: string): Promise<ConnectionProbe> {
  await delay("normal");
  const world = getWorld();
  const record = world.agents.find((candidate) => candidate.id === agentId);
  if (!record) {
    throw new PortError("not_found", "That agent no longer exists.");
  }
  const url = `${MOCK_STUDIO_ORIGIN}/api/mcp/${record.ownerAddress}`;
  findAgent(world, record.ownerAddress, agentId);
  if (record.keyHash === null) {
    throw new PortError("unauthorized", "This agent signs with its own key and has no MCP key.", { details: { reason: "unknown" } });
  }
  if (record.keyRevokedAt !== null) {
    throw new PortError("unauthorized", "This key was revoked.", { details: { reason: "revoked" } });
  }
  return { url, tools: listToolsAs(record, url).tools };
}
