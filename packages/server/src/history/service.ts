import {
  type Address,
  type Analytics,
  analyticsSchema,
  type AnalyticsRange,
  type ErrorCode,
  errorCopy,
  type ExecutionDetail,
  executionDetailSchema,
  type ExecutionPage,
  type ExecutionStatus,
  type ExecutionSummary,
  executionSummarySchema,
  formatQusdcCompact,
  formatWqieCompact,
  getProfile,
  type Hex,
  type NodeRun,
  PortError,
  shortAddress,
  type ListExecutionsFilters,
} from "@agei/shared";
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, or } from "drizzle-orm";
import { getDb } from "../db/client";
import { action, agentGrant, approval, execution, nodeRun, payment } from "../db/schema";
import { getChainReader } from "../ports/chain";
import { reconcilePayment } from "../x402/facilitator";
import { patchExecution } from "../runtime/executions";

type ExecRow = typeof execution.$inferSelect;
type PaymentRow = typeof payment.$inferSelect;
type NodeRow = typeof nodeRun.$inferSelect;

type JoinedExecution = {
  execution: ExecRow;
  actionName: string | null;
  agentLabel: string | null;
  approvalId: string | null;
  approvalSummary: unknown;
  payment: PaymentRow | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
const RECONCILE_BATCH = 5;
const DAY_MS = 86_400_000;

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : {};
}

function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

async function reconcileOne(row: JoinedExecution): Promise<boolean> {
  const reader = getChainReader();
  const exec = row.execution;
  if (reader === null || exec.status !== "settlement_pending" || exec.resourceId === null) {
    return false;
  }
  if (row.payment !== null) {
    const fresh = await reconcilePayment(row.payment);
    return fresh.status !== row.payment.status;
  }
  const found = await reader.findExecuted({ resourceId: exec.resourceId as Hex, owner: exec.ownerAddress });
  if (found !== null) {
    await patchExecution(exec.id, {
      status: "succeeded",
      errorCode: null,
      txHash: found.transaction,
      via: "gate",
      outputSummary: { status: "executed", transaction: found.transaction, note: "Confirmed on chain after the call returned." },
    });
    return true;
  }
  if (exec.txHash !== null && (await reader.receiptStatus(exec.txHash as Hex)) === "reverted") {
    await patchExecution(exec.id, { status: "failed", errorCode: "settlement_failed" });
    return true;
  }
  return false;
}

async function reconcilePending(rows: JoinedExecution[]): Promise<boolean> {
  const pending = rows.filter((row) => row.execution.status === "settlement_pending").slice(0, RECONCILE_BATCH);
  if (pending.length === 0) {
    return false;
  }
  const results = await Promise.all(
    pending.map(async (row) => {
      try {
        return await reconcileOne(row);
      } catch {
        return false;
      }
    }),
  );
  return results.some(Boolean);
}

async function selectJoined(conditions: ReturnType<typeof and>, limit: number): Promise<JoinedExecution[]> {
  const db = await getDb();
  const rows = await db
    .select({
      execution,
      actionName: action.name,
      agentLabel: agentGrant.label,
      approvalId: approval.id,
      approvalSummary: approval.summary,
      payment,
    })
    .from(execution)
    .leftJoin(action, eq(execution.actionId, action.id))
    .leftJoin(agentGrant, eq(execution.agentGrantId, agentGrant.id))
    .leftJoin(approval, eq(approval.executionId, execution.id))
    .leftJoin(payment, eq(payment.executionId, execution.id))
    .where(conditions)
    .orderBy(desc(execution.startedAt), desc(execution.id))
    .limit(limit);
  return rows;
}

async function loadNodeRuns(ids: string[]): Promise<Map<string, NodeRow[]>> {
  const map = new Map<string, NodeRow[]>();
  if (ids.length === 0) {
    return map;
  }
  const db = await getDb();
  const rows = await db.select().from(nodeRun).where(inArray(nodeRun.executionId, ids)).orderBy(nodeRun.seq);
  for (const row of rows) {
    const list = map.get(row.executionId) ?? [];
    list.push(row);
    map.set(row.executionId, list);
  }
  return map;
}

function moneyStep(nodes: NodeRow[]): { amountAtomic: string | null; summary: string | null } {
  for (const node of nodes) {
    if (node.status !== "succeeded") {
      continue;
    }
    const output = record(node.outputSummary);
    if (node.type === "qusdc_transfer" && typeof output.transaction === "string") {
      const amount = text(output.amountAtomic);
      const recipient = text(output.recipient);
      if (amount !== null) {
        return {
          amountAtomic: amount,
          summary: `Paid ${formatQusdcCompact(amount)} QUSDC${recipient === null ? "" : ` to ${shortAddress(recipient)}`}`,
        };
      }
    }
    if (node.type === "qiedex_swap" && typeof output.transaction === "string") {
      const amount = text(output.amountInAtomic);
      const received = text(record(output.amountOut).raw);
      if (amount !== null) {
        return {
          amountAtomic: amount,
          summary: `Swapped ${formatQusdcCompact(amount)} QUSDC${received === null ? "" : ` for ${formatWqieCompact(received)} WQIE`}`,
        };
      }
    }
  }
  return { amountAtomic: null, summary: null };
}

