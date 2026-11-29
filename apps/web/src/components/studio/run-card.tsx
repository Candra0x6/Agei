"use client";

import { ChevronUp, OctagonAlert, X } from "lucide-react";
import { useId, useState } from "react";
import { StatusPill } from "@/components/feedback/status-pill";
import { Button } from "@/components/ui/button";
import { type DryRunLine, EMPTY_RUN_VISUAL } from "@/lib/builder/trace-model";
import { componentFor } from "@/lib/contracts";
import { cn } from "@/lib/utils/cn";
import { useBuilderStore } from "@/stores/builder";
import { type RunSummary, useStudioStore } from "./studio-store";
import { useStudioController } from "./use-studio-controller";

function RunningPill({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="qas-float qas-ornate qas-ornate-pill pointer-events-auto relative inline-flex h-11 items-center gap-3 rounded-pill pl-4 pr-5 motion-safe:animate-toast-in"
    >
      <span aria-hidden="true" className="relative inline-flex size-2">
        <span className="absolute inset-0 rounded-full bg-ink" />
        <span className="absolute -inset-1 rounded-full border border-ink motion-safe:animate-ping" />
      </span>
      <span className="font-mono text-[12px] leading-none text-ink">{label}</span>
    </div>
  );
}

function decisionNote(line: DryRunLine): string | null {
  const decision = line.decision;
  if (decision === null) {
    return null;
  }
  switch (decision.decision) {
    case "would_execute":
      return "Inside the agent's permissions.";
    case "would_need_approval":
      return decision.reason === "over_limit_per_tx"
        ? "Over the per-call cap, so it would wait for your approval."
        : "Over the daily budget, so it would wait for your approval.";
    case "would_reject":
      return decision.message;
  }
}

function LineRow({ line }: { line: DryRunLine }) {
  const note = decisionNote(line);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p className="min-w-0 font-serif text-[20px] leading-7 tracking-[-0.02em]">{line.text}</p>
      <StatusPill status="simulated" />
      {note !== null ? <p className="basis-full text-control text-ink-2">{note}</p> : null}
    </li>
  );
}

function outcomeLine(lines: readonly DryRunLine[]): string | null {
  if (lines.some((line) => line.kind === "write")) {
    return "Nothing was moved.";
  }
  if (lines.some((line) => line.kind === "payment")) {
    return "Nothing was charged.";
  }
  return null;
}

function DetailsPanel({ id, summary }: { id: string; summary: RunSummary }) {
  const output = JSON.stringify(summary.output, null, 2) ?? "No output";
  return (
    <div id={id} className="flex w-full flex-col gap-3 border-t border-hairline px-5 pb-4 pt-3">
      <ul className="flex flex-col gap-1.5">
        {summary.trace.map((run) => (
          <li key={`${run.nodeId}-${run.startedAt}`} className="flex items-center gap-3 text-control">
            <span className="min-w-0 flex-1 truncate font-serif text-[15px]">{componentFor(run.type).name}</span>
            <StatusPill status={run.simulated === true ? "simulated" : run.status} />
            <span className="w-16 text-right font-mono text-label tabular text-ink-3">
              {Math.round(run.durationMs)} ms
            </span>
          </li>
        ))}
      </ul>
      <pre
        tabIndex={0}
        aria-label="Result"
        className="scroll-region m-0 max-h-44 whitespace-pre-wrap break-words rounded-field border border-hairline-strong bg-surface-sunken p-3 font-mono text-[12px] leading-5"
      >
        {output}
      </pre>
    </div>
  );
}

function ResultCard({ summary }: { summary: RunSummary }) {
  const controller = useStudioController();
  const setRunPanel = useStudioStore((state) => state.setRunPanel);
  const setRunVisual = useBuilderStore((state) => state.setRunVisual);
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const outcome = outcomeLine(summary.lines);

  function dismiss() {
    setRunPanel({ kind: "idle" });
    setRunVisual(EMPTY_RUN_VISUAL);
  }

  return (
    <section
      aria-label="Dry run result"
      className="qas-float qas-ornate pointer-events-auto relative flex max-w-[min(820px,calc(100vw-24px))] flex-col rounded-[22px] [--qas-r:22px] motion-safe:animate-toast-in"
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 pl-5 pr-3">
        <div className="flex min-w-0 flex-col gap-1">
          {summary.lines.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {summary.lines.map((line) => (
                <LineRow key={line.nodeId} line={line} />
              ))}
            </ul>
          ) : (
            <div className="flex items-center gap-3">
              <StatusPill status="simulated" />
              <p className="text-body text-ink-2">Dry run finished. Nothing was changed.</p>
            </div>
          )}
          {outcome !== null ? <p className="font-mono text-[12px] text-ink-2">{outcome}</p> : null}
          {summary.failure !== null ? (
            <p className="flex items-start gap-2 text-control text-ink">
              <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-bad" />
              <span>
                <span className="font-semibold">The dry run stopped after this step.</span> {summary.failure}
              </span>
            </p>
          ) : null}
        </div>
        <p className="font-mono text-[12px] tabular text-ink-2" title="Time spent inside the nodes">
          {summary.latencyMs} ms
        </p>
        <span className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => void controller.run()}>
            Run again
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={expanded}
            aria-controls={detailsId}
            trailing={
              <ChevronUp
                aria-hidden="true"
                className={cn("transition-transform duration-200", !expanded && "rotate-180")}
              />
            }
            onClick={() => setExpanded((value) => !value)}
          >
            Details
          </Button>
          <Button variant="ghost" iconOnly aria-label="Dismiss the result" onClick={dismiss}>
            <X aria-hidden="true" />
          </Button>
        </span>
      </div>
      {expanded ? <DetailsPanel id={detailsId} summary={summary} /> : null}
    </section>
  );
}

export function RunCard() {
  const panel = useStudioStore((state) => state.runPanel);
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-6 z-30 flex justify-center">
      {panel.kind === "running" ? <RunningPill label={panel.label} /> : null}
      {panel.kind === "done" ? <ResultCard summary={panel.summary} /> : null}
    </div>
  );
}
