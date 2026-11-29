import { z } from "zod";

export const NODE_TYPES = [
  "trigger",
  "respond",
  "condition",
  "qie_wallet",
  "qusdc_transfer",
  "qiedex_quote",
  "qiedex_swap",
  "qie_id",
  "api_request",
  "x402_payment",
  "x402_call",
] as const;

export type NodeType = (typeof NODE_TYPES)[number];
export const nodeTypeSchema = z.enum(NODE_TYPES);

export const WRITE_NODE_TYPES: readonly NodeType[] = ["qusdc_transfer", "qiedex_swap", "x402_call"];

export const WORK_NODE_TYPES: readonly NodeType[] = [
  "qie_wallet",
  "qusdc_transfer",
  "qiedex_quote",
  "qiedex_swap",
  "qie_id",
  "api_request",
  "x402_call",
];

export function isWorkNode(type: NodeType): boolean {
  return WORK_NODE_TYPES.includes(type);
}

export function isWriteNode(type: NodeType): boolean {
  return WRITE_NODE_TYPES.includes(type);
}

export const OUTPUT_HANDLES = ["out", "true", "false"] as const;
export type OutputHandle = (typeof OUTPUT_HANDLES)[number];
export type InputHandle = "in";

export const graphNodeSchema = z.object({
  id: z.string().min(1),
  type: nodeTypeSchema,
  position: z.object({ x: z.number(), y: z.number() }),
  config: z.record(z.string(), z.unknown()),
});

export const graphEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  sourceHandle: z.enum(OUTPUT_HANDLES).optional(),
  target: z.string().min(1),
  targetHandle: z.literal("in").optional(),
});

export const actionGraphSchema = z.object({
  schemaVersion: z.literal(1),
  nodes: z.array(graphNodeSchema),
  edges: z.array(graphEdgeSchema),
});

export type GraphNode = z.infer<typeof graphNodeSchema>;
export type GraphEdge = z.infer<typeof graphEdgeSchema>;
export type ActionGraph = z.infer<typeof actionGraphSchema>;

export function emptyGraph(): ActionGraph {
  return { schemaVersion: 1, nodes: [], edges: [] };
}

export function handlesOf(type: NodeType): { inputs: InputHandle[]; outputs: OutputHandle[] } {
  switch (type) {
    case "trigger":
      return { inputs: [], outputs: ["out"] };
    case "respond":
      return { inputs: ["in"], outputs: [] };
    case "condition":
      return { inputs: ["in"], outputs: ["true", "false"] };
    default:
      return { inputs: ["in"], outputs: ["out"] };
  }
}

export function findNode(graph: ActionGraph, id: string): GraphNode | undefined {
  return graph.nodes.find((node) => node.id === id);
}

export function nodesOfType(graph: ActionGraph, type: NodeType): GraphNode[] {
  return graph.nodes.filter((node) => node.type === type);
}

export function outgoingEdges(graph: ActionGraph, id: string): GraphEdge[] {
  return graph.edges.filter((edge) => edge.source === id);
}

export function incomingEdges(graph: ActionGraph, id: string): GraphEdge[] {
  return graph.edges.filter((edge) => edge.target === id);
}

export function edgeHandle(graph: ActionGraph, edge: GraphEdge): OutputHandle {
  if (edge.sourceHandle) {
    return edge.sourceHandle;
  }
  const source = findNode(graph, edge.source);
  const first = source ? handlesOf(source.type).outputs[0] : undefined;
  return first ?? "out";
}

export function topologicalOrder(graph: ActionGraph): string[] | null {
  const incoming = new Map<string, number>();
  for (const node of graph.nodes) {
    incoming.set(node.id, 0);
  }
  for (const edge of graph.edges) {
    if (incoming.has(edge.source) && incoming.has(edge.target)) {
      incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1);
    }
  }
  const queue = graph.nodes.filter((node) => (incoming.get(node.id) ?? 0) === 0).map((node) => node.id);
  const order: string[] = [];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) {
      break;
    }
    order.push(current);
    for (const edge of outgoingEdges(graph, current)) {
      if (!incoming.has(edge.target)) {
        continue;
      }
      const remaining = (incoming.get(edge.target) ?? 0) - 1;
      incoming.set(edge.target, remaining);
      if (remaining === 0) {
        queue.push(edge.target);
      }
    }
  }
  return order.length === graph.nodes.length ? order : null;
}

export function ancestorsOf(graph: ActionGraph, id: string): Set<string> {
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) {
      break;
    }
    for (const edge of incomingEdges(graph, current)) {
      if (!seen.has(edge.source)) {
        seen.add(edge.source);
        stack.push(edge.source);
      }
    }
  }
  return seen;
}

