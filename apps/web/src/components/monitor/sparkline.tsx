"use client";

import { motion } from "motion/react";
import { type PointerEvent, useState } from "react";
import { useReducedMotion } from "@/lib/utils";
import { cn } from "@/lib/utils/cn";

export type SparklineProps = {
  values: readonly number[];
  labels: readonly string[];
  formatValue: (value: number) => string;
  title: string;
  className?: string;
};

const WIDTH = 100;
const HEIGHT = 36;
const PAD_Y = 4;
const EASE = [0.2, 0.7, 0.2, 1] as const;

export function Sparkline({ values, labels, formatValue, title, className }: SparklineProps) {
  const [hover, setHover] = useState<number | null>(null);
  const reduced = useReducedMotion();
  const count = values.length;
  const peak = values.reduce((best, value) => Math.max(best, value), 0);
  const peakIndex = peak > 0 ? values.indexOf(peak) : count - 1;
  const scale = peak > 0 ? peak : 1;
  const step = count > 1 ? WIDTH / (count - 1) : 0;
  const points = values.map((value, index) => ({
    x: index * step,
    y: HEIGHT - PAD_Y - (value / scale) * (HEIGHT - PAD_Y * 2),
  }));
  const line = points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(" ");
  const area = `${line} L${WIDTH},${HEIGHT} L0,${HEIGHT} Z`;
  const activeIndex = hover ?? count - 1;
  const dot = points[activeIndex];

  function onPointer(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || count < 2) {
      return;
    }
    const ratio = (event.clientX - rect.left) / rect.width;
    setHover(Math.min(count - 1, Math.max(0, Math.round(ratio * (count - 1)))));
  }

  const summary =
    peak > 0
      ? `${title}. Highest ${formatValue(peak)} at ${labels[peakIndex] ?? ""}.`
      : `${title}. Nothing recorded in this window.`;

  return (
    <div
      role="img"
      aria-label={summary}
      onPointerMove={onPointer}
      onPointerDown={onPointer}
      onPointerLeave={() => setHover(null)}
      className={cn("relative h-12 w-full touch-pan-y", className)}
    >
      <motion.div
        className="absolute inset-0"
        initial={reduced ? false : { clipPath: "inset(0 100% 0 0)" }}
        animate={{ clipPath: "inset(0 0% 0 0)" }}
        transition={{ duration: 0.9, ease: EASE }}
      >
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className="size-full overflow-visible"
        >
          <path d={area} style={{ fill: "var(--ln-gold, var(--ink))", fillOpacity: 0.2 }} />
          <path
            d={line}
            fill="none"
            strokeWidth={1.75}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            style={{ stroke: "var(--paper-gold-deep, var(--ink))" }}
          />
        </svg>
      </motion.div>
      {dot ? (
        <motion.span
          aria-hidden="true"
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.9, duration: 0.25 }}
          className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[color:var(--ln-terracotta,var(--ink))] ring-2 ring-surface-raised"
          style={{ left: `${(dot.x / WIDTH) * 100}%`, top: `${(dot.y / HEIGHT) * 100}%` }}
        />
      ) : null}
      {hover !== null ? (
        <span className="pointer-events-none absolute -top-5 right-0 font-mono text-[11px] leading-4 text-ink-2">
          {labels[hover] ?? ""} · {formatValue(values[hover] ?? 0)}
        </span>
      ) : null}
    </div>
  );
}
