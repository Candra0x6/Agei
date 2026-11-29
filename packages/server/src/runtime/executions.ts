import type { ExecutionVia, Hex } from "@agei/shared";
import { eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { execution } from "../db/schema";

export type ExecutionRow = typeof execution.$inferSelect;

export type ExecutionPatch = Partial<
  Pick<
    ExecutionRow,
    "status" | "errorCode" | "inputSummary" | "outputSummary" | "txHash" | "via" | "resourceId" | "durationMs"
  >
>;

export async function patchExecution(id: string, patch: ExecutionPatch): Promise<void> {
  const db = await getDb();
  await db.update(execution).set(patch).where(eq(execution.id, id));
}

export async function recordSubmission(
  id: string,
  args: { resourceId: Hex; transaction?: Hex; via?: ExecutionVia },
): Promise<void> {
  await patchExecution(id, {
    resourceId: args.resourceId,
    via: args.via ?? "gate",
    ...(args.transaction === undefined ? {} : { txHash: args.transaction }),
  });
}

export async function loadExecutionRow(id: string): Promise<ExecutionRow | null> {
  const db = await getDb();
  const rows = await db.select().from(execution).where(eq(execution.id, id)).limit(1);
  return rows[0] ?? null;
}
