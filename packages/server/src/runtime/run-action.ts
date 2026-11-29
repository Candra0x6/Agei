import {
  type ActionGraph,
  actionGraphSchema,
  type Address,
  type ErrorCode,
  type ExecutionResult,
  type ExecutionStatus,
  type Hex,
  isWriteNode,
  type PaymentPayload,
  PortError,
} from "@agei/shared";
import { eq } from "drizzle-orm";
import type { AgentRow } from "../agents/repo";
import { getDb } from "../db/client";
import { action, actionVersion, execution, nodeRun } from "../db/schema";
import { execute, hashInput, type RunBudget } from "../engine";
import { redact } from "../engine/sanitize";
import { connectedIntegrationIds } from "../integrations/service";
import { getPorts } from "../ports/compose";
import { loadExecutionRow } from "./executions";

type ActionRow = typeof action.$inferSelect;
type VersionRow = typeof actionVersion.$inferSelect;

const LONG_BUDGET: Partial<RunBudget> = { wallClockMs: 115_000, perNodeTimeoutMs: 105_000 };

const REFUSAL_CODES: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
  "unauthorized",
  "policy_revoked",
  "policy_expired",
  "template_not_allowed",
  "unsupported_token",
  "payee_not_allowed",
  "asset_not_allowed",
  "no_allowance",
  "insufficient_balance",
  "approval_queue_full",
  "over_limit_per_tx",
  "over_limit_period",
]);

export type RunLiveArgs = {
  ownerAddress: Address;
  action: ActionRow;
  version: VersionRow;
  agent: AgentRow | null;
  caller: "mcp" | "rest";
  input: unknown;
  resourceId?: Hex;
  payment?: PaymentPayload;
  reuseExecutionId?: string;
};

export type RunLiveResult = {
  executionId: string;
  result: ExecutionResult;
  status: ExecutionStatus;
  txHash: Hex | null;
};

function needsLongBudget(graph: ActionGraph): boolean {
  return graph.nodes.some((node) => isWriteNode(node.type) || node.type === "x402_payment");
}

export function statusOf(result: ExecutionResult, graph: ActionGraph): ExecutionStatus {
  switch (result.status) {
    case "succeeded":
      return "succeeded";
    case "pending_approval":
      return "pending_approval";
    case "payment_required":
      return "payment_required";
    case "failed": {
      const code = result.error?.code;
      if (code === "settlement_pending") {
        return "settlement_pending";
      }
      const nodeId = result.error?.nodeId;
      const failing = graph.nodes.find((node) => node.id === nodeId);
      if (code !== undefined && failing !== undefined && isWriteNode(failing.type) && REFUSAL_CODES.has(code)) {
        return "rejected";
      }
      if (failing !== undefined && failing.type === "x402_payment" && code !== undefined && code !== "settlement_failed") {
        return "payment_required";
      }
      return "failed";
    }
  }
}

export async function runLive(args: RunLiveArgs): Promise<RunLiveResult> {
  const parsed = actionGraphSchema.safeParse(args.version.graph);
  if (!parsed.success) {
    throw new PortError("graph_invalid", "The published graph is not in the expected format.");
  }
  const graph = parsed.data;
  const db = await getDb();
  const startedAt = Date.now();
  const inputHash = hashInput(args.input);
  let executionId = args.reuseExecutionId;
  if (executionId === undefined) {
    executionId = crypto.randomUUID();
    await db.insert(execution).values({
      id: executionId,
      ownerAddress: args.ownerAddress,
      actionId: args.action.id,
      actionVersionId: args.version.id,
      agentGrantId: args.agent?.id ?? null,
      caller: args.caller,
      status: "failed",
      errorCode: "internal_error",
      resourceId: args.resourceId ?? null,
      inputHash,
      inputSummary: redact(args.input),
    });
  }
  const runId = executionId;
  let result: ExecutionResult;
  try {
    result = await execute(graph, args.input ?? {}, getPorts({ ownerAddress: args.ownerAddress, executionId: runId }), {
      context: {
        mode: "live",
        ownerAddress: args.ownerAddress,
        agentId: args.agent?.id,
        actionVersionId: args.version.id,
        executionId: runId,
        resourceId: args.resourceId,
        payment: args.payment,
      },
      connectedIntegrations: await connectedIntegrationIds(args.ownerAddress),
      ...(needsLongBudget(graph) ? { budget: LONG_BUDGET } : {}),
    });
  } catch (error) {
    console.error(`[agei] run failed: ${error instanceof Error ? error.message : "unknown"}`);
    result = {
      status: "failed",
      error: { code: "internal_error", message: "The run failed unexpectedly." },
      trace: [],
    };
  }
  const status = statusOf(result, graph);
  const row = await loadExecutionRow(runId);
  await db.delete(nodeRun).where(eq(nodeRun.executionId, runId));
  if (result.trace.length > 0) {
    await db.insert(nodeRun).values(
      result.trace.map((run, index) => ({
        executionId: runId,
        seq: index,
        nodeId: run.nodeId,
        type: run.type,
        status: run.status,
        durationMs: run.durationMs,
        inputSummary: run.inputSummary ?? null,
        outputSummary: run.outputSummary ?? null,
        errorCode: run.error?.code ?? null,
      })),
    );
  }
  await db
    .update(execution)
    .set({
      status,
      errorCode: result.error?.code ?? null,
      outputSummary: redact(
        status === "succeeded" ? result.output : (result.error ?? (result.approvalId ? { approvalId: result.approvalId } : null)),
      ),
      durationMs: Date.now() - startedAt,
      ...(result.payment !== undefined && result.payment.transaction !== "" ? { txHash: result.payment.transaction } : {}),
      ...(status === "payment_required" && result.requirements !== undefined
        ? { resourceId: result.requirements.extra.resourceId }
        : {}),
    })
    .where(eq(execution.id, runId));
  const paymentTx = result.payment !== undefined && result.payment.transaction !== "" ? result.payment.transaction : null;
  return { executionId: runId, result, status, txHash: (row?.txHash as Hex | null | undefined) ?? paymentTx };
}
