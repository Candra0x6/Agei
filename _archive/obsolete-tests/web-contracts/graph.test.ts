import { describe, expect, it } from "vitest";
import { defaultConfig } from "./node-config";
import { walletInsightGraph } from "./examples";
import { type ActionGraph, canAddNode, isValidConnection, type NodeType } from "./graph";

function node(id: string, type: NodeType) {
  return { id, type, position: { x: 0, y: 0 }, config: defaultConfig(type) };
}

function graphOf(nodes: [string, NodeType][], edges: [string, string, string?][] = []): ActionGraph {
  return {
    schemaVersion: 1,
    nodes: nodes.map(([id, type]) => node(id, type)),
    edges: edges.map(([source, target, handle], index) => ({
      id: `e${index}`,
      source,
      target,
      sourceHandle: handle === "true" || handle === "false" ? handle : "out",
      targetHandle: "in",
    })),
  };
}

function refusal(graph: ActionGraph, source: string, target: string, sourceHandle?: string | null, targetHandle?: string | null) {
  const result = isValidConnection(graph, { source, target, sourceHandle, targetHandle });
  return result.ok ? null : result.code;
}

describe("isValidConnection", () => {
  const base = graphOf([
    ["t", "trigger"],
    ["w", "qie_wallet"],
    ["a", "api_request"],
    ["c", "condition"],
    ["r", "respond"],
  ]);

  it("accepts a plain forward wire", () => {
    expect(isValidConnection(base, { source: "t", target: "w", sourceHandle: "out", targetHandle: "in" })).toEqual({ ok: true });
    expect(isValidConnection(base, { source: "t", target: "w" })).toEqual({ ok: true });
  });

  it("refuses a self loop", () => {
    expect(refusal(base, "w", "w")).toBe("self_loop");
  });

  it("refuses wires into the Trigger", () => {
    expect(refusal(base, "w", "t")).toBe("into_trigger");
  });

  it("refuses wires out of Respond", () => {
    expect(refusal(base, "r", "w")).toBe("out_of_respond");
  });

  it("refuses output to output and input as a source", () => {
    expect(refusal(base, "t", "w", "out", "out")).toBe("output_to_output");
    expect(refusal(base, "t", "w", "in", "in")).toBe("not_an_output");
  });

  it("asks for a branch on a Condition and refuses handles that do not exist", () => {
    expect(refusal(base, "c", "r", null)).toBe("choose_branch");
    expect(refusal(base, "w", "r", "true")).toBe("not_an_output");
  });

  it("refuses to reuse a Condition branch but lets out fan out", () => {
    const wired = graphOf(
      [
        ["t", "trigger"],
        ["c", "condition"],
        ["r1", "respond"],
        ["r2", "respond"],
        ["w", "qie_wallet"],
        ["a", "api_request"],
      ],
      [
        ["t", "c"],
        ["c", "r1", "true"],
        ["t", "w"],
      ],
    );
    expect(refusal(wired, "c", "r2", "true")).toBe("branch_in_use");
    expect(isValidConnection(wired, { source: "c", target: "r2", sourceHandle: "false" })).toEqual({ ok: true });
    expect(isValidConnection(wired, { source: "t", target: "a", sourceHandle: "out" })).toEqual({ ok: true });
  });

  it("refuses duplicates and cycles", () => {
    const wired = graphOf(
      [
        ["t", "trigger"],
        ["w", "qie_wallet"],
        ["a", "api_request"],
      ],
      [
        ["t", "w"],
        ["w", "a"],
      ],
    );
    expect(refusal(wired, "t", "w")).toBe("already_connected");
    expect(refusal(wired, "a", "w")).toBe("cycle");
  });

  it("refuses a payment wired after a node that does work", () => {
    const wired = graphOf(
      [
        ["t", "trigger"],
        ["w", "qie_wallet"],
        ["p", "x402_payment"],
      ],
      [["t", "w"]],
    );
    expect(refusal(wired, "w", "p")).toBe("payment_after_work");
    expect(isValidConnection(wired, { source: "t", target: "p" })).toEqual({ ok: true });
  });

  it("accepts every wire of the Wallet Insight example", () => {
    const full = walletInsightGraph();
    for (const edge of full.edges) {
      const without = { ...full, edges: full.edges.filter((candidate) => candidate.id !== edge.id) };
      expect(isValidConnection(without, { source: edge.source, target: edge.target, sourceHandle: edge.sourceHandle })).toEqual({ ok: true });
    }
  });
});

describe("canAddNode", () => {
  it("allows one Trigger and one x402 Payment only", () => {
    const graph = walletInsightGraph();
    expect(canAddNode(graph, "trigger").ok).toBe(false);
    expect(canAddNode(graph, "x402_payment").ok).toBe(false);
    expect(canAddNode(graph, "respond").ok).toBe(true);
    expect(canAddNode({ schemaVersion: 1, nodes: [], edges: [] }, "trigger").ok).toBe(true);
  });
});
