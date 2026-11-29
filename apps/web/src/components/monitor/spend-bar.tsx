"use client";

import { motion } from "motion/react";
import { useReducedMotion } from "@/lib/utils";
import { cn } from "@/lib/utils/cn";

export type SpendBarState = "active" | "full" | "muted";

export type SpendBarProps = {
  ratio: number;
  state: SpendBarState;
  label: string;
  className?: string;
};

const FILL_CLASS: Record<SpendBarState, string> = {
  active: "paper-progress bg-ink",
  full: "bg-bad",
  muted: "bg-ink-4",
};

function clipFor(ratio: number): string {
  return `inset(0 ${((1 - ratio) * 100).toFixed(2)}% 0 0 round 999px)`;
}

export function SpendBar({ ratio, state, label, className }: SpendBarProps) {
  const reduced = useReducedMotion();
  const clamped = Math.min(1, Math.max(0, ratio));
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      className={cn(
        "h-2 w-full overflow-hidden rounded-pill",
        state === "muted"
          ? "border border-dashed border-hairline-strong"
          : "paper-field bg-[color:var(--paper-track,rgb(0_0_0/0.1))]",
        className,
      )}
    >
      <motion.div
        className={cn("h-full w-full transition-colors duration-300", FILL_CLASS[state])}
        initial={reduced ? false : { clipPath: clipFor(0) }}
        animate={{ clipPath: clipFor(clamped) }}
        transition={{ duration: 0.8, ease: [0.2, 0.7, 0.2, 1] }}
      />
    </div>
  );
}
