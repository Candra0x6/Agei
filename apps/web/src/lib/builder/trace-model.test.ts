import { describe, expect, it } from "vitest";
import { type NodeRun, type TraceEvent, walletInsightGraph } from "@/lib/contracts";
import {
  awaitsApproval,
  deriveRunVisual,
  summaryMessage,
  thinLiquidityOf,
  traceFromEvents,
  visualOfRun,
} from "./trace-model";

function run(partial: Partial<NodeRun> & Pick<NodeRun, "nodeId" | "type">): NodeRun {
  return {
    status: "succeeded",
    startedAt: 0,
    durationMs: 10,
    inputSummary: null,
    outputSummary: null,
    ...partial,
  };
}

describe("traceFromEvents", () => {
  it("tracks the running node and finished runs", () => {
    const events: TraceEvent[] = [
      { type: "node_started", nodeId: "trigger", at: 1 },
      { type: "node_finished", run: run({ nodeId: "trigger", type: "trigger" }) },
      { type: "node_started", nodeId: "payment", at: 2 },
    ];
    const snapshot = traceFromEvents(events);
    expect(snapshot.runs.map((entry) => entry.nodeId)).toEqual(["trigger"]);
    expect(snapshot.runningNodeId).toBe("payment");
    expect(snapshot.result).toBeNull();
  });

  it("records skipped runs that never started and the final result", () => {
    const skipped = run({ nodeId: "respond_no", type: "respond", status: "skipped", durationMs: 0 });
    const snapshot = traceFromEvents([
      { type: "node_finished", run: skipped },
      { type: "done", result: { status: "succeeded", trace: [skipped] } },
    ]);
    expect(snapshot.runs).toEqual([skipped]);
    expect(snapshot.runningNodeId).toBeNull();
    expect(snapshot.result?.status).toBe("succeeded");
  });
});

describe("visualOfRun", () => {
  it("maps every kind of run", () => {
    expect(visualOfRun(run({ nodeId: "a", type: "api_request" }))).toBe("succeeded");
    expect(visualOfRun(run({ nodeId: "a", type: "x402_payment", simulated: true }))).toBe("simulated");
    expect(visualOfRun(run({ nodeId: "a", type: "respond", status: "skipped" }))).toBe("skipped");
    expect(
      visualOfRun(
        run({ nodeId: "a", type: "qie_wallet", status: "failed", error: { code: "rpc_unavailable", message: "x" } }),
      ),
    ).toBe("failed");
    expect(
      visualOfRun(
        run({ nodeId: "a", type: "x402_payment", status: "failed", error: { code: "payment_required", message: "x" } }),
      ),
    ).toBe("waiting_payment");
  });
});

describe("deriveRunVisual", () => {
  it("marks the running node and the wire that leads into it", () => {
    const graph = walletInsightGraph();
    const visual = deriveRunVisual(
      graph,
      [run({ nodeId: "trigger", type: "trigger" })],
      "payment",
      true,
    );
    expect(visual.executingId).toBe("payment");
    expect(visual.nodes.payment).toBe("running");
    expect(visual.edges.e_trigger_payment).toBe("running");
    expect(visual.active).toBe(true);
  });

  it("marks a wire done when both ends finished", () => {
    const graph = walletInsightGraph();
    const visual = deriveRunVisual(
      graph,
      [run({ nodeId: "trigger", type: "trigger" }), run({ nodeId: "payment", type: "x402_payment", simulated: true })],
      null,
      false,
    );
    expect(visual.edges.e_trigger_payment).toBe("done");
    expect(visual.edges.e_payment_wallet).toBeUndefined();
  });
});

describe("run helpers", () => {
  it("reads the summary message", () => {
    expect(
      summaryMessage(run({ nodeId: "a", type: "x402_payment", outputSummary: { message: "Would charge 0.010000 QUSDC" } })),
    ).toBe("Would charge 0.010000 QUSDC");
    expect(summaryMessage(run({ nodeId: "a", type: "x402_payment" }))).toBeNull();
  });

  it("detects thin liquidity on a quote", () => {
    expect(
      thinLiquidityOf(
        run({ nodeId: "q", type: "qiedex_quote", outputSummary: { thinLiquidity: true, priceImpactBps: 340 } }),
      ),
    ).toEqual({ priceImpactBps: 340 });
    expect(thinLiquidityOf(run({ nodeId: "q", type: "qiedex_quote", outputSummary: { thinLiquidity: false } }))).toBeNull();
  });

  it("detects a transfer that waits for approval", () => {
    expect(awaitsApproval(run({ nodeId: "t", type: "qusdc_transfer", status: "pending" }))).toBe(true);
    expect(awaitsApproval(run({ nodeId: "t", type: "qusdc_transfer" }))).toBe(false);
  });
});
