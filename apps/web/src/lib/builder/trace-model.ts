import {
  type ActionGraph,
  approvalReasonSchema,
  type ExecutionResult,
  type ExecutorDecision,
  isErrorCode,
  isWriteNode,
  type NodeRun,
  type NodeType,
  type TraceEvent,
} from "@/lib/contracts";

export type TraceSnapshot = {
  runs: NodeRun[];
  runningNodeId: string | null;
  result: ExecutionResult | null;
};

export function traceFromEvents(events: readonly TraceEvent[]): TraceSnapshot {
  const runs: NodeRun[] = [];
  let runningNodeId: string | null = null;
  let result: ExecutionResult | null = null;
  for (const event of events) {
    switch (event.type) {
      case "node_started":
        runningNodeId = event.nodeId;
        break;
      case "node_finished":
        runs.push(event.run);
        if (runningNodeId === event.run.nodeId) {
          runningNodeId = null;
        }
        break;
      case "done":
        result = event.result;
        runningNodeId = null;
        break;
    }
  }
  return { runs, runningNodeId, result };
}

export type NodeVisual =
  | "running"
  | "succeeded"
  | "failed"
  | "skipped"
  | "simulated"
  | "waiting_payment";

export type EdgeVisual = "running" | "done";

export type RunVisual = {
  active: boolean;
  executingId: string | null;
  nodes: Record<string, NodeVisual>;
  edges: Record<string, EdgeVisual>;
};

export const EMPTY_RUN_VISUAL: RunVisual = {
  active: false,
  executingId: null,
  nodes: {},
  edges: {},
};

export function visualOfRun(run: NodeRun): NodeVisual {
  if (run.status === "skipped") {
    return "skipped";
  }
  if (run.status === "failed") {
    return run.error?.code === "payment_required" ? "waiting_payment" : "failed";
  }
  return run.simulated ? "simulated" : "succeeded";
}

const FINISHED: readonly NodeVisual[] = ["succeeded", "simulated"];
const REACHED: readonly NodeVisual[] = ["succeeded", "simulated", "failed", "waiting_payment"];

export function deriveRunVisual(
  graph: ActionGraph,
  runs: readonly NodeRun[],
  runningNodeId: string | null,
  active: boolean,
): RunVisual {
  const nodes: Record<string, NodeVisual> = {};
  for (const run of runs) {
    nodes[run.nodeId] = visualOfRun(run);
  }
  if (runningNodeId !== null) {
    nodes[runningNodeId] = "running";
  }
  const edges: Record<string, EdgeVisual> = {};
  for (const edge of graph.edges) {
    const source = nodes[edge.source];
    const target = nodes[edge.target];
    if (target === "running") {
      edges[edge.id] = "running";
    } else if (
      source !== undefined &&
      target !== undefined &&
      FINISHED.includes(source) &&
      REACHED.includes(target)
    ) {
      edges[edge.id] = "done";
    }
  }
  return { active, executingId: runningNodeId, nodes, edges };
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : null;
}

export function summaryMessage(run: NodeRun): string | null {
  const summary = record(run.outputSummary);
  const message = summary?.message;
  return typeof message === "string" ? message : null;
}

export function thinLiquidityOf(run: NodeRun): { priceImpactBps: number } | null {
  if (run.type !== "qiedex_quote") {
    return null;
  }
  const summary = record(run.outputSummary);
  if (summary?.thinLiquidity !== true) {
    return null;
  }
  const impact = summary.priceImpactBps;
  return { priceImpactBps: typeof impact === "number" ? impact : 0 };
}

export function awaitsApproval(run: NodeRun): boolean {
  return isWriteNode(run.type) && run.status === "pending";
}

export type DryRunLine = {
  nodeId: string;
  type: NodeType;
  kind: "write" | "payment";
  text: string;
  decision: ExecutorDecision | null;
};

function decisionOf(value: unknown): ExecutorDecision | null {
  const raw = record(value);
  if (raw === null) {
    return null;
  }
  switch (raw.decision) {
    case "would_execute":
      return { decision: "would_execute" };
    case "would_need_approval": {
      const reason = approvalReasonSchema.safeParse(raw.reason);
      return reason.success ? { decision: "would_need_approval", reason: reason.data } : null;
    }
    case "would_reject": {
      const code = raw.code;
      const message = raw.message;
      return isErrorCode(code) && typeof message === "string" ? { decision: "would_reject", code, message } : null;
    }
    default:
      return null;
  }
}

const OUTCOME_SUFFIX = /\s*Nothing was (moved|charged)\.?\s*$/;

export function dryRunLines(runs: readonly NodeRun[]): DryRunLine[] {
  return runs.flatMap((run): DryRunLine[] => {
    if (run.simulated !== true || run.status !== "succeeded") {
      return [];
    }
    const kind = isWriteNode(run.type) ? "write" : run.type === "x402_payment" ? "payment" : null;
    const message = summaryMessage(run);
    if (kind === null || message === null) {
      return [];
    }
    const text = message.replace(OUTCOME_SUFFIX, "").replace(/\.$/, "");
    return [
      {
        nodeId: run.nodeId,
        type: run.type,
        kind,
        text,
        decision: decisionOf(record(run.outputSummary)?.decision),
      },
    ];
  });
}
