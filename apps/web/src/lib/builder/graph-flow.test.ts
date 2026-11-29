import { describe, expect, it } from "vitest";
import { type ActionGraph, walletInsightGraph } from "@/lib/contracts";
import { graphsEqual, toFlowState, toGraph } from "./graph-flow";

describe("graph and flow conversion", () => {
  it("round-trips the example graph without changing it", () => {
    const graph = walletInsightGraph();
    const flow = toFlowState(graph);
    expect(toGraph(flow.nodes, flow.edges)).toEqual(graph);
  });

  it("reuses unchanged nodes and edges", () => {
    const graph = walletInsightGraph();
    const first = toFlowState(graph);
    const second = toFlowState(graph, first);
    expect(second.nodes[0]).toBe(first.nodes[0]);
    expect(second.edges[0]).toBe(first.edges[0]);
  });

  it("keeps measured size and selection when a node moves", () => {
    const graph = walletInsightGraph();
    const first = toFlowState(graph);
    const measured = first.nodes.map((node, index) =>
      index === 0 ? { ...node, selected: true, measured: { width: 232, height: 96 } } : node,
    );
    const moved: ActionGraph = {
      ...graph,
      nodes: graph.nodes.map((node, index) =>
        index === 0 ? { ...node, position: { x: 10, y: 20 } } : node,
      ),
    };
    const next = toFlowState(moved, { nodes: measured, edges: first.edges });
    expect(next.nodes[0]?.position).toEqual({ x: 10, y: 20 });
    expect(next.nodes[0]?.selected).toBe(true);
    expect(next.nodes[0]?.measured).toEqual({ width: 232, height: 96 });
  });

  it("derives a missing source handle from the node type", () => {
    const graph: ActionGraph = {
      schemaVersion: 1,
      nodes: [
        { id: "a", type: "trigger", position: { x: 0, y: 0 }, config: { inputs: [] } },
        { id: "b", type: "respond", position: { x: 300, y: 0 }, config: { fields: [] } },
      ],
      edges: [{ id: "e", source: "a", target: "b" }],
    };
    expect(toFlowState(graph).edges[0]?.sourceHandle).toBe("out");
  });

  it("drops edges whose endpoints are gone and rounds positions", () => {
    const flow = toFlowState(walletInsightGraph());
    const nodes = flow.nodes
      .filter((node) => node.id !== "wallet")
      .map((node) => ({ ...node, position: { x: node.position.x + 0.4, y: node.position.y + 0.6 } }));
    const graph = toGraph(nodes, flow.edges);
    expect(graph.edges.some((edge) => edge.source === "wallet" || edge.target === "wallet")).toBe(false);
    expect(graph.nodes[0]?.position).toEqual({ x: 0, y: 161 });
  });

  it("compares graphs by content", () => {
    expect(graphsEqual(walletInsightGraph(), walletInsightGraph())).toBe(true);
    const base = walletInsightGraph();
    const changed: ActionGraph = {
      ...base,
      nodes: base.nodes.map((node, index) =>
        index === 0 ? { ...node, position: { x: 1, y: 1 } } : node,
      ),
    };
    expect(graphsEqual(walletInsightGraph(), changed)).toBe(false);
  });
});
