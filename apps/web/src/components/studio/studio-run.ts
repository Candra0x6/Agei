import { deriveRunVisual, dryRunLines, type RunVisual, traceFromEvents } from "@/lib/builder/trace-model";
import {
  type ActionGraph,
  type ExecutionResult,
  PortError,
  type TraceEvent,
} from "@/lib/contracts";
import type { ApiPort, RunTestArgs } from "@/lib/ports/types";
import type { RunSummary } from "./studio-store";

export type RunEnv = {
  api: ApiPort;
  actionId: string;
  graph: ActionGraph;
  signal: AbortSignal;
  dwellMs: number;
  onVisual: (visual: RunVisual) => void;
  onStage: (label: string) => void;
};

function abortError(): DOMException {
  return new DOMException("The run was stopped.", "AbortError");
}

export function sleep(milliseconds: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(abortError());
  }
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);
    function onAbort() {
      window.clearTimeout(timer);
      reject(abortError());
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function streamRun(env: RunEnv, args: RunTestArgs): Promise<ExecutionResult> {
  const events: TraceEvent[] = [];
  let result: ExecutionResult | null = null;
  let lastShown = 0;
  for await (const event of env.api.test(env.actionId, args, env.signal)) {
    if (env.signal.aborted) {
      throw abortError();
    }
    if (event.type !== "done" && env.dwellMs > 0) {
      const wait = env.dwellMs - (performance.now() - lastShown);
      if (wait > 0) {
        await sleep(wait, env.signal);
      }
    }
    events.push(event);
    if (event.type === "done") {
      result = event.result;
    }
    const snapshot = traceFromEvents(events);
    env.onVisual(
      deriveRunVisual(env.graph, snapshot.runs, snapshot.runningNodeId, event.type !== "done"),
    );
    lastShown = performance.now();
  }
  if (result === null) {
    throw new PortError("internal_error", "The run ended without a result.");
  }
  return result;
}

export async function runDry(env: RunEnv, input: Record<string, unknown>): Promise<ExecutionResult> {
  env.onStage("Running a dry run");
  return streamRun(env, { input, mode: "dry_run" });
}

export function summarizeResult(result: ExecutionResult): RunSummary {
  return {
    status: result.status === "succeeded" ? "succeeded" : "failed",
    latencyMs: Math.round(result.trace.reduce((total, run) => total + run.durationMs, 0)),
    output: result.output,
    trace: result.trace,
    lines: dryRunLines(result.trace),
    failure: result.status === "succeeded" ? null : (result.error?.message ?? "The run did not finish."),
  };
}
