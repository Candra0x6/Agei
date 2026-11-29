import {
  type ActionGraph,
  edgeHandle,
  type GraphEdge,
  type GraphNode,
  OUTPUT_HANDLES,
  type OutputHandle,
} from "@/lib/contracts";
import type { FlowEdge, FlowNode, FlowState } from "./flow-types";
import { labelFor } from "./summary";

export const WIRE_EDGE_TYPE = "wire";

export function isOutputHandle(value: string | null | undefined): value is OutputHandle {
  return (
    value !== null && value !== undefined && (OUTPUT_HANDLES as readonly string[]).includes(value)
  );
}

function sameNode(previous: FlowNode, node: GraphNode): boolean {
  return (
    previous.type === node.type &&
    previous.position.x === node.position.x &&
    previous.position.y === node.position.y &&
    previous.data.config === node.config
  );
}

export function toFlowNode(node: GraphNode, previous?: FlowNode): FlowNode {
  if (previous && sameNode(previous, node)) {
    return previous;
  }
  return {
    ...previous,
    id: node.id,
    type: node.type,
    position: { x: node.position.x, y: node.position.y },
    data: { config: node.config },
    ariaLabel: labelFor(node.type, node.config),
  };
}

export function toFlowEdge(graph: ActionGraph, edge: GraphEdge, previous?: FlowEdge): FlowEdge {
  const handle = edgeHandle(graph, edge);
  if (
    previous &&
    previous.source === edge.source &&
    previous.target === edge.target &&
    previous.sourceHandle === handle
  ) {
    return previous;
  }
  return {
    ...previous,
    id: edge.id,
    type: WIRE_EDGE_TYPE,
    source: edge.source,
    sourceHandle: handle,
    target: edge.target,
    targetHandle: "in",
  };
}

export function toFlowState(graph: ActionGraph, previous?: FlowState): FlowState {
  const previousNodes = new Map((previous?.nodes ?? []).map((node) => [node.id, node] as const));
  const previousEdges = new Map((previous?.edges ?? []).map((edge) => [edge.id, edge] as const));
  return {
    nodes: graph.nodes.map((node) => toFlowNode(node, previousNodes.get(node.id))),
    edges: graph.edges.map((edge) => toFlowEdge(graph, edge, previousEdges.get(edge.id))),
  };
}

export function toGraph(nodes: readonly FlowNode[], edges: readonly FlowEdge[]): ActionGraph {
  const known = new Set(nodes.map((node) => node.id));
  return {
    schemaVersion: 1,
    nodes: nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: { x: Math.round(node.position.x), y: Math.round(node.position.y) },
      config: node.data.config,
    })),
    edges: edges.flatMap((edge): GraphEdge[] => {
      const handle = edge.sourceHandle;
      if (!isOutputHandle(handle) || !known.has(edge.source) || !known.has(edge.target)) {
        return [];
      }
      return [
        { id: edge.id, source: edge.source, sourceHandle: handle, target: edge.target, targetHandle: "in" },
      ];
    }),
  };
}

export function graphsEqual(left: ActionGraph, right: ActionGraph): boolean {
  return left === right || JSON.stringify(left) === JSON.stringify(right);
}
