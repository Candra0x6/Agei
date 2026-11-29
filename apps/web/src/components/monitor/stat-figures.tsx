"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { PaperArt } from "@/components/ui/paper-art";
import { useReducedMotion } from "@/lib/utils";
import { cn } from "@/lib/utils/cn";
import { CountUp } from "./count-up";
import { amountDecimals, atomicToNumber, formatClockShort } from "./format";
import type { MonitorStats } from "./monitor-model";
import { Sparkline } from "./sparkline";

const EASE = [0.2, 0.7, 0.2, 1] as const;

function Figure({
  label,
  unit,
  children,
  visual,
}: {
  label: string;
  unit?: string;
  children: ReactNode;
  visual: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4 p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <span className="mono-label">{label}</span>
        <span className="font-mono text-[11px] uppercase leading-4 text-ink-3">24h</span>
      </div>
      <div className="flex items-baseline gap-2">
        {children}
        {unit ? (
          <span className="font-mono text-[12px] uppercase leading-4 text-ink-3">{unit}</span>
        ) : null}
      </div>
      <div className="mt-auto pt-2">{visual}</div>
    </div>
  );
}

const NUMERAL = "serif-number text-[44px] leading-[48px] sm:text-numeral-lg";

function OutcomeBar({ succeeded, failed }: { succeeded: number; failed: number }) {
  const reduced = useReducedMotion();
  const total = succeeded + failed;
  const okShare = total === 0 ? 0 : (succeeded / total) * 100;
  return (
    <div className="flex flex-col gap-2">
      <motion.div
        role="img"
        aria-label={`${succeeded} succeeded, ${failed} failed`}
        initial={reduced ? false : { clipPath: "inset(0 100% 0 0 round 999px)" }}
        animate={{ clipPath: "inset(0 0% 0 0 round 999px)" }}
        transition={{ duration: 0.8, ease: EASE }}
        className="paper-field flex h-2 w-full gap-0.5 overflow-hidden rounded-pill bg-[color:var(--paper-track,rgb(0_0_0/0.1))]"
      >
        <span
          className="paper-progress h-full rounded-pill bg-ink"
          style={{ width: `${okShare}%` }}
        />
        {failed > 0 ? <span className="h-full flex-1 rounded-pill bg-bad" /> : null}
      </motion.div>
      <p className="font-mono text-[11px] uppercase leading-4 text-ink-3">
        {succeeded} ok · {failed} failed
      </p>
    </div>
  );
}

export function StatFigures({ stats }: { stats: MonitorStats }) {
  const labels = stats.bucketStarts.map(formatClockShort);
  const movedNumber = atomicToNumber(stats.moved);
  const rate = stats.successRate === null ? null : Math.round(stats.successRate * 100);

  return (
    <div className="relative">
      <PaperArt
        name="live"
        width={300}
        className="absolute -right-[190px] -top-10 z-0 hidden min-[1440px]:block"
      />
      <section
        aria-label="Last 24 hours"
        className={cn(
          "paper-card paper-lift relative z-[1] grid grid-cols-1",
          "divide-y divide-hairline md:grid-cols-3 md:divide-x md:divide-y-0",
        )}
      >
        <span key={`${stats.calls}:${stats.moved}`} aria-hidden="true" className="paper-sweep" />
        <PaperArt
          name="coin"
          width={46}
          rotate={-10}
          className="absolute -bottom-4 left-1/3 z-[5] hidden md:block"
        />
        <Figure
          label="Calls"
          visual={
            <Sparkline
              values={stats.callsByHour}
              labels={labels}
              formatValue={(value) => `${value} ${value === 1 ? "call" : "calls"}`}
              title="Calls per hour"
            />
          }
        >
          <CountUp value={stats.calls} className={NUMERAL} />
        </Figure>
        <Figure
          label="Moved by agents"
          unit="QUSDC"
          visual={
            <Sparkline
              values={stats.movedByHour}
              labels={labels}
              formatValue={(value) => `${value.toFixed(2)} QUSDC moved`}
              title="QUSDC moved by agents per hour"
            />
          }
        >
          <CountUp
            value={movedNumber}
            decimals={Math.min(3, amountDecimals(stats.moved))}
            className={NUMERAL}
          />
        </Figure>
        <Figure
          label="Success"
          visual={<OutcomeBar succeeded={stats.succeeded} failed={stats.failed} />}
        >
          {rate === null ? (
            <span className={cn(NUMERAL, "text-ink-3")}>–</span>
          ) : (
            <>
              <CountUp value={rate} className={NUMERAL} />
              <span className="serif-number text-[24px] leading-8 text-ink-3">%</span>
            </>
          )}
        </Figure>
      </section>
    </div>
  );
}
