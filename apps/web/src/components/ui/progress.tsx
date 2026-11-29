"use client";

import type { ComponentProps } from "react";
import { Progress as ProgressPrimitive } from "radix-ui";
import { cn } from "@/lib/utils/cn";

export type ProgressProps = Omit<ComponentProps<typeof ProgressPrimitive.Root>, "value"> & {
  value: number | null;
  label: string;
};

export function Progress({ value, max = 100, label, className, ...props }: ProgressProps) {
  const indeterminate = value === null;
  const percent = indeterminate ? 40 : Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <ProgressPrimitive.Root
      value={value}
      max={max}
      aria-label={label}
      className={cn(
        "relative h-1.5 w-full overflow-hidden rounded-pill bg-hairline-strong/40",
        className,
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className={cn(
          "paper-progress h-full rounded-pill bg-ink motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-out-soft",
          indeterminate && "motion-safe:animate-skeleton",
        )}
        style={{ width: `${percent}%` }}
      />
    </ProgressPrimitive.Root>
  );
}
