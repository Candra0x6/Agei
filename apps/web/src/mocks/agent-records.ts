import {
  AGENT_KEY_PREFIX,
  type Address,
  type Agent,
  type AgentPermissions,
  type KeyState,
  MOCK_STUDIO_ORIGIN,
  PortError,
  toAddress,
} from "@/lib/contracts";
import { clock } from "./clock";
import { fakeHex, randomKeyBody, sha256Hex } from "./ids";
import {
  gateAllowance,
  getBalance,
  findGrant,
  grantStatus,
  remainingOf,
  windowOf,
} from "./gate-core";
import type { AgentRecord, MockWorld } from "./state";

export const KEY_PREFIX_LENGTH = AGENT_KEY_PREFIX.length + 4;

export function newAgentKey(): { key: string; prefix: string; hash: string } {
  const key = `${AGENT_KEY_PREFIX}${randomKeyBody()}`;
  return { key, prefix: key.slice(0, KEY_PREFIX_LENGTH), hash: sha256Hex(key) };
}

export function deriveDelegate(owner: Address, agentId: string): Address {
  return toAddress(fakeHex(`delegate:${owner}:${agentId}`, 20));
}

export function keyStateOf(record: AgentRecord, nowMs: number): KeyState {
  if (record.keyHash === null) {
    return "none";
  }
  if (record.keyRevokedAt !== null) {
    return "revoked";
  }
  if (record.keyExpiresAt !== null && Date.parse(record.keyExpiresAt) <= nowMs) {
    return "expired";
  }
  return "active";
}

export function agentView(record: AgentRecord, nowMs: number): Agent {
  const nowSeconds = Math.floor(nowMs / 1000);
  let status = record.chainStatus;
  if (status === "active" && record.grant.expiresAt !== 0 && nowSeconds > record.grant.expiresAt) {
    status = "expired";
  }
  return {
    id: record.id,
    label: record.label,
    status,
    mcpUrl: `${MOCK_STUDIO_ORIGIN}/api/mcp/${record.ownerAddress}`,
    delegateAddress: record.delegateAddress,
    delegateMode: record.delegateMode,
    keyPrefix: record.keyPrefix,
    keyState: keyStateOf(record, nowMs),
    keyExpiresAt: record.keyExpiresAt,
    lastUsedAt: record.lastUsedAt,
    allowedActionIds: record.allowedActionIds,
    grant: record.grant,
    createdAt: record.createdAt,
  };
}

export function findAgent(world: MockWorld, owner: Address, id: string): AgentRecord {
  const record = world.agents.find((candidate) => candidate.id === id && candidate.ownerAddress === owner);
  if (!record) {
    throw new PortError("not_found", "That agent does not exist or belongs to another account.");
  }
  return record;
}

export function openApprovalCount(world: MockWorld, agentId: string): number {
  return world.approvals.filter((approval) => approval.agentId === agentId && approval.status === "pending").length;
}

export function permissionsOf(world: MockWorld, record: AgentRecord, nowMs: number): AgentPermissions {
  const nowSeconds = Math.floor(nowMs / 1000);
  const grant = findGrant(world, record.ownerAddress, record.delegateAddress, record.grant.token);
  const { spent } = grant ? windowOf(grant, nowSeconds) : { spent: 0n };
  const remaining = grant ? remainingOf(grant, nowSeconds) : { remaining: 0n, windowEndsAt: 0 };
  const activeOnChain = grant !== undefined && grantStatus(grant, nowSeconds) === "active";
  return {
    agent: agentView(record, nowMs),
    allowanceAtomic: gateAllowance(world, record.ownerAddress).toString(),
    balanceAtomic: getBalance(world, record.ownerAddress, "QUSDC").toString(),
    spentAtomic: spent.toString(),
    remainingInWindowAtomic: activeOnChain ? remaining.remaining.toString() : "0",
    windowEndsAt: remaining.windowEndsAt,
    allowedActions: record.allowedActionIds.flatMap((id) => {
      const action = world.actions.find((candidate) => candidate.id === id);
      return action ? [{ id, name: action.name, templates: record.grant.templates }] : [];
    }),
    openApprovals: openApprovalCount(world, record.id),
  };
}

export function authenticateKey(world: MockWorld, key: string): AgentRecord {
  const hash = sha256Hex(key);
  const record = world.agents.find((candidate) => candidate.keyHash === hash);
  if (!record) {
    throw new PortError("unauthorized", "No agent matches this key.", { details: { reason: "unknown" } });
  }
  assertKeyUsable(record);
  return record;
}

export function assertKeyUsable(record: AgentRecord): void {
  const state = keyStateOf(record, clock.now());
  if (state === "revoked") {
    throw new PortError("unauthorized", "This key was revoked.", { details: { reason: "revoked" } });
  }
  if (state === "expired") {
    throw new PortError("unauthorized", "This key has expired.", { details: { reason: "expired" } });
  }
}

export function actionsAllowedFor(world: MockWorld, record: AgentRecord) {
  return record.allowedActionIds.flatMap((id) => {
    const action = world.actions.find((candidate) => candidate.id === id);
    return action ? [action] : [];
  });
}
