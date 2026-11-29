import { describe, expect, it } from "vitest";
import { walletInsightGraph, qieNameResolverGraph } from "./examples";
import type { ActionGraph } from "./graph";
import { validateGraph, type ProblemCode } from "./validate";

function codes(graph: ActionGraph, secretNames?: string[]): ProblemCode[] {
  return validateGraph(graph, { secretNames }).problems.map((problem) => problem.code);
}

function edit(mutate: (graph: ActionGraph) => void): ActionGraph {
  const graph = walletInsightGraph();
  mutate(graph);
  return graph;
}

function nodeOf(graph: ActionGraph, id: string) {
  const found = graph.nodes.find((candidate) => candidate.id === id);
  if (!found) {
    throw new Error(`missing ${id}`);
  }
  return found;
}

describe("validateGraph", () => {
  it("accepts both example graphs", () => {
    expect(validateGraph(walletInsightGraph()).ok).toBe(true);
    expect(validateGraph(qieNameResolverGraph()).ok).toBe(true);
  });

  it("reports no_trigger and no_respond on an empty graph", () => {
    const result = codes({ schemaVersion: 1, nodes: [], edges: [] });
    expect(result).toContain("no_trigger");
    expect(result).toContain("no_respond");
  });

  it("reports multiple triggers", () => {
    const graph = edit((draft) => {
      draft.nodes.push({ ...nodeOf(draft, "trigger"), id: "trigger2" });
    });
    expect(codes(graph)).toContain("multiple_triggers");
  });

  it("reports a missing Respond", () => {
    const graph = edit((draft) => {
      draft.nodes = draft.nodes.filter((candidate) => candidate.type !== "respond");
      draft.edges = draft.edges.filter((edge) => !edge.target.startsWith("respond"));
    });
    expect(codes(graph)).toContain("no_respond");
  });

  it("reports cycles", () => {
    const graph = edit((draft) => {
      draft.edges.push({ id: "back", source: "wallet", sourceHandle: "out", target: "payment", targetHandle: "in" });
    });
    expect(codes(graph)).toContain("cycle");
  });

  it("reports nodes that the Trigger cannot reach", () => {
    const graph = edit((draft) => {
      draft.nodes.push({ id: "lonely", type: "qie_id", position: { x: 0, y: 0 }, config: { name: "alice.qie" } });
    });
    const problems = validateGraph(graph).problems;
    expect(problems.some((problem) => problem.code === "unreachable_node" && problem.nodeId === "lonely")).toBe(true);
  });

  it("reports a Condition branch that leads nowhere", () => {
    const graph = edit((draft) => {
      draft.edges = draft.edges.filter((edge) => edge.id !== "e_check_no");
      draft.nodes = draft.nodes.filter((candidate) => candidate.id !== "respond_no");
    });
    const problem = validateGraph(graph).problems.find((candidate) => candidate.code === "dangling_output");
    expect(problem?.nodeId).toBe("check");
    expect(problem?.message).toContain("false");
  });

  it("names the field when required config is missing", () => {
    const graph = edit((draft) => {
      nodeOf(draft, "wallet").config = { address: "", tokens: ["QIE"] };
    });
    const problem = validateGraph(graph).problems.find((candidate) => candidate.code === "required_config_missing");
    expect(problem?.nodeId).toBe("wallet");
    expect(problem?.message).toContain("address");
  });

  it("reports templates that point at missing, non-upstream or unknown things", () => {
    const missingNode = edit((draft) => {
      nodeOf(draft, "check").config = { left: "{{ghost.output.value}}", operator: "gt", right: "0" };
    });
    const notUpstream = edit((draft) => {
      nodeOf(draft, "wallet").config = { address: "{{check.output.result}}", tokens: ["QIE"] };
    });
    const unknownInput = edit((draft) => {
      nodeOf(draft, "wallet").config = { address: "{{trigger.wallet}}", tokens: ["QIE"] };
    });
    for (const graph of [missingNode, notUpstream, unknownInput]) {
      expect(codes(graph)).toContain("template_unresolved");
    }
  });

  it("reports a second payment node", () => {
    const graph = edit((draft) => {
      draft.nodes.push({ ...nodeOf(draft, "payment"), id: "payment2" });
    });
    expect(codes(graph)).toContain("multiple_payment_nodes");
  });

  it("reports a payment after work", () => {
    const graph = edit((draft) => {
      draft.edges = [
        { id: "a", source: "trigger", sourceHandle: "out", target: "wallet", targetHandle: "in" },
        { id: "b", source: "wallet", sourceHandle: "out", target: "payment", targetHandle: "in" },
        { id: "c", source: "payment", sourceHandle: "out", target: "check", targetHandle: "in" },
        { id: "d", source: "check", sourceHandle: "true", target: "respond_yes", targetHandle: "in" },
        { id: "e", source: "check", sourceHandle: "false", target: "respond_no", targetHandle: "in" },
      ];
    });
    expect(codes(graph)).toContain("payment_after_work");
  });

  it("reports work that can run without paying", () => {
    const graph = edit((draft) => {
      draft.nodes.push({ id: "extra", type: "qie_id", position: { x: 0, y: 0 }, config: { name: "alice.qie" } });
      draft.edges.push({ id: "x1", source: "trigger", sourceHandle: "out", target: "extra", targetHandle: "in" });
      draft.edges.push({ id: "x2", source: "extra", sourceHandle: "out", target: "respond_yes", targetHandle: "in" });
    });
    expect(validateGraph(graph).problems.some((problem) => problem.code === "payment_after_work" && problem.nodeId === "extra")).toBe(true);
  });

  it("allows a Condition and the Trigger before the payment", () => {
    const graph = edit((draft) => {
      draft.nodes.push({ id: "gate", type: "condition", position: { x: 0, y: 0 }, config: { left: "{{trigger.address}}", operator: "exists" } });
      draft.edges = [
        { id: "a", source: "trigger", sourceHandle: "out", target: "gate", targetHandle: "in" },
        { id: "b", source: "gate", sourceHandle: "true", target: "payment", targetHandle: "in" },
        { id: "b2", source: "gate", sourceHandle: "false", target: "respond_no", targetHandle: "in" },
        { id: "c", source: "payment", sourceHandle: "out", target: "wallet", targetHandle: "in" },
        { id: "d", source: "wallet", sourceHandle: "out", target: "check", targetHandle: "in" },
        { id: "e", source: "check", sourceHandle: "true", target: "respond_yes", targetHandle: "in" },
        { id: "f", source: "check", sourceHandle: "false", target: "respond_no", targetHandle: "in" },
      ];
    });
    expect(codes(graph)).not.toContain("payment_after_work");
  });

  it("requires QUSDC for payments", () => {
    const graph = edit((draft) => {
      nodeOf(draft, "payment").config = { amount: "0.01", token: "WQIE", payTo: "owner" };
    });
    expect(codes(graph)).toContain("payment_requires_qusdc");
  });

  it("warns, without blocking, about secrets that are not defined", () => {
    const graph = edit((draft) => {
      nodeOf(draft, "wallet").config = { address: "{{trigger.address}}", tokens: ["QIE"], note: "{{secret.API_KEY}}" };
    });
    const result = validateGraph(graph, { secretNames: ["OTHER"] });
    expect(result.ok).toBe(true);
    expect(result.warnings.map((warning) => warning.code)).toEqual(["secret_unknown"]);
  });
});
