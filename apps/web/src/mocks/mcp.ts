import type { McpPort, ToolListing } from "@/lib/ports/types";
import {
  type Action,
  type ActionVersion,
  type Address,
  type AgentTool,
  type ErrorCode,
  type ExecutionResult,
  explorerTxUrl,
  formatQusdcCompact,
  isWriteNode,
  MOCK_STUDIO_ORIGIN,
  type PaymentPayload,
  type PaymentRequired,
  PortError,
  type SettlementResponse,
  shortAddress,
  type ToolCallResult,
} from "@/lib/contracts";
import { authenticateKey, permissionsOf } from "./agent-records";
import { paymentRequiredFor, runAction } from "./calls";
import { clock } from "./clock";
import { delay } from "./delay";
import { latestVersion, toolDescriptionFor } from "./records";
import type { AgentRecord, MockWorld } from "./state";
import { getWorld, transact } from "./store";

const MCP_PATH = /^\/api\/mcp\/(0x[0-9a-fA-F]{40})\/?$/;

export const BUILTIN_TOOLS: readonly AgentTool[] = [
  {
    name: "agei_check_approval",
    title: "Check an approval",
    description:
      "Returns the status of an approval request, its transaction hash and its error code.\n\nMoves funds: no.\nPrice: free.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: "agei_get_permissions",
    title: "Get my permissions",
    description:
      "Returns this agent's caps, remaining budget, expiry, recipients and open approvals in plain words.\n\nMoves funds: no.\nPrice: free.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
];

export function parseMcpUrl(url: string): { owner: Address } {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new PortError("network_error", `"${url}" is not a valid address.`);
  }
  if (parsed.origin !== MOCK_STUDIO_ORIGIN) {
    throw new PortError("network_error", `Could not reach ${parsed.host}. The mock only serves ${MOCK_STUDIO_ORIGIN}.`);
  }
  const match = MCP_PATH.exec(parsed.pathname);
  if (!match || match[1] === undefined) {
    throw new PortError("not_found", "There is no MCP endpoint at this address.");
  }
  return { owner: match[1].toLowerCase() as Address };
}

function touch(id: string): void {
  transact((world) => {
    const record = world.agents.find((candidate) => candidate.id === id);
    if (record) {
      record.lastUsedAt = clock.nowIso();
    }
  });
}

export function authenticate(key: string): AgentRecord {
  const record = authenticateKey(getWorld(), key);
  touch(record.id);
  return record;
}

export function requireOwner(record: AgentRecord, url: string): void {
  const { owner } = parseMcpUrl(url);
  if (owner !== record.ownerAddress) {
    throw new PortError("unauthorized", "This key does not belong to that account.", { details: { reason: "unknown" } });
  }
}

type CallableAction = { action: Action; version: ActionVersion };

function publishedFor(world: MockWorld, record: AgentRecord): CallableAction[] {
  return record.allowedActionIds.flatMap((id) => {
    const action = world.actions.find((candidate) => candidate.id === id && candidate.ownerAddress === record.ownerAddress);
    if (!action || action.status !== "published") {
      return [];
    }
    const version = latestVersion(world, action.id);
    if (!version || version.pricing !== null) {
      return [];
    }
    return [{ action, version }];
  });
}

function annotationsFor(version: ActionVersion): AgentTool["annotations"] {
  return {
    readOnlyHint: !version.graph.nodes.some((node) => isWriteNode(node.type)),
    destructiveHint: version.graph.nodes.some((node) => isWriteNode(node.type)),
    idempotentHint: false,
    openWorldHint: version.graph.nodes.some((node) => node.type === "api_request" || node.type === "x402_call"),
  };
}

export function toolsFor(world: MockWorld, record: AgentRecord): AgentTool[] {
  const generated = publishedFor(world, record).map(({ action, version }): AgentTool => ({
    name: version.toolName,
    title: action.name,
    description: toolDescriptionFor(version, action.description, record.grant),
    annotations: annotationsFor(version),
  }));
  return [...generated, ...BUILTIN_TOOLS].sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
}

export function listToolsAs(record: AgentRecord, url: string): ToolListing {
  requireOwner(record, url);
  return { tools: toolsFor(getWorld(), record) };
}

