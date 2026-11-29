import type { Connection, EdgeChangeset, NodeChangeset } from "@xyflow/react";
import { create } from "zustand";
import {
  type ActionGraph,
  detailsRecord,
  emptyGraph,
  type NodeType,
  type PortError,
  walletInsightGraph,
} from "@/lib/contracts";
import type { FlowEdge, FlowNode } from "@/lib/builder/flow-types";
import { graphsEqual, toFlowState, toGraph } from "@/lib/builder/graph-flow";
import {
  addNodeToGraph,
  type AddNodeResult,
  connectNodes,
  type ConnectResult,
  type Point,
  removeEdgesFromGraph,
  removeNodesFromGraph,
  replaceNodeInGraph,
  type ReplaceResult,
  setNodeConfig,
} from "@/lib/builder/graph-ops";
import { EMPTY_RUN_VISUAL, type RunVisual } from "@/lib/builder/trace-model";

export type SaveStatus = "idle" | "saving" | "error" | "conflict";
export type SaveDisplay = "saved" | "pending" | "saving" | "error" | "conflict";
export type Refusal = { key: number; code: string; reason: string };

const HISTORY_LIMIT = 100;
const COALESCE_MS = 1200;

export type BuilderState = {
  actionId: string | null;
  graph: ActionGraph;
  nodes: FlowNode[];
  edges: FlowEdge[];
  past: ActionGraph[];
  future: ActionGraph[];
  lastEdit: { key: string; at: number } | null;
  revision: number;
  dirty: boolean;
  saveStatus: SaveStatus;
  saveError: PortError | null;
  conflictRevision: number | null;
  refusal: Refusal | null;
  run: RunVisual;
  fitRequest: number;
  saveNow: (() => Promise<boolean>) | null;
  load: (args: { actionId: string | null; graph: ActionGraph; revision: number }) => void;
  adopt: (args: { graph: ActionGraph; revision: number }) => void;
  applyNodeChanges: (changes: NodeChangeset<FlowNode>) => void;
  applyEdgeChanges: (changes: EdgeChangeset<FlowEdge>) => void;
  connect: (connection: Connection) => ConnectResult;
  addNode: (type: NodeType, options?: { position?: Point; afterId?: string | null }) => AddNodeResult;
  removeSelected: () => void;
  removeNodes: (ids: readonly string[]) => void;
  removeEdges: (ids: readonly string[]) => void;
  replaceNode: (id: string, type: NodeType) => ReplaceResult;
  updateConfig: (id: string, config: Record<string, unknown>) => void;
  selectNode: (id: string | null) => void;
  insertExample: () => void;
  undo: () => void;
  redo: () => void;
  requestFit: () => void;
  setRefusal: (code: string, reason: string) => void;
  clearRefusal: () => void;
  setRunVisual: (run: RunVisual) => void;
  beginSave: () => void;
  finishSave: (saved: ActionGraph, revision: number) => void;
  failSave: (error: PortError) => void;
  overwriteConflict: () => void;
  registerSaveNow: (saveNow: (() => Promise<boolean>) | null) => void;
};

export function singleSelectedId(nodes: readonly FlowNode[]): string | null {
  let found: string | null = null;
  for (const node of nodes) {
    if (node.selected === true) {
      if (found !== null) {
        return null;
      }
      found = node.id;
    }
  }
  return found;
}

function withSelection(nodes: FlowNode[], selectId: string | null): FlowNode[] {
  return nodes.map((node) => {
    const selected = node.id === selectId;
    return node.selected === selected ? node : { ...node, selected };
  });
}

type ApplyOptions = { coalesceKey?: string; selectId?: string | null };

function applyGraphTo(
  state: BuilderState,
  next: ActionGraph,
  options: ApplyOptions = {},
): Partial<BuilderState> {
  if (graphsEqual(state.graph, next)) {
    return {};
  }
  const flow = toFlowState(next, { nodes: state.nodes, edges: state.edges });
  const nodes = options.selectId === undefined ? flow.nodes : withSelection(flow.nodes, options.selectId);
  const now = Date.now();
  const coalesce =
    options.coalesceKey !== undefined &&
    state.lastEdit !== null &&
    state.lastEdit.key === options.coalesceKey &&
    now - state.lastEdit.at < COALESCE_MS;
  return {
    graph: next,
    nodes,
    edges: flow.edges,
    past: coalesce ? state.past : [...state.past, state.graph].slice(-HISTORY_LIMIT),
    future: [],
    lastEdit: options.coalesceKey === undefined ? null : { key: options.coalesceKey, at: now },
    dirty: true,
    saveStatus: state.saveStatus === "error" ? "idle" : state.saveStatus,
    run: EMPTY_RUN_VISUAL,
  };
}