function toSummary(row: JoinedExecution, nodes: NodeRow[]): ExecutionSummary {
  const exec = row.execution;
  const money = moneyStep(nodes);
  const approvalTitle = text(record(row.approvalSummary).title);
  const paid = row.payment !== null;
  const summary =
    exec.status === "pending_approval" && approvalTitle !== null
      ? approvalTitle
      : paid && row.payment?.status === "settled"
        ? `Received ${formatQusdcCompact(row.payment.amountAtomic)} QUSDC from ${shortAddress(row.payment.payer)}`
        : money.summary;
  const nodeTypes = [...new Set(nodes.filter((node) => node.status !== "skipped").map((node) => node.type))];
  return executionSummarySchema.parse({
    id: exec.id,
    actionId: exec.actionId ?? "",
    actionName: row.actionName ?? "Action",
    startedAt: exec.startedAt.toISOString(),
    durationMs: exec.durationMs,
    status: exec.status,
    caller: exec.caller,
    paid,
    amountAtomic: row.payment?.amountAtomic ?? money.amountAtomic,
    payer: row.payment?.payer ?? null,
    txHash: exec.txHash,
    errorCode: exec.errorCode,
    nodeTypes,
    agentId: exec.agentGrantId,
    agentLabel: row.agentLabel,
    via: exec.via,
    approvalId: row.approvalId,
    summary,
  });
}

function encodeCursor(row: ExecRow): string {
  return Buffer.from(JSON.stringify({ t: row.startedAt.getTime(), id: row.id })).toString("base64url");
}

function decodeCursor(cursor: string): { t: number; id: string } {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    const value = record(parsed);
    if (typeof value.t === "number" && typeof value.id === "string" && UUID.test(value.id)) {
      return { t: value.t, id: value.id };
    }
  } catch {
    throw new PortError("validation_failed", "The cursor is not valid.");
  }
  throw new PortError("validation_failed", "The cursor is not valid.");
}

const STATUSES: readonly ExecutionStatus[] = [
  "succeeded",
  "failed",
  "payment_required",
  "settlement_pending",
  "pending_approval",
  "rejected",
];

