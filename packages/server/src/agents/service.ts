import {
  type Address,
  type Agent,
  type AgentGrantParams,
  agentGrantParamsSchema,
  type AgentPermissions,
  agentSchema,
  type AgentSecret,
  bitsToTemplates,
  isAddress,
  isDenylistedToken,
  PortError,
  sameAddress,
  TOKENS,
  toAddress,
  ZERO_ADDRESS,
  addressSchema,
} from "@agei/shared";
import { and, count, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { openApprovalCount } from "../approvals/service";
import { getDb } from "../db/client";
import { action, agentGrant } from "../db/schema";
import { delegateAddressFor } from "../keys/delegate-key";
import { getChainReader } from "../ports/chain";
import { onChain } from "../ports/chain-guard";
import { newAgentKey } from "./keys";
import { type AgentRow, grantParamsOf, loadAgentRow, UUID_PATTERN } from "./repo";

const MAX_AGENTS_PER_OWNER = 50;
const MAX_ALLOWED_ACTIONS = 50;
const MAX_UINT128 = (1n << 128n) - 1n;
const CREATION_BLOCK_MARGIN = 20n;

export const createAgentBody = z.object({
  label: z.string().trim().min(1).max(60),
  delegateMode: z.enum(["managed", "external"]),
  allowedActionIds: z.array(z.string().regex(UUID_PATTERN)).max(MAX_ALLOWED_ACTIONS),
  grant: agentGrantParamsSchema,
  externalDelegate: addressSchema.optional(),
});

export const patchAgentBody = z.object({
  label: z.string().trim().min(1).max(60).optional(),
  allowedActionIds: z.array(z.string().regex(UUID_PATTERN)).max(MAX_ALLOWED_ACTIONS).optional(),
});

export type CreateAgentBody = z.infer<typeof createAgentBody>;

function invalidPolicy(message: string): PortError {
  return new PortError("invalid_policy", message);
}

export function assertValidGrant(grant: AgentGrantParams): void {
  if (!sameAddress(grant.token, TOKENS.QUSDC.address)) {
    throw invalidPolicy("Only the official QUSDC token can be granted.");
  }
  const perTx = BigInt(grant.perTxLimit);
  const period = BigInt(grant.periodLimit);
  if (perTx <= 0n || perTx > MAX_UINT128 || period <= 0n || period > MAX_UINT128) {
    throw invalidPolicy("The caps must be above zero.");
  }
  if (grant.periodSeconds > 4_294_967_295) {
    throw invalidPolicy("The period is too long.");
  }
  if (grant.recipients.length > 16 || grant.assetsOut.length > 16) {
    throw invalidPolicy("A permission can list at most 16 recipients and 16 output assets.");
  }
  if (grant.maxSlippageBps > 1000) {
    throw invalidPolicy("The slippage limit can be at most 10 percent.");
  }
  for (const asset of grant.assetsOut) {
    if (!sameAddress(asset, TOKENS.WQIE.address) || isDenylistedToken(asset)) {
      throw invalidPolicy("Only the official WQIE can be listed as an output asset.");
    }
  }
  for (const recipient of grant.recipients) {
    if (sameAddress(recipient, ZERO_ADDRESS)) {
      throw invalidPolicy("The zero address cannot be a recipient.");
    }
  }
}

function normalizeGrant(grant: AgentGrantParams): AgentGrantParams {
  return {
    ...grant,
    token: toAddress(grant.token),
    recipients: grant.recipients.map((recipient) => toAddress(recipient)),
    assetsOut: grant.assetsOut.map((asset) => toAddress(asset)),
    templates: [...new Set(grant.templates)],
  };
}

export function toAgent(row: AgentRow, baseUrl: string, nowMs = Date.now()): Agent {
  const params = grantParamsOf(row);
  const status =
    row.chainStatus === "active" && params.expiresAt !== 0 && Math.floor(nowMs / 1000) > params.expiresAt
      ? "expired"
      : row.chainStatus;
  const keyState =
    row.keyHash === null
      ? "none"
      : row.keyRevokedAt !== null
        ? "revoked"
        : row.keyExpiresAt !== null && row.keyExpiresAt.getTime() <= nowMs
          ? "expired"
          : "active";
  return agentSchema.parse({
    id: row.id,
    label: row.label,
    status,
    mcpUrl: `${baseUrl}/api/mcp/${row.ownerAddress}`,
    delegateAddress: row.delegateAddress,
    delegateMode: row.delegateMode,
    keyPrefix: row.keyPrefix,
    keyState,
    keyExpiresAt: row.keyExpiresAt === null ? null : row.keyExpiresAt.toISOString(),
    lastUsedAt: row.lastUsedAt === null ? null : row.lastUsedAt.toISOString(),
    allowedActionIds: row.allowedActionIds,
    grant: params,
    createdAt: row.createdAt.toISOString(),
  });
}

async function assertOwnsActions(ownerAddress: Address, ids: string[]): Promise<string[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) {
    return [];
  }
  const db = await getDb();
  const rows = await db
    .select({ id: action.id })
    .from(action)
    .where(and(eq(action.ownerAddress, ownerAddress), inArray(action.id, unique)));
  if (rows.length !== unique.length) {
    throw new PortError("validation_failed", "One of the selected actions does not exist.", {
      details: { field: "allowedActionIds" },
    });
  }
  return unique;
}

