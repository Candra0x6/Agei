import {
  type ActionGraph,
  type AddNodeCheck,
  canAddNode as canAddBaseNode,
  type ConnectionCandidate,
  type ConnectionRefusal,
  defaultConfig,
  edgeHandle,
  findNode,
  type GraphNode,
  handlesOf,
  isValidConnection,
  isWriteNode,
  nodeLabel,
  type NodeType,
  nodesOfType,
  type OutputHandle,
  outgoingEdges,
  parseNodeConfig,
} from "@/lib/contracts";

export type Point = { x: number; y: number };

const ID_BASE: Record<NodeType, string> = {
  trigger: "trigger",
  respond: "respond",
  api_request: "api",
  condition: "check",
  qie_wallet: "wallet",
  x402_payment: "payment",
  qie_id: "lookup",
  qusdc_transfer: "transfer",
  qiedex_quote: "quote",
  qiedex_swap: "swap",
  x402_call: "paid_call",
};

export function canAddNode(graph: ActionGraph, type: NodeType): AddNodeCheck {
  const base = canAddBaseNode(graph, type);
  if (!base.ok) {
    return base;
  }
  if (isWriteNode(type)) {
    const existing = graph.nodes.find((node) => isWriteNode(node.type));
    if (existing !== undefined) {
      return {
        ok: false,
        reason: `An action can move funds in only one step, and this graph already has ${nodeLabel(existing)}. Delete or replace it first.`,
      };
    }
  }
  return { ok: true };
}

const COLUMN_GAP = 300;
const ROW_GAP = 150;
const NODE_CLEARANCE = { x: 260, y: 120 };

export function nextNodeId(graph: ActionGraph, type: NodeType): string {
  const base = ID_BASE[type];
  const used = new Set(graph.nodes.map((node) => node.id));
  if (!used.has(base)) {
    return base;
  }
  let counter = 2;
  while (used.has(`${base}_${counter}`)) {
    counter += 1;
  }
  return `${base}_${counter}`;
}

function crowded(graph: ActionGraph, x: number, y: number): boolean {
  return graph.nodes.some(
    (node) =>
      Math.abs(node.position.x - x) < NODE_CLEARANCE.x &&
      Math.abs(node.position.y - y) < NODE_CLEARANCE.y,
  );
}

export function freePosition(graph: ActionGraph, x: number, y: number): Point {
  let nextY = y;
  for (let step = 0; step < 24 && crowded(graph, x, nextY); step += 1) {
    nextY += ROW_GAP;
  }
  return { x, y: nextY };
}

export function suggestPosition(graph: ActionGraph, afterId: string | null): Point {
  const after = afterId === null ? undefined : findNode(graph, afterId);
  if (after) {
    return freePosition(graph, after.position.x + COLUMN_GAP, after.position.y);
  }
  const rightmost = graph.nodes.reduce<GraphNode | null>(
    (best, node) => (best === null || node.position.x > best.position.x ? node : best),
    null,
  );
  if (rightmost === null) {
    return { x: 48, y: 140 };
  }
  return freePosition(graph, rightmost.position.x + COLUMN_GAP, rightmost.position.y);
}

function triggerInputsOfGraph(graph: ActionGraph): { name: string; type: string }[] {
  const trigger = nodesOfType(graph, "trigger")[0];
  const parsed = trigger ? parseNodeConfig("trigger", trigger.config) : null;
  return parsed && parsed.ok ? parsed.data.inputs.map((input) => ({ name: input.name, type: input.type })) : [];
}

function triggerReference(name: string): string {
  return `{{trigger.${name}}}`;
}

export function seedConfig(graph: ActionGraph, type: NodeType): Record<string, unknown> {
  const config = defaultConfig(type);
  const inputs = triggerInputsOfGraph(graph);
  const address = inputs.find((input) => input.type === "address");
  const amount = inputs.find((input) => input.name === "amount");
  switch (type) {
    case "qie_wallet":
      return address ? { ...config, address: triggerReference(address.name) } : config;
    case "qie_id": {
      const name = inputs.find((input) => input.name === "name");
      return name ? { ...config, name: triggerReference(name.name) } : config;
    }
    case "qusdc_transfer":
      return {
        ...config,
        to: address ? triggerReference(address.name) : config.to,
        amount: amount ? triggerReference(amount.name) : "0.05",
      };
    case "qiedex_quote":
    case "qiedex_swap":
      return amount ? { ...config, amountIn: triggerReference(amount.name) } : config;
    default:
      return config;
  }
}

export type ConnectResult =
  | { ok: true; graph: ActionGraph; edgeId: string }
  | { ok: false; code: ConnectionRefusal; reason: string };

