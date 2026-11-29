import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { AGENT_KEY_PREFIX, type Address, PortError } from "@agei/shared";
import { eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { agentGrant } from "../db/schema";
import type { AgentRow } from "./repo";

export const KEY_PREFIX_LENGTH = AGENT_KEY_PREFIX.length + 4;

const LAST_USED_THROTTLE_MS = 15_000;

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function newAgentKey(): { key: string; prefix: string; hash: string } {
  const key = `${AGENT_KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
  return { key, prefix: key.slice(0, KEY_PREFIX_LENGTH), hash: hashKey(key) };
}

export function readBearer(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (header === null) {
    return null;
  }
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

function unauthorized(message: string, reason: string): PortError {
  return new PortError("unauthorized", message, { details: { reason } });
}

export async function authenticateAgentKey(key: string, ownerAddress: Address): Promise<AgentRow> {
  if (!key.startsWith(AGENT_KEY_PREFIX) || key.length > 200) {
    throw unauthorized("This key is not valid.", "unknown");
  }
  const hash = hashKey(key);
  const db = await getDb();
  const rows = await db.select().from(agentGrant).where(eq(agentGrant.keyHash, hash)).limit(1);
  const row = rows[0];
  if (row === undefined || row.keyHash === null) {
    throw unauthorized("No agent matches this key.", "unknown");
  }
  const stored = Buffer.from(row.keyHash, "utf8");
  const presented = Buffer.from(hash, "utf8");
  if (stored.length !== presented.length || !timingSafeEqual(stored, presented) || row.ownerAddress !== ownerAddress) {
    throw unauthorized("No agent matches this key.", "unknown");
  }
  if (row.keyRevokedAt !== null || row.chainStatus === "revoked") {
    throw unauthorized("This key was revoked.", "revoked");
  }
  if (row.keyExpiresAt !== null && row.keyExpiresAt.getTime() <= Date.now()) {
    throw unauthorized("This key has expired.", "expired");
  }
  if (row.chainStatus === "pending_chain") {
    throw unauthorized("This agent is not active yet. The owner still has to sign its permissions.", "pending_chain");
  }
  const now = Date.now();
  if (row.lastUsedAt === null || now - row.lastUsedAt.getTime() > LAST_USED_THROTTLE_MS) {
    await db.update(agentGrant).set({ lastUsedAt: new Date(now) }).where(eq(agentGrant.id, row.id));
  }
  return row;
}