export async function listAgents(ownerAddress: Address, baseUrl: string): Promise<Agent[]> {
  const db = await getDb();
  const rows = await db.select().from(agentGrant).where(eq(agentGrant.ownerAddress, ownerAddress));
  return rows
    .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
    .map((row) => toAgent(row, baseUrl));
}

export async function getAgent(ownerAddress: Address, id: string, baseUrl: string): Promise<Agent> {
  return toAgent(await loadAgentRow(ownerAddress, id), baseUrl);
}

export async function createAgent(ownerAddress: Address, body: CreateAgentBody, baseUrl: string): Promise<AgentSecret> {
  assertValidGrant(body.grant);
  const grant = normalizeGrant(body.grant);
  const allowed = await assertOwnsActions(ownerAddress, body.allowedActionIds);
  const db = await getDb();
  const existing = await db
    .select({ total: count() })
    .from(agentGrant)
    .where(eq(agentGrant.ownerAddress, ownerAddress));
  if ((existing[0]?.total ?? 0) >= MAX_AGENTS_PER_OWNER) {
    throw new PortError("validation_failed", "You have reached the limit of 50 agents. Revoke one first.");
  }
  const id = crypto.randomUUID();
  let delegate: Address;
  let key: ReturnType<typeof newAgentKey> | null = null;
  if (body.delegateMode === "managed") {
    delegate = delegateAddressFor(ownerAddress, id);
    key = newAgentKey();
  } else {
    if (body.externalDelegate === undefined || !isAddress(body.externalDelegate)) {
      throw new PortError("validation_failed", "An external agent needs the address that will sign for it.", {
        details: { field: "externalDelegate" },
      });
    }
    delegate = toAddress(body.externalDelegate);
    if (sameAddress(delegate, ownerAddress) || sameAddress(delegate, ZERO_ADDRESS)) {
      throw new PortError("validation_failed", "The agent address must be different from your wallet.", {
        details: { field: "externalDelegate" },
      });
    }
  }
  let lastSyncedBlock: number | null = null;
  if (body.delegateMode === "managed") {
    const reader = getChainReader();
    if (reader !== null) {
      try {
        const head = await reader.getBlockNumber();
        lastSyncedBlock = Number(head > CREATION_BLOCK_MARGIN ? head - CREATION_BLOCK_MARGIN : 0n);
      } catch {
        lastSyncedBlock = null;
      }
    }
  }
  const inserted = await db
    .insert(agentGrant)
    .values({
      id,
      ownerAddress,
      label: body.label,
      delegateMode: body.delegateMode,
      delegateAddress: delegate,
      keyPrefix: key?.prefix ?? null,
      keyHash: key?.hash ?? null,
      allowedActionIds: allowed,
      grant,
      chainStatus: "pending_chain",
      lastSyncedBlock,
    })
    .returning();
  const row = inserted[0];
  if (row === undefined) {
    throw new PortError("internal_error", "The agent could not be saved.");
  }
  return { agent: toAgent(row, baseUrl), key: key?.key ?? null };
}

export async function patchAgent(
  ownerAddress: Address,
  id: string,
  body: z.infer<typeof patchAgentBody>,
  baseUrl: string,
): Promise<Agent> {
  const row = await loadAgentRow(ownerAddress, id);
  if (row.chainStatus === "revoked" || row.keyRevokedAt !== null) {
    throw new PortError("validation_failed", "A revoked agent cannot be edited. Create a new agent instead.");
  }
  const allowed = body.allowedActionIds === undefined ? undefined : await assertOwnsActions(ownerAddress, body.allowedActionIds);
  const db = await getDb();
  const updated = await db
    .update(agentGrant)
    .set({
      ...(body.label === undefined ? {} : { label: body.label }),
      ...(allowed === undefined ? {} : { allowedActionIds: allowed }),
    })
    .where(eq(agentGrant.id, row.id))
    .returning();
  return toAgent(updated[0] ?? row, baseUrl);
}