function commitFlow(state: BuilderState, nodes: FlowNode[], edges: FlowEdge[]): Partial<BuilderState> {
  const next = toGraph(nodes, edges);
  if (graphsEqual(state.graph, next)) {
    return { nodes, edges };
  }
  return applyGraphTo({ ...state, nodes, edges }, next);
}

function replaceGraph(
  state: BuilderState,
  graph: ActionGraph,
  revision: number,
  actionId: string | null,
): Partial<BuilderState> {
  const flow = toFlowState(graph);
  return {
    actionId,
    graph,
    nodes: flow.nodes,
    edges: flow.edges,
    past: [],
    future: [],
    lastEdit: null,
    revision,
    dirty: false,
    saveStatus: "idle",
    saveError: null,
    conflictRevision: null,
    refusal: null,
    run: EMPTY_RUN_VISUAL,
    fitRequest: state.fitRequest + 1,
  };
}

export const useBuilderStore = create<BuilderState>()((set, get) => ({
  actionId: null,
  graph: emptyGraph(),
  nodes: [],
  edges: [],
  past: [],
  future: [],
  lastEdit: null,
  revision: 0,
  dirty: false,
  saveStatus: "idle",
  saveError: null,
  conflictRevision: null,
  refusal: null,
  run: EMPTY_RUN_VISUAL,
  fitRequest: 0,
  saveNow: null,

  load: ({ actionId, graph, revision }) => {
    set(replaceGraph(get(), graph, revision, actionId));
  },

  adopt: ({ graph, revision }) => {
    const state = get();
    set(replaceGraph(state, graph, revision, state.actionId));
  },

  applyNodeChanges: (changes) => {
    const state = get();
    const items = changes.toArray();
    const nodes = changes.applyTo(state.nodes);
    const removed = new Set<string>();
    let structural = false;
    for (const change of items) {
      if (change.type === "remove") {
        removed.add(change.id);
        structural = true;
      } else if (change.type === "add" || change.type === "replace") {
        structural = true;
      } else if (change.type === "position" && change.dragging === false) {
        structural = true;
      }
    }
    if (!structural) {
      set({ nodes });
      return;
    }
    const edges =
      removed.size === 0
        ? state.edges
        : state.edges.filter((edge) => !removed.has(edge.source) && !removed.has(edge.target));
    set(commitFlow(state, nodes, edges));
  },

  applyEdgeChanges: (changes) => {
    const state = get();
    const items = changes.toArray();
    const edges = changes.applyTo(state.edges);
    const structural = items.some(
      (change) => change.type === "remove" || change.type === "add" || change.type === "replace",
    );
    set(structural ? commitFlow(state, state.nodes, edges) : { edges });
  },

  connect: (connection) => {
    const state = get();
    const result = connectNodes(state.graph, {
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle,
      targetHandle: connection.targetHandle,
    });
    if (!result.ok) {
      set({ refusal: { key: Date.now(), code: result.code, reason: result.reason } });
      return result;
    }
    set(applyGraphTo(state, result.graph));
    return result;
  },

  addNode: (type, options = {}) => {
    const state = get();
    const position = options.position ?? null;
    const afterId =
      position !== null
        ? null
        : options.afterId !== undefined
          ? options.afterId
          : singleSelectedId(state.nodes);
    const result = addNodeToGraph(state.graph, type, position, afterId);
    if (!result.ok) {
      set({ refusal: { key: Date.now(), code: "cannot_add", reason: result.reason } });
      return result;
    }
    set(applyGraphTo(state, result.graph, { selectId: result.nodeId }));
    return result;
  },

  removeSelected: () => {
    const state = get();
    const nodeIds = new Set(state.nodes.filter((node) => node.selected === true).map((node) => node.id));
    const edgeIds = new Set(state.edges.filter((edge) => edge.selected === true).map((edge) => edge.id));
    if (nodeIds.size === 0 && edgeIds.size === 0) {
      return;
    }
    const next = removeEdgesFromGraph(removeNodesFromGraph(state.graph, nodeIds), edgeIds);
    set(applyGraphTo(state, next));
  },

  removeNodes: (ids) => {
    const state = get();
    set(applyGraphTo(state, removeNodesFromGraph(state.graph, new Set(ids))));
  },

  removeEdges: (ids) => {
    const state = get();
    set(applyGraphTo(state, removeEdgesFromGraph(state.graph, new Set(ids))));
  },

  replaceNode: (id, type) => {
    const state = get();
    const result = replaceNodeInGraph(state.graph, id, type);
    if (!result.ok) {
      set({ refusal: { key: Date.now(), code: "cannot_replace", reason: result.reason } });
      return result;
    }
    set(applyGraphTo(state, result.graph, { selectId: result.nodeId }));
    return result;
  },

  updateConfig: (id, config) => {
    const state = get();
    set(applyGraphTo(state, setNodeConfig(state.graph, id, config), { coalesceKey: `config:${id}` }));
  },

  selectNode: (id) => {
    set({ nodes: withSelection(get().nodes, id) });
  },

  insertExample: () => {
    const state = get();
    set({
      ...applyGraphTo(state, walletInsightGraph(), { selectId: null }),
      fitRequest: state.fitRequest + 1,
    });
  },

  undo: () => {
    const state = get();
    const previous = state.past[state.past.length - 1];
    if (previous === undefined) {
      return;
    }
    const flow = toFlowState(previous, { nodes: state.nodes, edges: state.edges });
    set({
      graph: previous,
      nodes: flow.nodes,
      edges: flow.edges,
      past: state.past.slice(0, -1),
      future: [state.graph, ...state.future].slice(0, HISTORY_LIMIT),
      lastEdit: null,
      dirty: true,
      saveStatus: state.saveStatus === "error" ? "idle" : state.saveStatus,
      run: EMPTY_RUN_VISUAL,
    });
  },

  redo: () => {
    const state = get();
    const next = state.future[0];
    if (next === undefined) {
      return;
    }
    const flow = toFlowState(next, { nodes: state.nodes, edges: state.edges });
    set({
      graph: next,
      nodes: flow.nodes,
      edges: flow.edges,
      past: [...state.past, state.graph].slice(-HISTORY_LIMIT),
      future: state.future.slice(1),
      lastEdit: null,
      dirty: true,
      saveStatus: state.saveStatus === "error" ? "idle" : state.saveStatus,
      run: EMPTY_RUN_VISUAL,
    });
  },

  requestFit: () => {
    set({ fitRequest: get().fitRequest + 1 });
  },

  setRefusal: (code, reason) => {
    set({ refusal: { key: Date.now(), code, reason } });
  },

  clearRefusal: () => {
    set({ refusal: null });
  },

  setRunVisual: (run) => {
    set({ run });
  },

  beginSave: () => {
    set({ saveStatus: "saving", saveError: null });
  },

  finishSave: (saved, revision) => {
    set((state) => ({
      revision,
      saveStatus: "idle",
      saveError: null,
      dirty: state.graph !== saved,
    }));
  },

  failSave: (error) => {
    if (error.status === 409) {
      const current = detailsRecord(error).currentRevision;
      set({
        saveStatus: "conflict",
        saveError: error,
        conflictRevision: typeof current === "number" ? current : null,
      });
      return;
    }
    set({ saveStatus: "error", saveError: error });
  },

  overwriteConflict: () => {
    set((state) => ({
      revision: state.conflictRevision ?? state.revision,
      saveStatus: "idle",
      saveError: null,
      conflictRevision: null,
    }));
  },

  registerSaveNow: (saveNow) => {
    set({ saveNow });
  },
}));

export function selectSaveDisplay(state: BuilderState): SaveDisplay {
  if (state.saveStatus === "conflict") {
    return "conflict";
  }
  if (state.saveStatus === "saving") {
    return "saving";
  }
  if (state.saveStatus === "error") {
    return "error";
  }
  return state.dirty ? "pending" : "saved";
}
