"use client";

import { BaseEdge, type EdgeProps, getBezierPath } from "@xyflow/react";
import { useReducedMotion } from "@/lib/utils/use-media-query";
import { useBuilderStore } from "@/stores/builder";

const COIN_RADIUS = 9;
const TRAVEL_SECONDS = 0.85;

function Coin({ path, x, y, reduced }: { path: string; x: number; y: number; reduced: boolean }) {
  return (
    <g aria-hidden="true" transform={reduced ? `translate(${x} ${y})` : undefined}>
      <g>
        <circle className="qas-coin-body" r={COIN_RADIUS} />
        <circle className="qas-coin-ring" r={COIN_RADIUS - 3.5} />
        <circle className="qas-coin-glint" r={1.6} cx={-2.6} cy={-3} />
        {reduced ? null : (
          <animateMotion
            dur={`${TRAVEL_SECONDS}s`}
            repeatCount="indefinite"
            path={path}
            calcMode="spline"
            keyTimes="0;1"
            keySplines="0.4 0 0.2 1"
          />
        )}
      </g>
    </g>
  );
}

export function StudioEdge({
  id,
  sourceX,
  sourceY,
  sourcePosition,
  targetX,
  targetY,
  targetPosition,
  selected,
}: EdgeProps) {
  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });
  const visual = useBuilderStore((state) => state.run.edges[id]);
  const active = useBuilderStore((state) => state.run.active);
  const reduced = useReducedMotion();

  return (
    <g className="qas-wire" data-selected={selected === true} data-visual={visual}>
      <BaseEdge id={id} path={path} interactionWidth={22} />
      {visual === "running" && active ? (
        <Coin path={path} x={labelX} y={labelY} reduced={reduced} />
      ) : null}
    </g>
  );
}
