import type { Edge, Node } from "@xyflow/react";
import type { NodeType } from "@/lib/contracts";

export type FlowNodeData = { config: Record<string, unknown> };
export type FlowNode = Node<FlowNodeData, NodeType>;
export type FlowEdge = Edge;
export type FlowState = { nodes: FlowNode[]; edges: FlowEdge[] };