export function reachableFrom(graph: ActionGraph, id: string): Set<string> {
  const seen = new Set<string>([id]);
  const stack = [id];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) {
      break;
    }
    for (const edge of outgoingEdges(graph, current)) {
      if (!seen.has(edge.target)) {
        seen.add(edge.target);
        stack.push(edge.target);
      }
    }
  }
  return seen;
}

export function workUpstreamOfPayment(graph: ActionGraph): { paymentId: string; workId: string }[] {
  const found: { paymentId: string; workId: string }[] = [];
  for (const payment of nodesOfType(graph, "x402_payment")) {
    const ancestors = ancestorsOf(graph, payment.id);
    for (const ancestorId of ancestors) {
      const ancestor = findNode(graph, ancestorId);
      if (ancestor && isWorkNode(ancestor.type)) {
        found.push({ paymentId: payment.id, workId: ancestor.id });
      }
    }
  }
  return found;
}

export type ConnectionCandidate = {
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
};

export const CONNECTION_REFUSALS = [
  "self_loop",
  "unknown_node",
  "not_an_output",
  "not_an_input",
  "output_to_output",
  "into_trigger",
  "out_of_respond",
  "choose_branch",
  "branch_in_use",
  "already_connected",
  "cycle",
  "payment_after_work",
] as const;

export type ConnectionRefusal = (typeof CONNECTION_REFUSALS)[number];

export type ConnectionCheck = { ok: true } | { ok: false; code: ConnectionRefusal; reason: string };

function refuse(code: ConnectionRefusal, reason: string): ConnectionCheck {
  return { ok: false, code, reason };
}

function isOutputHandle(value: string): value is OutputHandle {
  return (OUTPUT_HANDLES as readonly string[]).includes(value);
}

export function isValidConnection(graph: ActionGraph, candidate: ConnectionCandidate): ConnectionCheck {
  if (candidate.source === candidate.target) {
    return refuse("self_loop", "A node cannot connect to itself.");
  }
  const source = findNode(graph, candidate.source);
  const target = findNode(graph, candidate.target);
  if (!source || !target) {
    return refuse("unknown_node", "One of these nodes no longer exists.");
  }
  if (candidate.sourceHandle === "in") {
    return refuse("not_an_output", "Start the wire from an output handle on the right side of a node.");
  }
  if (candidate.targetHandle && isOutputHandle(candidate.targetHandle)) {
    return refuse("output_to_output", "Wire an output into an input. Two outputs cannot be joined.");
  }
  if (source.type === "respond") {
    return refuse("out_of_respond", "Respond ends a branch, so nothing can follow it.");
  }
  if (target.type === "trigger") {
    return refuse("into_trigger", "Nothing can feed the Trigger. Every run starts there.");
  }
  const sourceOutputs = handlesOf(source.type).outputs;
  const handle = candidate.sourceHandle ?? (sourceOutputs.length === 1 ? sourceOutputs[0] : null);
  if (handle === null || handle === undefined) {
    return refuse("choose_branch", "Choose the true or false handle of the Condition.");
  }
  if (!isOutputHandle(handle) || !sourceOutputs.includes(handle)) {
    return refuse("not_an_output", "That handle does not exist on this node.");
  }
  const sameHandleEdges = outgoingEdges(graph, source.id).filter((edge) => edgeHandle(graph, edge) === handle);
  if (handle !== "out" && sameHandleEdges.length > 0) {
    return refuse(
      "branch_in_use",
      `The ${handle} branch already has a wire. Remove it first, or use the other branch.`,
    );
  }
  if (sameHandleEdges.some((edge) => edge.target === target.id)) {
    return refuse("already_connected", "These two nodes are already connected.");
  }
  if (reachableFrom(graph, target.id).has(source.id)) {
    return refuse("cycle", "This wire would create a loop. A run must move forward from start to finish.");
  }
  const before = workUpstreamOfPayment(graph).length;
  const hypothetical: ActionGraph = {
    ...graph,
    edges: [
      ...graph.edges,
      {
        id: "candidate",
        source: source.id,
        sourceHandle: handle,
        target: target.id,
        targetHandle: "in",
      },
    ],
  };
  if (workUpstreamOfPayment(hypothetical).length > before) {
    return refuse(
      "payment_after_work",
      "x402 Payment must come before any node that does work, so a caller always pays before being served.",
    );
  }
  return { ok: true };
}

export type AddNodeCheck = { ok: true } | { ok: false; reason: string };

export function canAddNode(graph: ActionGraph, type: NodeType): AddNodeCheck {
  if (type === "trigger" && nodesOfType(graph, "trigger").length > 0) {
    return { ok: false, reason: "An action has exactly one Trigger, and this graph already has it." };
  }
  if (type === "x402_payment" && nodesOfType(graph, "x402_payment").length > 0) {
    return { ok: false, reason: "An action can charge only once, and this graph already has an x402 Payment." };
  }
  return { ok: true };
}
