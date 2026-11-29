import { type Address, agentGrantParamsSchema, type AgentGrantParams, PortError } from "@agei/shared";
import { and, eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { agentGrant } from "../db/schema";

export type AgentRow = typeof agentGrant.$inferSelect;

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function agentNotFound(): PortError {
  return new PortError("not_found", "That agent does not exist or belongs to another account.");
}

export async function findAgentRow(ownerAddress: Address, id: string): Promise<AgentRow | null> {
  if (!UUID_PATTERN.test(id)) {
    return null;
  }
  const db = await getDb();
  const rows = await db
    .select()
    .from(agentGrant)
    .where(and(eq(agentGrant.id, id), eq(agentGrant.ownerAddress, ownerAddress)))
    .limit(1);
  return rows[0] ?? null;
}

export async function loadAgentRow(ownerAddress: Address, id: string): Promise<AgentRow> {
  const row = await findAgentRow(ownerAddress, id);
  if (row === null) {
    throw agentNotFound();
  }
  return row;
}

export function grantParamsOf(row: AgentRow): AgentGrantParams {
  const parsed = agentGrantParamsSchema.safeParse(row.grant);
  if (!parsed.success) {
    throw new PortError("internal_error", "The stored permissions for this agent are not in the expected format.");
  }
  return parsed.data;
}