export function connectNodes(graph: ActionGraph, candidate: ConnectionCandidate): ConnectResult {
  const check = isValidConnection(graph, candidate);
  if (!check.ok) {
    return check;
  }
  const source = findNode(graph, candidate.source);
  if (!source) {
    return { ok: false, code: "unknown_node", reason: "One of these nodes no longer exists." };
  }
  const outputs = handlesOf(source.type).outputs;
  const requested = candidate.sourceHandle ?? null;
  const handle: OutputHandle | undefined =
    outputs.find((output) => output === requested) ?? (outputs.length === 1 ? outputs[0] : undefined);
  if (handle === undefined) {
    return { ok: false, code: "choose_branch", reason: "Choose the true or false handle of the Condition." };
  }
  const edgeId = `e_${candidate.source}_${handle}_${candidate.target}`;
  return {
    ok: true,
    edgeId,
    graph: {
      ...graph,
      edges: [
        ...graph.edges,
        { id: edgeId, source: candidate.source, sourceHandle: handle, target: candidate.target, targetHandle: "in" },
      ],
    },
  };
}

export function firstFreeOutput(graph: ActionGraph, sourceId: string): OutputHandle | null {
  const source = findNode(graph, sourceId);
  if (!source) {
    return null;
  }
  const used = new Set(outgoingEdges(graph, sourceId).map((edge) => edgeHandle(graph, edge)));
  return handlesOf(source.type).outputs.find((handle) => !used.has(handle)) ?? null;
}

export type AddNodeResult =
  | { ok: true; graph: ActionGraph; nodeId: string; connected: boolean }
  | { ok: false; reason: string };

export function addNodeToGraph(
  graph: ActionGraph,
  type: NodeType,
  position: Point | null,
  afterId: string | null,
): AddNodeResult {
  const check = canAddNode(graph, type);
  if (!check.ok) {
    return { ok: false, reason: check.reason };
  }
  const nodeId = nextNodeId(graph, type);
  const node: GraphNode = {
    id: nodeId,
    type,
    position: position ?? suggestPosition(graph, afterId),
    config: seedConfig(graph, type),
  };
  const withNode: ActionGraph = { ...graph, nodes: [...graph.nodes, node] };
  if (position === null && afterId !== null && type !== "trigger") {
    const handle = firstFreeOutput(withNode, afterId);
    if (handle !== null) {
      const connected = connectNodes(withNode, {
        source: afterId,
        sourceHandle: handle,
        target: nodeId,
        targetHandle: "in",
      });
      if (connected.ok) {
        return { ok: true, graph: connected.graph, nodeId, connected: true };
      }
    }
  }
  return { ok: true, graph: withNode, nodeId, connected: false };
}

export function removeNodesFromGraph(graph: ActionGraph, ids: ReadonlySet<string>): ActionGraph {
  return {
    ...graph,
    nodes: graph.nodes.filter((node) => !ids.has(node.id)),
    edges: graph.edges.filter((edge) => !ids.has(edge.source) && !ids.has(edge.target)),
  };
}

export function removeEdgesFromGraph(graph: ActionGraph, ids: ReadonlySet<string>): ActionGraph {
  return { ...graph, edges: graph.edges.filter((edge) => !ids.has(edge.id)) };
}

export function setNodeConfig(
  graph: ActionGraph,
  id: string,
  config: Record<string, unknown>,
): ActionGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => (node.id === id ? { ...node, config } : node)),
  };
}

export type ReplaceResult =
  | { ok: true; graph: ActionGraph; nodeId: string; dropped: number }
  | { ok: false; reason: string };

export function replaceNodeInGraph(graph: ActionGraph, id: string, type: NodeType): ReplaceResult {
  const old = findNode(graph, id);
  if (!old) {
    return { ok: false, reason: "That node no longer exists." };
  }
  if (old.type === type) {
    return { ok: true, graph, nodeId: id, dropped: 0 };
  }
  const without = removeNodesFromGraph(graph, new Set([id]));
  const check = canAddNode(without, type);
  if (!check.ok) {
    return { ok: false, reason: check.reason };
  }
  const nodeId = nextNodeId(without, type);
  const title = old.config.title;
  const seeded = seedConfig(without, type);
  const node: GraphNode = {
    id: nodeId,
    type,
    position: old.position,
    config: typeof title === "string" && title !== "" ? { ...seeded, title } : seeded,
  };
  let next: ActionGraph = { ...without, nodes: [...without.nodes, node] };
  let dropped = 0;
  for (const edge of graph.edges) {
    if (edge.target === id) {
      const result = connectNodes(next, {
        source: edge.source,
        sourceHandle: edgeHandle(graph, edge),
        target: nodeId,
        targetHandle: "in",
      });
      if (result.ok) {
        next = result.graph;
      } else {
        dropped += 1;
      }
    } else if (edge.source === id) {
      const outputs = handlesOf(type).outputs;
      const wanted = edgeHandle(graph, edge);
      const handle = outputs.find((output) => output === wanted) ?? outputs[0];
      if (handle === undefined) {
        dropped += 1;
        continue;
      }
      const result = connectNodes(next, {
        source: nodeId,
        sourceHandle: handle,
        target: edge.target,
        targetHandle: "in",
      });
      if (result.ok) {
        next = result.graph;
      } else {
        dropped += 1;
      }
    }
  }
  return { ok: true, graph: next, nodeId, dropped };
}
