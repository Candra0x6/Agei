"use client";

import { AnimatePresence } from "motion/react";
import { type ReactNode, useState } from "react";
import { Skeleton } from "@/components/feedback/skeleton";
import { PaperArt } from "@/components/ui/paper-art";
import { useReducedMotion } from "@/lib/utils";
import { cn } from "@/lib/utils/cn";
import { CALL_GRID, CallRow } from "./call-row";
import type { CallRow as CallRowModel } from "./monitor-model";

const VISIBLE_ROWS = 8;

export type CallFeedProps = {
  rows: readonly CallRowModel[] | undefined;
  actions: ReactNode;
  failure?: ReactNode;
};

const COLUMNS = ["Time", "Agent", "Tool", "QUSDC", "Status", "Tx"] as const;

export function CallFeed({ rows, actions, failure }: CallFeedProps) {
  const reduced = useReducedMotion();
  const [baseline, setBaseline] = useState<ReadonlySet<string> | null>(null);
  if (baseline === null && rows !== undefined) {
    setBaseline(new Set(rows.map((row) => row.id)));
  }
  const visible = rows?.slice(0, VISIBLE_ROWS);

  return (
    <section aria-labelledby="monitor-calls" className="relative flex flex-col gap-4">
      <PaperArt name="scroll" width={84} rotate={8} className="absolute -bottom-6 -right-3 z-[5] hidden md:block" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 id="monitor-calls" className="eyebrow">
            Calls
          </h2>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase leading-4 text-ink-3">
            <i aria-hidden="true" className="size-1.5 rounded-full bg-bad motion-safe:animate-skeleton" />
            Live
          </span>
        </div>
        {actions}
      </div>
      <div className="paper-card overflow-hidden">
        <div
          aria-hidden="true"
          className={cn(CALL_GRID, "hidden border-b border-hairline bg-surface px-4 py-2.5 md:grid")}
        >
          {COLUMNS.map((column) => (
            <span key={column} className="mono-label">
              {column}
            </span>
          ))}
        </div>
        {failure ? (
          <div className="p-4">{failure}</div>
        ) : visible === undefined ? (
          <div className="flex flex-col gap-2 p-4" role="status">
            <span className="sr-only">Loading calls</span>
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-9 w-full" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <p className="px-4 py-10 text-center font-mono text-[12px] uppercase leading-4 text-ink-3">No calls yet</p>
        ) : (
          <ul aria-live="polite" aria-label="Recent calls" className="relative m-0 list-none p-0">
            <AnimatePresence mode="popLayout">
              {visible.map((row, index) => (
                <CallRow
                  key={row.id}
                  row={row}
                  index={index}
                  fresh={baseline !== null && !baseline.has(row.id)}
                  reduced={reduced}
                />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </section>
  );
}
