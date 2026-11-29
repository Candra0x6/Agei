import { describe, expect, it } from "vitest";
import { emptyGraph, walletInsightGraph } from "@/lib/contracts";
import {
  addNodeToGraph,
  connectNodes,
  nextNodeId,
  removeNodesFromGraph,
  replaceNodeInGraph,
  seedConfig,
  suggestPosition,
} from "./graph-ops";

describe("nextNodeId", () => {
  it("uses the base name first and numbers the rest", () => {
    expect(nextNodeId(emptyGraph(), "trigger")).toBe("trigger");
    expect(nextNodeId(walletInsightGraph(), "qie_wallet")).toBe("wallet_2");
    expect(nextNodeId(walletInsightGraph(), "respond")).toBe("respond");
  });
});

describe("suggestPosition", () => {
  it("starts at a fixed point on an empty canvas", () => {
    expect(suggestPosition(emptyGraph(), null)).toEqual({ x: 48, y: 140 });
  });

  it("places the next step to the right of the selected node", () => {
    expect(suggestPosition(walletInsightGraph(), "trigger")).toEqual({ x: 300, y: 310 });
  });
});

describe("addNodeToGraph", () => {
  it("refuses a second Trigger with a reason", () => {
    const result = addNodeToGraph(walletInsightGraph(), "trigger", null, null);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("Trigger");
    }
  });

  it("wires a click-added node after the selected one", () => {
    const first = addNodeToGraph(emptyGraph(), "trigger", null, null);
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }
    const second = addNodeToGraph(first.graph, "respond", null, first.nodeId);
    expect(second.ok).toBe(true);
    if (!second.ok) {
      return;
    }
    expect(second.connected).toBe(true);
    expect(second.graph.edges).toEqual([
      { id: "e_trigger_out_respond", source: "trigger", sourceHandle: "out", target: "respond", targetHandle: "in" },
    ]);
  });

  it("does not wire a dropped node", () => {
    const first = addNodeToGraph(emptyGraph(), "trigger", null, null);
    if (!first.ok) {
      throw new Error("expected the trigger to be added");
    }
    const dropped = addNodeToGraph(first.graph, "respond", { x: 500, y: 100 }, first.nodeId);
    expect(dropped.ok && dropped.connected).toBe(false);
  });
});

describe("seedConfig", () => {
  it("points a new wallet node at the trigger address input", () => {
    expect(seedConfig(walletInsightGraph(), "qie_wallet").address).toBe("{{trigger.address}}");
  });
});

describe("connectNodes", () => {
  it("refuses a wire into the Trigger", () => {
    const result = connectNodes(walletInsightGraph(), {
      source: "wallet",
      sourceHandle: "out",
      target: "trigger",
      targetHandle: "in",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("into_trigger");
    }
  });

  it("refuses a loop", () => {
    const result = connectNodes(walletInsightGraph(), {
      source: "wallet",
      sourceHandle: "out",
      target: "payment",
      targetHandle: "in",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("cycle");
    }
  });

  it("refuses to reuse a Condition branch", () => {
    const result = connectNodes(walletInsightGraph(), {
      source: "check",
      sourceHandle: "true",
      target: "respond_no",
      targetHandle: "in",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("branch_in_use");
    }
  });

  it("refuses a wire out of Respond", () => {
    const result = connectNodes(walletInsightGraph(), {
      source: "respond_yes",
      sourceHandle: "out",
      target: "wallet",
      targetHandle: "in",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("out_of_respond");
    }
  });

  it("adds a valid wire with a stable id", () => {
    const base = walletInsightGraph();
    const without = { ...base, edges: base.edges.filter((edge) => edge.id !== "e_wallet_check") };
    const result = connectNodes(without, {
      source: "wallet",
      sourceHandle: "out",
      target: "check",
      targetHandle: "in",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.edgeId).toBe("e_wallet_out_check");
      expect(result.graph.edges).toHaveLength(base.edges.length);
    }
  });
});

describe("removeNodesFromGraph", () => {
  it("removes the wires of a removed node", () => {
    const next = removeNodesFromGraph(walletInsightGraph(), new Set(["wallet"]));
    expect(next.nodes).toHaveLength(5);
    expect(next.edges).toHaveLength(3);
  });
});

describe("replaceNodeInGraph", () => {
  it("swaps the type and keeps the wires that are still valid", () => {
    const result = replaceNodeInGraph(walletInsightGraph(), "wallet", "qie_id");
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.nodeId).toBe("lookup");
    expect(result.dropped).toBe(0);
    expect(result.graph.nodes.some((node) => node.id === "wallet")).toBe(false);
    expect(result.graph.edges).toHaveLength(5);
  });

  it("refuses a second Trigger", () => {
    const result = replaceNodeInGraph(walletInsightGraph(), "wallet", "trigger");
    expect(result.ok).toBe(false);
  });
});