export async function syncAgent(ownerAddress: Address, id: string, baseUrl: string): Promise<Agent> {
  const row = await loadAgentRow(ownerAddress, id);
  const reader = getChainReader();
  if (reader === null) {
    throw new PortError("rpc_unavailable", "Chain access is not configured on this server yet.");
  }
  const params = grantParamsOf(row);
  const state = await onChain(() =>
    reader.readAgentState({
      owner: ownerAddress,
      agent: row.delegateAddress,
      token: params.token,
      fromBlock: row.lastSyncedBlock === null ? undefined : BigInt(row.lastSyncedBlock),
    }),
  );
  const db = await getDb();
  const grant = state.exposure.grant;
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (row.chainStatus === "revoked") {
    return toAgent(row, baseUrl);
  }
  if (grant === null || !grant.active) {
    if (state.everGranted || row.chainStatus !== "pending_chain") {
      const updated = await db
        .update(agentGrant)
        .set({ chainStatus: "revoked", keyRevokedAt: row.keyRevokedAt ?? new Date() })
        .where(eq(agentGrant.id, row.id))
        .returning();
      return toAgent(updated[0] ?? row, baseUrl);
    }
    return toAgent(row, baseUrl);
  }
  const mirror: AgentGrantParams = {
    token: params.token,
    perTxLimit: grant.perTxLimit.toString(),
    periodLimit: grant.periodLimit.toString(),
    periodSeconds: grant.periodSeconds,
    expiresAt: grant.expiresAt,
    templates: bitsToTemplates(grant.templates),
    recipients: state.recipients.map((recipient) => toAddress(recipient)),
    recipientAllowlistOn: grant.recipientAllowlistOn,
    assetsOut: state.assetsOut.map((asset) => toAddress(asset)),
    maxSlippageBps: grant.maxSlippageBps,
  };
  const status = grant.expiresAt !== 0 && nowSeconds > grant.expiresAt ? "expired" : "active";
  const updated = await db
    .update(agentGrant)
    .set({ chainStatus: status, grant: mirror })
    .where(eq(agentGrant.id, row.id))
    .returning();
  return toAgent(updated[0] ?? row, baseUrl);
}

export async function revokeAgent(ownerAddress: Address, id: string, baseUrl: string): Promise<Agent> {
  const row = await loadAgentRow(ownerAddress, id);
  const db = await getDb();
  const updated = await db
    .update(agentGrant)
    .set({
      keyRevokedAt: row.keyRevokedAt ?? new Date(),
      ...(row.chainStatus === "pending_chain" ? { chainStatus: "revoked" as const } : {}),
    })
    .where(eq(agentGrant.id, row.id))
    .returning();
  return toAgent(updated[0] ?? row, baseUrl);
}

export async function regenerateAgentKey(ownerAddress: Address, id: string, baseUrl: string): Promise<AgentSecret> {
  const row = await loadAgentRow(ownerAddress, id);
  if (row.delegateMode !== "managed") {
    throw new PortError("validation_failed", "Only a managed agent has a key to regenerate.");
  }
  if (row.chainStatus === "revoked" || row.keyRevokedAt !== null) {
    throw new PortError("validation_failed", "A revoked agent cannot get a new key. Create a new agent instead.");
  }
  const key = newAgentKey();
  const db = await getDb();
  const updated = await db
    .update(agentGrant)
    .set({ keyHash: key.hash, keyPrefix: key.prefix, keyExpiresAt: null })
    .where(eq(agentGrant.id, row.id))
    .returning();
  return { agent: toAgent(updated[0] ?? row, baseUrl), key: key.key };
}

export async function permissionsOfRow(row: AgentRow, baseUrl: string): Promise<AgentPermissions> {
  const reader = getChainReader();
  if (reader === null) {
    throw new PortError("rpc_unavailable", "Chain access is not configured on this server yet.");
  }
  const params = grantParamsOf(row);
  const exposure = await onChain(() =>
    reader.readExposure({ owner: row.ownerAddress, agent: row.delegateAddress, token: params.token }),
  );
  const db = await getDb();
  const actions =
    row.allowedActionIds.length === 0
      ? []
      : await db
          .select({ id: action.id, name: action.name })
          .from(action)
          .where(and(eq(action.ownerAddress, row.ownerAddress), inArray(action.id, row.allowedActionIds)));
  const grant = exposure.grant;
  const spent = grant === null ? 0n : grant.periodLimit > exposure.remainingInWindow ? grant.periodLimit - exposure.remainingInWindow : 0n;
  return {
    agent: toAgent(row, baseUrl),
    allowanceAtomic: exposure.allowance.toString(),
    balanceAtomic: exposure.balance.toString(),
    spentAtomic: spent.toString(),
    remainingInWindowAtomic: grant === null ? "0" : exposure.remainingInWindow.toString(),
    windowEndsAt: exposure.windowEndsAt,
    allowedActions: actions.map((entry) => ({ id: entry.id, name: entry.name, templates: params.templates })),
    openApprovals: await openApprovalCount(row.id),
  };
}

export async function getPermissions(ownerAddress: Address, id: string, baseUrl: string): Promise<AgentPermissions> {
  return permissionsOfRow(await loadAgentRow(ownerAddress, id), baseUrl);
}
