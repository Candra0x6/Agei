"use client";

import { motion } from "motion/react";
import type { Ref } from "react";
import { Ban, Check, Clock, X } from "lucide-react";
import { shortAddress } from "@/lib/contracts";
import { TxLink } from "@/components/feedback/explorer-link";
import { cn } from "@/lib/utils/cn";
import { formatAmountShort, formatClock } from "./format";
import type { CallRow as CallRowModel } from "./monitor-model";

const EASE = [0.2, 0.7, 0.2, 1] as const;

export const CALL_GRID =
  "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 md:grid-cols-[76px_minmax(0,1.1fr)_minmax(0,1fr)_84px_minmax(0,176px)_minmax(0,132px)]";

const RESET = "md:col-auto md:row-auto md:col-span-1";

const CHIP = "inline-flex h-6 max-w-full items-center gap-1.5 whitespace-nowrap rounded-pill px-2.5 font-mono text-label leading-none";

function StatusChip({ row }: { row: CallRowModel }) {
  switch (row.state) {
    case "success":
      return (
        <span className={cn(CHIP, "border border-ok/40 bg-ok-wash uppercase tracking-[0.04em] text-ok")}>
          <Check aria-hidden="true" className="size-3 shrink-0" strokeWidth={3} />
          Ok
        </span>
      );
    case "settling":
      return (
        <span className={cn(CHIP, "border border-line uppercase tracking-[0.04em] text-line")}>
          <Clock aria-hidden="true" className="size-3 shrink-0" />
          Settling
        </span>
      );
    case "pending_approval":
      return (
        <span className={cn(CHIP, "border border-ink uppercase tracking-[0.04em] text-ink")}>
          <i aria-hidden="true" className="size-1 shrink-0 rounded-full bg-ink" />
          Pending approval
        </span>
      );
    case "rejected":
      return (
        <span className={cn(CHIP, "border border-dashed border-line tracking-[0.04em] text-line")}>
          <Ban aria-hidden="true" className="size-3 shrink-0" />
          <span className="truncate">Rejected</span>
        </span>
      );
    case "failed":
      return (
        <span className={cn(CHIP, "border border-bad/40 bg-bad-wash text-bad")}>
          <X aria-hidden="true" className="size-3 shrink-0" strokeWidth={3} />
          <span className="truncate">Failed</span>
        </span>
      );
  }
}

export type CallRowProps = {
  row: CallRowModel;
  index: number;
  fresh: boolean;
  reduced: boolean;
  ref?: Ref<HTMLLIElement>;
};

export function CallRow({ row, index, fresh, reduced, ref }: CallRowProps) {
  const dormant = row.state === "rejected" || row.state === "failed";
  return (
    <motion.li
      ref={ref}
      layout="position"
      initial={reduced ? false : { opacity: 0, y: fresh ? -18 : 8, rotate: fresh ? -0.7 : 0 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, ease: EASE, delay: fresh ? 0 : Math.min(index, 8) * 0.05 }}
      style={{ transformOrigin: "0% 0%" }}
      className="relative border-b border-hairline last:border-b-0"
    >
      {fresh ? <span aria-hidden="true" className="paper-sweep" /> : null}
      <div className={cn(CALL_GRID, "relative px-4 py-3")}>
        <time
          dateTime={new Date(row.startedAtMs).toISOString()}
          className={cn("col-start-1 row-start-1 font-mono text-[12px] leading-4 tracking-normal text-ink-2", RESET)}
        >
          {formatClock(row.startedAtMs)}
        </time>
        <div className={cn("col-start-2 row-start-1 flex min-w-0 items-center gap-2", RESET)}>
          <span className={cn("truncate text-[14px] font-semibold leading-5", dormant ? "text-ink-2" : "text-ink")}>
            {row.agent}
          </span>
          {row.incoming ? (
            <span className="inline-flex h-5 shrink-0 items-center rounded-pill border border-hairline-strong px-1.5 font-mono text-[10px] uppercase leading-none text-ink-2">
              x402 in
            </span>
          ) : null}
        </div>
        <span className={cn("col-start-3 row-start-1 justify-self-end md:order-4 md:justify-self-start", RESET)}>
          {row.amount === null ? (
            <span className="font-mono text-[12px] text-ink-3">
              <span aria-hidden="true">—</span>
              <span className="sr-only">No amount</span>
            </span>
          ) : (
            <span
              className={cn(
                "inline-flex h-6 items-center gap-0.5 rounded-pill border border-hairline-strong px-2.5 font-mono text-[12px] leading-none tracking-normal",
                row.incoming
                  ? "bg-ok-wash text-ok"
                  : "bg-[rgb(181_141_60/0.12)] text-[color:var(--ln-gold-ink,var(--ink))]",
              )}
            >
              {row.incoming ? (
                <>
                  <span aria-hidden="true">+</span>
                  <span className="sr-only">Received </span>
                </>
              ) : null}
              {formatAmountShort(row.amount)}
            </span>
          )}
        </span>
        <span
          className={cn(
            "col-span-2 col-start-2 row-start-2 min-w-0 truncate font-mono text-[12px] leading-4 tracking-normal text-ink-2 md:order-3",
            RESET,
          )}
        >
          {row.tool}
          {row.via === null ? null : <span className="text-ink-3"> · via {row.via}</span>}
        </span>
        <span className={cn("col-start-2 row-start-3 min-w-0 md:order-5", RESET)}>
          <StatusChip row={row} />
        </span>
        <span className={cn("col-start-3 row-start-3 justify-self-end md:order-6 md:justify-self-start", RESET)}>
          {row.txHash ? (
            <TxLink hash={row.txHash} label={shortAddress(row.txHash, 8, 4)} />
          ) : (
            <span className="font-mono text-[12px] text-ink-3">
              <span aria-hidden="true">—</span>
              <span className="sr-only">No transaction</span>
            </span>
          )}
        </span>
        {row.reason ? (
          <p className="order-last col-span-2 col-start-2 row-start-4 text-[13px] leading-5 text-ink-2 md:col-span-5 md:col-start-2 md:row-auto">
            {row.reason}
            {row.code === null ? null : <code className="ml-2 font-mono text-[12px] tracking-normal text-ink-3">{row.code}</code>}
          </p>
        ) : null}
      </div>
    </motion.li>
  );
}