function toolError(code: ErrorCode, message: string, extra: Record<string, unknown> = {}): ToolCallResult {
  return {
    isError: true,
    content: [{ type: "text", text: message }],
    structuredContent: { error: { code, message, ...extra } },
  };
}

function moneyMoved(result: ExecutionResult): { transaction: string } | null {
  const output = result.output;
  if (typeof output === "object" && output !== null) {
    const transaction = Object.fromEntries(Object.entries(output)).transaction;
    if (typeof transaction === "string" && transaction.startsWith("0x")) {
      return { transaction };
    }
  }
  return null;
}

function toolResult(result: ExecutionResult, action: Action, resourceUrl: string): ToolCallResult {
  if (result.status === "payment_required") {
    const required = paymentRequiredFor(null, result, resourceUrl, action.name);
    const amount = result.requirements ? formatQusdcCompact(result.requirements.amount) : "";
    return {
      isError: true,
      content: [{ type: "text", text: `Payment required: ${amount} QUSDC` }],
      structuredContent: required,
    };
  }
  if (result.status === "pending_approval") {
    const world = getWorld();
    const approval = world.approvals.find((candidate) => candidate.id === result.approvalId);
    const summary = approval?.summary.title ?? "Waiting for the owner to approve";
    return {
      isError: false,
      content: [{ type: "text", text: `${summary}. Waiting for the owner to approve. Check it with agei_check_approval.` }],
      structuredContent: {
        status: "pending_approval",
        approvalId: result.approvalId ?? "",
        summary,
        expiresAt: approval?.expiresAt ?? "",
      },
    };
  }
  if (result.status === "failed") {
    const code = result.error?.code ?? "internal_error";
    return toolError(code, result.error?.message ?? "The action failed.", {
      ...(result.payment?.transaction ? { transaction: result.payment.transaction } : {}),
    });
  }
  const moved = moneyMoved(result);
  const structured =
    moved === null
      ? result.output
      : {
          ...(typeof result.output === "object" && result.output !== null ? Object.fromEntries(Object.entries(result.output)) : {}),
          transaction: moved.transaction,
          explorerUrl: explorerTxUrl(moved.transaction as `0x${string}`),
        };
  return {
    isError: false,
    content: [
      {
        type: "text",
        text: moved === null ? `${action.name} finished.` : `${action.name} finished and moved funds. Transaction ${shortAddress(moved.transaction, 10, 6)}.`,
      },
    ],
    structuredContent: structured,
    ...(result.payment ? { _meta: { "x402/payment-response": result.payment } } : {}),
  };
}

function permissionsResult(world: MockWorld, record: AgentRecord): ToolCallResult {
  const permissions = permissionsOf(world, record, clock.now());
  const grant = record.grant;
  const expires = grant.expiresAt === 0 ? "never" : new Date(grant.expiresAt * 1000).toISOString();
  const text = [
    `Status: ${permissions.agent.status}.`,
    `Per call: ${formatQusdcCompact(grant.perTxLimit)} QUSDC. Per period: ${formatQusdcCompact(grant.periodLimit)} QUSDC.`,
    `Remaining in this period: ${formatQusdcCompact(permissions.remainingInWindowAtomic)} QUSDC.`,
    `Expires: ${expires}.`,
    `Recipients: ${grant.recipientAllowlistOn ? grant.recipients.map((address) => shortAddress(address)).join(", ") || "none" : "any"}.`,
    `Open approvals: ${permissions.openApprovals}.`,
  ].join(" ");
  return { isError: false, content: [{ type: "text", text }], structuredContent: permissions };
}

function checkApprovalResult(world: MockWorld, record: AgentRecord, args: unknown): ToolCallResult {
  const approvalId =
    typeof args === "object" && args !== null ? Object.fromEntries(Object.entries(args)).approvalId : undefined;
  if (typeof approvalId !== "string" || approvalId === "") {
    return toolError("validation_failed", "approvalId is required.");
  }
  const approval = world.approvals.find((candidate) => candidate.id === approvalId && candidate.agentId === record.id);
  if (!approval) {
    return toolError("not_found", "No approval with that id belongs to this agent.");
  }
  return {
    isError: false,
    content: [{ type: "text", text: `${approval.summary.title}: ${approval.status}.` }],
    structuredContent: {
      status: approval.status,
      transaction: approval.txHash,
      errorCode: approval.errorCode,
      expiresAt: approval.expiresAt,
    },
  };
}

