"use client";

import { useState, type PointerEvent } from "react";
import { axisTicks, formatDay, formatTick, niceCeiling, roundedTopBarPath } from "./chart-math";
import { useElementWidth } from "./use-element-width";

export type ChartPoint = { date: string; value: number };

export type DailyChartProps = {
  title: string;
  unit: string;
  kind: "bars" | "line";
  points: readonly ChartPoint[];
  formatValue: (value: number) => string;
  integer?: boolean;
  emptyNote: string;
};

const HEIGHT = 190;
const MARGIN = { top: 12, right: 10, bottom: 28, left: 52 };
const MAX_BAR = 28;

export function DailyChart({
  title,
  unit,
  kind,
  points,
  formatValue,
  integer = false,
  emptyNote,
}: DailyChartProps) {
  const [containerRef, width] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const peak = points.reduce((best, point) => (point.value > best.value ? point : best), points[0] ?? { date: "", value: 0 });
  const max = niceCeiling(peak.value);
  const ticks = axisTicks(max, integer);
  const plotWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const band = points.length === 0 ? 0 : plotWidth / points.length;
  const baseline = MARGIN.top + plotHeight;
  const allZero = peak.value <= 0;

  const centerOf = (index: number) => MARGIN.left + band * (index + 0.5);
  const yOf = (value: number) => baseline - (value / max) * plotHeight;

  function onPointer(event: PointerEvent<SVGSVGElement>) {
    if (band <= 0) {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const index = Math.floor((event.clientX - rect.left - MARGIN.left) / band);
    setHover(index >= 0 && index < points.length ? index : null);
  }

  const hovered = hover === null ? null : (points[hover] ?? null);
  const summary = allZero
    ? `${title}. ${emptyNote}`
    : `${title}. Highest value ${formatValue(peak.value)} ${unit} on ${formatDay(peak.date)}. The data table below lists every day.`;

  const first = points[0];
  const last = points[points.length - 1];
  const middleIndex = Math.floor((points.length - 1) / 2);
  const middle = points.length > 2 ? points[middleIndex] : undefined;

  return (
    <figure className="m-0 flex min-w-0 flex-col gap-3 rounded-card border border-hairline bg-surface-raised p-4">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-body font-semibold">{title}</span>
        <span className="mono-label">{unit}</span>
      </figcaption>
      <div ref={containerRef} className="relative w-full" style={{ height: HEIGHT }}>
        {width > 0 ? (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={summary}
            onPointerMove={onPointer}
            onPointerDown={onPointer}
            onPointerLeave={() => setHover(null)}
            className="touch-pan-y select-none"
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={MARGIN.left}
                  x2={width - MARGIN.right}
                  y1={yOf(tick)}
                  y2={yOf(tick)}
                  className={tick === 0 ? "stroke-hairline-strong" : "stroke-hairline"}
                  strokeWidth={1}
                />
                <text
                  x={MARGIN.left - 8}
                  y={yOf(tick) + 4}
                  textAnchor="end"
                  className="fill-ink-3 font-mono text-label"
                >
                  {formatTick(tick, max)}
                </text>
              </g>
            ))}

            {kind === "bars"
              ? points.map((point, index) => {
                  const barWidth = Math.max(1, Math.min(MAX_BAR, band - 2));
                  const height = (point.value / max) * plotHeight;
                  if (height <= 0) {
                    return null;
                  }
                  return (
                    <path
                      key={point.date}
                      d={roundedTopBarPath(
                        centerOf(index) - barWidth / 2,
                        baseline - height,
                        barWidth,
                        height,
                        4,
                      )}
                      className="fill-ink"
                      opacity={hover === null || hover === index ? 1 : 0.4}
                    />
                  );
                })
              : null}

            {kind === "line" && points.length > 0 ? (
              <polyline
                fill="none"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                className="stroke-ink"
                points={points.map((point, index) => `${centerOf(index)},${yOf(point.value)}`).join(" ")}
              />
            ) : null}

            {hovered !== null && hover !== null ? (
              <g>
                <line
                  x1={centerOf(hover)}
                  x2={centerOf(hover)}
                  y1={MARGIN.top}
                  y2={baseline}
                  className="stroke-hairline-strong"
                  strokeWidth={1}
                />
                {kind === "line" ? (
                  <circle
                    cx={centerOf(hover)}
                    cy={yOf(hovered.value)}
                    r={4}
                    strokeWidth={2}
                    className="fill-surface-raised stroke-ink"
                  />
                ) : null}
              </g>
            ) : null}

            {first ? (
              <text x={MARGIN.left} y={HEIGHT - 6} textAnchor="start" className="fill-ink-3 font-mono text-label">
                {formatDay(first.date)}
              </text>
            ) : null}
            {middle ? (
              <text
                x={centerOf(middleIndex)}
                y={HEIGHT - 6}
                textAnchor="middle"
                className="fill-ink-3 font-mono text-label"
              >
                {formatDay(middle.date)}
              </text>
            ) : null}
            {last && last !== first ? (
              <text
                x={width - MARGIN.right}
                y={HEIGHT - 6}
                textAnchor="end"
                className="fill-ink-3 font-mono text-label"
              >
                {formatDay(last.date)}
              </text>
            ) : null}
          </svg>
        ) : null}

        {width > 0 && allZero ? (
          <p className="pointer-events-none absolute inset-x-0 top-1/3 text-center text-control text-ink-3">
            {emptyNote}
          </p>
        ) : null}

        {hovered !== null && hover !== null && width > 0 ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-[8px] bg-ink px-3 py-2 text-pill-ink"
            style={{ left: Math.min(Math.max(centerOf(hover), 72), Math.max(72, width - 72)) }}
          >
            <p className="font-mono text-label tracking-normal">{formatDay(hovered.date)}</p>
            <p className="font-mono text-[12px] tracking-normal">
              {formatValue(hovered.value)} {unit}
            </p>
          </div>
        ) : null}
      </div>
    </figure>
  );
}
