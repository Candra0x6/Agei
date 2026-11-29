"use client";

import { Handle, type NodeProps, NodeToolbar, Position, useViewportStore } from "@xyflow/react";
import { TriangleAlert } from "lucide-react";
import { memo } from "react";
import type { FlowNode } from "@/lib/builder/flow-types";
import type { NodeType } from "@/lib/contracts";
import { labelFor } from "@/lib/builder/summary";
import type { NodeVisual } from "@/lib/builder/trace-model";
import { cn } from "@/lib/utils/cn";
import { useBuilderStore } from "@/stores/builder";
import { NodeEditor } from "./node-editor";
import { NODE_ICONS } from "./node-icons";
import { nodeChip, type NodeChip } from "./studio-node-meta";
import { useStudioStore } from "./studio-store";
import { type NodeProblem, useStudioValidation } from "./studio-validation";

const NODE_WIDTH = 208;
const NODE_HEIGHT = 116;
const POPOVER_HALF_WIDTH = 162;
const POPOVER_HEIGHT_DEFAULT = 340;
const POPOVER_HEIGHT: Partial<Record<NodeType, number>> = {
  qusdc_transfer: 400,
  qiedex_quote: 560,
  qiedex_swap: 640,
  api_request: 560,
  x402_call: 460,
};
const TOP_BAR_CLEARANCE = 84;
const EDGE_GAP = 20;
const MIN_ROOM = 260;

const VISUAL_LABEL: Record<NodeVisual, string> = {
  running: "Running",
  succeeded: "Done",
  simulated: "Simulated",
  failed: "Failed",
  skipped: "Skipped",
  waiting_payment: "Waiting for payment",
};

function dotState(visual: NodeVisual | undefined, invalid: boolean): string {
  if (invalid) {
    return "invalid";
  }
  return visual ?? "idle";
}

function StatusDot({ visual, invalid }: { visual: NodeVisual | undefined; invalid: boolean }) {
  const label = invalid ? "Needs attention" : visual === undefined ? "Ready" : VISUAL_LABEL[visual];
  return (
    <span className="qas-dot" data-state={dotState(visual, invalid)} role="img" aria-label={label} title={label} />
  );
}

function ChipView({ chip }: { chip: NodeChip }) {
  return (
    <>
      <span className="qas-chip">
        {chip.numeric === true ? (
          <span className="serif-number text-[17px] leading-none tracking-[-0.02em]">{chip.value}</span>
        ) : (
          <span className="truncate font-mono text-[12px] leading-4 tracking-normal">{chip.value}</span>
        )}
        {chip.unit !== undefined ? (
          <span className="font-mono text-label leading-4 tracking-normal text-ink-3">{chip.unit}</span>
        ) : null}
      </span>
      {chip.secondary !== undefined ? (
        <span className="-mt-1 truncate font-mono text-label leading-4 tracking-normal text-ink-3">
          {chip.secondary}
        </span>
      ) : null}
    </>
  );
}

function ProblemBadge({ problem }: { problem: NodeProblem }) {
  const requestConnections = useStudioStore((state) => state.requestConnections);
  const content = (
    <>
      <TriangleAlert aria-hidden="true" className="size-3 shrink-0" />
      <span className="min-w-0 truncate">{problem.message}</span>
    </>
  );
  if (problem.code === "integration_not_connected") {
    return (
      <button
        type="button"
        className="qas-node-reason qas-node-reason--action nodrag nopan"
        title={`${problem.message} Click to open the Connections panel.`}
        aria-label={`Problem: ${problem.message} Open the Connections panel.`}
        onClick={requestConnections}
      >
        {content}
      </button>
    );
  }
  return (
    <p className="qas-node-reason" title={problem.message}>
      <span className="sr-only">Problem: </span>
      {content}
    </p>
  );
}