export async function listExecutions(ownerAddress: Address, filters: ListExecutionsFilters): Promise<ExecutionPage> {
  const limit = Math.min(Math.max(filters.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
  const conditions = [eq(execution.ownerAddress, ownerAddress)];
  if (filters.actionId !== undefined) {
    if (!UUID.test(filters.actionId)) {
      return { items: [] };
    }
    conditions.push(eq(execution.actionId, filters.actionId));
  }
  if (filters.agentId !== undefined) {
    if (!UUID.test(filters.agentId)) {
      return { items: [] };
    }
    conditions.push(eq(execution.agentGrantId, filters.agentId));
  }
  if (filters.status !== undefined) {
    if (!STATUSES.includes(filters.status)) {
      throw new PortError("validation_failed", "That status filter is not valid.");
    }
    conditions.push(eq(execution.status, filters.status));
  }
  if (filters.paid !== undefined) {
    conditions.push(filters.paid ? isNotNull(payment.id) : isNull(payment.id));
  }
  if (filters.from !== undefined) {
    const from = new Date(filters.from);
    if (Number.isNaN(from.getTime())) {
      throw new PortError("validation_failed", "The from date is not valid.");
    }
    conditions.push(gte(execution.startedAt, from));
  }
  if (filters.to !== undefined) {
    const to = new Date(filters.to);
    if (Number.isNaN(to.getTime())) {
      throw new PortError("validation_failed", "The to date is not valid.");
    }
    conditions.push(lte(execution.startedAt, to));
  }
  if (filters.cursor !== undefined) {
    const cursor = decodeCursor(filters.cursor);
    const at = new Date(cursor.t);
    const after = or(lt(execution.startedAt, at), and(eq(execution.startedAt, at), lt(execution.id, cursor.id)));
    if (after !== undefined) {
      conditions.push(after);
    }
  }
  let rows = await selectJoined(and(...conditions), limit + 1);
  if (await reconcilePending(rows)) {
    rows = await selectJoined(and(...conditions), limit + 1);
  }
  const page = rows.slice(0, limit);
  const nodes = await loadNodeRuns(page.map((row) => row.execution.id));
  const items = page.map((row) => toSummary(row, nodes.get(row.execution.id) ?? []));
  const last = page[page.length - 1];
  return rows.length > limit && last !== undefined ? { items, nextCursor: encodeCursor(last.execution) } : { items };
}

export async function getExecution(ownerAddress: Address, id: string): Promise<ExecutionDetail> {
  if (!UUID.test(id)) {
    throw new PortError("not_found", "That execution does not exist.");
  }
  const conditions = and(eq(execution.id, id), eq(execution.ownerAddress, ownerAddress));
  let rows = await selectJoined(conditions, 1);
  if (await reconcilePending(rows)) {
    rows = await selectJoined(conditions, 1);
  }
  const row = rows[0];
  if (row === undefined) {
    throw new PortError("not_found", "That execution does not exist.");
  }
  const nodes = (await loadNodeRuns([row.execution.id])).get(row.execution.id) ?? [];
  const startedAt = row.execution.startedAt.getTime();
  const trace: NodeRun[] = nodes.map((node) => ({
    nodeId: node.nodeId,
    type: node.type as NodeRun["type"],
    status: node.status,
    startedAt,
    durationMs: node.durationMs,
    inputSummary: node.inputSummary ?? null,
    outputSummary: node.outputSummary ?? null,
    ...(node.errorCode === null ? {} : { error: { code: node.errorCode as ErrorCode, message: errorCopy(node.errorCode as ErrorCode).message } }),
  }));
  const pay = row.payment;
  return executionDetailSchema.parse({
    ...toSummary(row, nodes),
    input: row.execution.inputSummary ?? null,
    output: row.execution.outputSummary ?? null,
    trace,
    payment:
      pay === null
        ? null
        : {
            status: pay.status === "verified" ? "pending" : pay.status,
            amountAtomic: pay.amountAtomic,
            payer: pay.payer,
            payTo: pay.payTo,
            txHash: pay.txHash,
            resourceId: pay.resourceId,
            network: getProfile().caip2,
            blockNumber: null,
          },
  });
}

const RANGE_DAYS: Record<AnalyticsRange, number> = { "7d": 7, "30d": 30 };

export async function getAnalytics(ownerAddress: Address, range: AnalyticsRange): Promise<Analytics> {
  const days = RANGE_DAYS[range];
  const since = new Date(Date.now() - days * DAY_MS);
  const db = await getDb();
  const rows = await db
    .select({ execution, actionName: action.name, payment })
    .from(execution)
    .leftJoin(action, eq(execution.actionId, action.id))
    .leftJoin(payment, eq(payment.executionId, execution.id))
    .where(and(eq(execution.ownerAddress, ownerAddress), gte(execution.startedAt, since)))
    .orderBy(desc(execution.startedAt))
    .limit(20_000);
  const ids = rows.map((row) => row.execution.id);
  const nodes = await loadNodeRuns(ids.slice(0, 5000));
  const series = new Map<string, { calls: number; revenue: bigint }>();
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    series.set(new Date(Date.now() - offset * DAY_MS).toISOString().slice(0, 10), { calls: 0, revenue: 0n });
  }
  const perAction = new Map<string, { name: string; calls: number; revenue: bigint; ok: number; counted: number }>();
  const payers = new Set<string>();
  let calls = 0;
  let ok = 0;
  let counted = 0;
  let revenue = 0n;
  let spent = 0n;
  for (const row of rows) {
    const exec = row.execution;
    calls += 1;
    const status = exec.status;
    const owned = status === "succeeded" || status === "failed" || (status === "rejected" && exec.errorCode !== "approval_rejected");
    if (owned) {
      counted += 1;
    }
    if (status === "succeeded") {
      ok += 1;
    }
    const day = series.get(exec.startedAt.toISOString().slice(0, 10));
    if (day !== undefined) {
      day.calls += 1;
    }
    const entry = perAction.get(exec.actionId ?? "") ?? { name: row.actionName ?? "Action", calls: 0, revenue: 0n, ok: 0, counted: 0 };
    entry.calls += 1;
    entry.counted += owned ? 1 : 0;
    entry.ok += status === "succeeded" ? 1 : 0;
    if (row.payment !== null && row.payment.status === "settled") {
      const amount = BigInt(row.payment.amountAtomic);
      revenue += amount;
      payers.add(row.payment.payer);
      entry.revenue += amount;
      if (day !== undefined) {
        day.revenue += amount;
      }
    }
    perAction.set(exec.actionId ?? "", entry);
    if (status === "succeeded" && row.payment === null) {
      const money = moneyStep(nodes.get(exec.id) ?? []);
      if (money.amountAtomic !== null) {
        spent += BigInt(money.amountAtomic);
      }
    }
  }
  return analyticsSchema.parse({
    calls,
    successRate: counted === 0 ? 0 : ok / counted,
    revenueAtomic: revenue.toString(),
    spentAtomic: spent.toString(),
    payers: payers.size,
    series: [...series.entries()].map(([date, value]) => ({ date, calls: value.calls, revenueAtomic: value.revenue.toString() })),
    perAction: [...perAction.entries()]
      .filter(([actionId]) => actionId !== "")
      .map(([actionId, value]) => ({
        actionId,
        name: value.name,
        calls: value.calls,
        revenueAtomic: value.revenue.toString(),
        successRate: value.counted === 0 ? 0 : value.ok / value.counted,
      })),
  });
}
