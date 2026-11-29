"use client";

import "@xyflow/react/dist/base.css";
import "./studio.css";
import {
  Background,
  BackgroundVariant,
  type EdgeTypes,
  type FitViewOptions,
  type IsValidConnection,
  type NodeTypes,
  type OnConnectEnd,
  ReactFlow,
  useReactFlow,
} from "@xyflow/react";
import { type DragEvent, useCallback, useEffect, useRef } from "react";
import { Ledger } from "@/components/ledger";
import { Button } from "@/components/ui/button";
import type { FlowEdge, FlowNode } from "@/lib/builder/flow-types";
import { WIRE_EDGE_TYPE } from "@/lib/builder/graph-flow";
import { isValidConnection, NODE_TYPES, STARTER_ACTIONS } from "@/lib/contracts";
import { useReducedMotion } from "@/lib/utils/use-media-query";
import { useBuilderStore } from "@/stores/builder";
import { isNodeType, PALETTE_MIME, SIDEBAR_EXPANDED_WIDTH } from "./studio-config";
import { StudioEdge } from "./studio-edge";
import { StudioNode } from "./studio-node";
import { useStudioController } from "./use-studio-controller";

const nodeTypes: NodeTypes = Object.fromEntries(NODE_TYPES.map((type) => [type, StudioNode]));
const edgeTypes: EdgeTypes = { [WIRE_EDGE_TYPE]: StudioEdge };

const NODE_HALF_WIDTH = 104;
const NODE_HALF_HEIGHT = 40;
const FIT_OPTIONS: FitViewOptions = {
  padding: { top: "104px", right: "56px", bottom: "72px", left: `${SIDEBAR_EXPANDED_WIDTH + 28}px` },
  maxZoom: 1,
};

function EmptyHint() {
  const controller = useStudioController();
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-4">
      <div className="qas-float qas-ornate pointer-events-auto relative flex max-w-[420px] flex-col items-center gap-3 rounded-[20px] px-8 pb-7 pt-6 text-center [--qas-r:20px]">
        <span aria-hidden="true" className="qas-art qas-art-scroll qas-art-fade" />
        <p className="font-serif text-heading text-ink">Nothing here yet</p>
        <p className="text-body text-ink-2">
          Add a Trigger from the list on the left, or start from a template.
        </p>
        <ul className="flex flex-wrap justify-center gap-2">
          {STARTER_ACTIONS.map((starter) => (
            <li key={starter.id}>
              <Button variant="outline" title={starter.description} onClick={() => void controller.startFromStarter(starter)}>
                {starter.name}
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function StudioCanvas() {
  const nodes = useBuilderStore((state) => state.nodes);
  const edges = useBuilderStore((state) => state.edges);
  const fitRequest = useBuilderStore((state) => state.fitRequest);
  const applyNodeChanges = useBuilderStore((state) => state.applyNodeChanges);
  const applyEdgeChanges = useBuilderStore((state) => state.applyEdgeChanges);
  const connect = useBuilderStore((state) => state.connect);
  const addNode = useBuilderStore((state) => state.addNode);
  const setRefusal = useBuilderStore((state) => state.setRefusal);
  const reduced = useReducedMotion();
  const flow = useReactFlow<FlowNode, FlowEdge>();

  const flowRef = useRef(flow);
  useEffect(() => {
    flowRef.current = flow;
  }, [flow]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void flowRef.current.fitView({ ...FIT_OPTIONS, duration: reduced ? 0 : 240 });
    }, 80);
    return () => window.clearTimeout(handle);
  }, [fitRequest, reduced]);

  const checkConnection: IsValidConnection = useCallback((candidate) => {
    const graph = useBuilderStore.getState().graph;
    return isValidConnection(graph, {
      source: candidate.source,
      target: candidate.target,
      sourceHandle: candidate.sourceHandle,
      targetHandle: candidate.targetHandle,
    }).ok;
  }, []);

  const explainRefusal: OnConnectEnd = useCallback(
    (_event, state) => {
      const from = state.fromNode;
      const to = state.toNode;
      const fromHandle = state.fromHandle;
      const toHandle = state.toHandle;
      if (state.isValid !== false || !from || !to || !fromHandle) {
        return;
      }
      const candidate =
        fromHandle.type === "source"
          ? {
              source: from.id,
              sourceHandle: fromHandle.id ?? null,
              target: to.id,
              targetHandle: toHandle?.id ?? null,
            }
          : {
              source: to.id,
              sourceHandle: toHandle?.id ?? null,
              target: from.id,
              targetHandle: fromHandle.id ?? null,
            };
      const check = isValidConnection(useBuilderStore.getState().graph, candidate);
      if (!check.ok) {
        setRefusal(check.code, check.reason);
      }
    },
    [setRefusal],
  );

  const onDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    if (event.dataTransfer.types.includes(PALETTE_MIME)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    }
  }, []);

  const onDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      const type = event.dataTransfer.getData(PALETTE_MIME);
      if (!isNodeType(type)) {
        return;
      }
      event.preventDefault();
      const point = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
      addNode(type, { position: { x: point.x - NODE_HALF_WIDTH, y: point.y - NODE_HALF_HEIGHT } });
    },
    [addNode, flow],
  );

  return (
    <div
      className="qas-canvas relative isolate h-full w-full"
      data-motion={reduced ? "reduced" : "full"}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <Ledger variant="texture" textureAlpha={0.04} className="-z-10" />
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={applyNodeChanges}
        onEdgesChange={applyEdgeChanges}
        onConnect={connect}
        onConnectEnd={explainRefusal}
        isValidConnection={checkConnection}
        deleteKeyCode={["Backspace", "Delete"]}
        minZoom={0.3}
        maxZoom={1.5}
        snapToGrid
        snapGrid={[12, 12]}
        fitView
        fitViewOptions={FIT_OPTIONS}
        connectionLineStyle={{ stroke: "var(--ink)", strokeWidth: 1.5 }}
        attributionPosition="bottom-right"
        aria-label="Action canvas"
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.3} color="rgb(154 118 42 / 0.42)" />
      </ReactFlow>
      {nodes.length === 0 ? <EmptyHint /> : null}
    </div>
  );
}