function StudioNodeView({ id, type, data, selected, positionAbsoluteX, positionAbsoluteY }: NodeProps<FlowNode>) {
  const config = data.config;
  const visual = useBuilderStore((state) => state.run.nodes[id]);
  const problem = useStudioValidation().problemByNode.get(id);
  const placement = useViewportStore((state) => {
    const [offsetX, offsetY, zoom] = state.transform;
    const centerX = (positionAbsoluteX + NODE_WIDTH / 2) * zoom + offsetX;
    const topY = positionAbsoluteY * zoom + offsetY;
    const bottomY = (positionAbsoluteY + NODE_HEIGHT) * zoom + offsetY;
    const align =
      centerX + POPOVER_HALF_WIDTH > state.width ? "end" : centerX - POPOVER_HALF_WIDTH < 0 ? "start" : "center";
    const need = POPOVER_HEIGHT[type] ?? POPOVER_HEIGHT_DEFAULT;
    const below = state.height - bottomY - EDGE_GAP;
    const above = topY - TOP_BAR_CLEARANCE;
    const side = below >= need || below >= above ? "bottom" : "top";
    const room = Math.max(MIN_ROOM, Math.floor(side === "bottom" ? below : above));
    return `${side}:${align}:${room}`;
  });
  const [placementSide = "bottom", placementAlign = "center", placementRoom = "680"] = placement.split(":");
  const toolbarSide = placementSide === "top" ? Position.Top : Position.Bottom;
  const toolbarAlign = placementAlign === "end" ? "end" : placementAlign === "start" ? "start" : "center";
  const Icon = NODE_ICONS[type];
  const invalid = problem !== undefined;
  const branching = type === "condition";

  return (
    <div
      className={cn("qas-node", branching && "qas-node-branching")}
      data-selected={selected}
      data-run={visual}
      data-invalid={invalid}
      data-node-type={type}
    >
      <span aria-hidden="true" className="qas-node-clip">
        <span className="qas-node-sheen" />
      </span>
      <div className="flex items-center gap-2.5">
        <span className="qas-node-icon">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <p className="min-w-0 flex-1 truncate font-serif text-[17px] font-normal leading-6 tracking-[-0.02em]">
          {labelFor(type, config)}
        </p>
        <StatusDot visual={visual} invalid={invalid} />
      </div>
      <ChipView chip={nodeChip(type, config)} />

      {problem !== undefined ? <ProblemBadge problem={problem} /> : null}

      {type === "trigger" ? (
        <Handle
          id="in"
          type="target"
          position={Position.Left}
          className="qas-handle qas-handle-ghost"
          aria-label="Trigger input. The Trigger cannot receive a wire."
        />
      ) : (
        <Handle id="in" type="target" position={Position.Left} className="qas-handle" aria-label="Input" />
      )}
      {type === "respond" ? (
        <Handle
          id="out"
          type="source"
          position={Position.Right}
          className="qas-handle qas-handle-ghost"
          aria-label="Respond output. Respond ends a branch, so nothing can follow it."
        />
      ) : null}
      {branching ? (
        <>
          <Handle
            id="true"
            type="source"
            position={Position.Right}
            style={{ top: "50%" }}
            className="qas-handle"
            aria-label="True branch output"
          />
          <Handle
            id="false"
            type="source"
            position={Position.Right}
            style={{ top: "80%" }}
            className="qas-handle"
            aria-label="False branch output"
          />
          <span aria-hidden="true" className="qas-branch-tag" style={{ top: "50%" }}>
            true
          </span>
          <span aria-hidden="true" className="qas-branch-tag" style={{ top: "80%" }}>
            false
          </span>
        </>
      ) : null}
      {type !== "respond" && !branching ? (
        <Handle id="out" type="source" position={Position.Right} className="qas-handle" aria-label="Output" />
      ) : null}

      <NodeToolbar position={toolbarSide} offset={invalid && toolbarSide === Position.Bottom ? 46 : 16} align={toolbarAlign}>
        <NodeEditor id={id} type={type} config={config} maxHeight={Number(placementRoom)} />
      </NodeToolbar>
    </div>
  );
}

export const StudioNode = memo(StudioNodeView);