export async function callToolAs(record: AgentRecord, url: string, tool: string, args: unknown): Promise<ToolCallResult> {
  requireOwner(record, url);
  const world = getWorld();
  if (tool === "agei_get_permissions") {
    return permissionsResult(world, record);
  }
  if (tool === "agei_check_approval") {
    return checkApprovalResult(world, record, args);
  }
  const target = record.allowedActionIds
    .map((id) => world.actions.find((candidate) => candidate.id === id && candidate.ownerAddress === record.ownerAddress))
    .find((candidate) => {
      if (!candidate) {
        return false;
      }
      const version = latestVersion(world, candidate.id);
      return version !== undefined && version.toolName === tool;
    });
  if (!target) {
    return toolError("not_found", `This server has no tool called "${tool}" for this key.`);
  }
  if (target.status === "draft") {
    return toolError("action_not_published", "This action is not published.");
  }
  if (target.status === "paused") {
    return toolError("action_paused", "The publisher paused this action.");
  }
  const version = latestVersion(world, target.id);
  if (!version) {
    return toolError("action_not_published", "This action is not published.");
  }
  const outcome = await runAction({
    action: target,
    version,
    caller: "mcp",
    mode: "agent",
    input: args ?? {},
    resourceUrl: version.endpoints.mcp,
    agentId: record.id,
  });
  return toolResult(outcome.result, target, version.endpoints.mcp);
}

export type RestResponse = {
  status: number;
  body: unknown;
  required?: PaymentRequired | null;
  settlement?: SettlementResponse;
};

export async function callRest(args: {
  owner: Address;
  slug: string;
  key?: string;
  input: unknown;
  payment?: PaymentPayload;
}): Promise<RestResponse> {
  const world = getWorld();
  const action = world.actions.find((candidate) => candidate.ownerAddress === args.owner && candidate.slug === args.slug);
  if (!action || action.status === "draft") {
    return { status: 404, body: { error: { code: "action_not_published", message: "This action is not published." } } };
  }
  if (action.status === "paused") {
    return { status: 409, body: { error: { code: "action_paused", message: "The publisher paused this action." } } };
  }
  const version = latestVersion(world, action.id);
  if (!version) {
    return { status: 404, body: { error: { code: "action_not_published", message: "This action is not published." } } };
  }
  let agentId: string | undefined;
  if (version.pricing === null) {
    if (args.key === undefined) {
      return { status: 401, body: { error: { code: "unauthorized", message: "A free action needs an agent key." } } };
    }
    try {
      const record = authenticate(args.key);
      if (!record.allowedActionIds.includes(action.id) || record.ownerAddress !== args.owner) {
        return { status: 403, body: { error: { code: "forbidden", message: "This agent may not call this action." } } };
      }
      agentId = record.id;
    } catch (error) {
      const message = error instanceof PortError ? error.message : "The key is not valid.";
      return { status: 401, body: { error: { code: "unauthorized", message } } };
    }
  }
  const outcome = await runAction({
    action,
    version,
    caller: "rest",
    mode: version.pricing === null ? "agent" : "paid",
    input: args.input ?? {},
    resourceUrl: version.endpoints.rest,
    payment: args.payment,
    agentId,
  });
  const { result } = outcome;
  if (result.status === "payment_required") {
    const required = paymentRequiredFor(outcome.required, result, version.endpoints.rest, action.name);
    return { status: 402, body: required, required };
  }
  if (result.status === "pending_approval") {
    return { status: 202, body: { status: "pending_approval", approvalId: result.approvalId } };
  }
  if (result.status === "failed") {
    const code = result.error?.code ?? "internal_error";
    return { status: code === "settlement_pending" ? 402 : 400, body: { error: { code, message: result.error?.message ?? "The action failed." } }, settlement: result.payment };
  }
  return { status: 200, body: result.output, settlement: result.payment };
}

export function createMockMcp(): McpPort {
  return {
    async listTools({ url, key }) {
      await delay();
      parseMcpUrl(url);
      const record = authenticate(key);
      return listToolsAs(record, url);
    },
    async callTool({ url, key, tool, arguments: args }) {
      await delay();
      parseMcpUrl(url);
      const record = authenticate(key);
      return callToolAs(record, url, tool, args);
    },
  };
}
