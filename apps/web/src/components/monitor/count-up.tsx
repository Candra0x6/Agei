"use client";

import { animate } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import { useReducedMotion } from "@/lib/utils";

export type CountUpProps = {
  value: number;
  decimals?: number;
  className?: string;
};

export function CountUp({ value, decimals = 0, className }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const reduced = useReducedMotion();
  const formatter = useMemo(
    () => new Intl.NumberFormat("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }),
    [decimals],
  );

  useEffect(() => {
    const node = ref.current;
    if (node === null) {
      return;
    }
    if (reduced) {
      shown.current = value;
      node.textContent = formatter.format(value);
      return;
    }
    const duration = shown.current === 0 ? 1.1 : 0.6;
    const controls = animate(shown.current, value, {
      duration,
      ease: [0.2, 0.7, 0.2, 1],
      onUpdate: (latest) => {
        shown.current = latest;
        node.textContent = formatter.format(latest);
      },
    });
    return () => controls.stop();
  }, [value, reduced, formatter]);

  return (
    <span className={className}>
      <span ref={ref} aria-hidden="true">
        {formatter.format(0)}
      </span>
      <span className="sr-only">{formatter.format(value)}</span>
    </span>
  );
}
