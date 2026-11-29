"use client";

import { type ReactNode, useEffect, useState } from "react";
import { Check, Circle, LoaderCircle, ShieldCheck, X } from "lucide-react";
import { describeError, type Hex, type PortError, type TxSummary } from "@/lib/contracts";
import { cn } from "@/lib/utils/cn";
import { TxLink } from "@/components/feedback/explorer-link";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { isBusyPhase, type WalletActionFailureStage, type WalletActionState } from "./use-wallet-action";

const SLOW_AFTER_MS = 8000;
const AMOUNT_VALUE = /^(-?\d+\.\d+) ([A-Z]{3,5})$/;

function SummaryValue({ value }: { value: string }) {
  const match = AMOUNT_VALUE.exec(value);
  if (!match) {
    return <span className="mono-value break-anywhere text-right">{value}</span>;
  }
  return (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
      <span className="serif-number text-heading">{match[1]}</span>
      <span className="font-mono text-label uppercase tracking-[0.04em] text-ink-3">{match[2]}</span>
    </span>
  );
}

export type WalletActionSummaryProps = {
  summary: TxSummary;
  eyebrow?: string;
  className?: string;
};

export function WalletActionSummary({ summary, eyebrow = "You are about to", className }: WalletActionSummaryProps) {
  return (
    <section
      aria-label="What you are about to confirm"
      className={cn("rounded-card border border-hairline-strong bg-surface p-4", className)}
    >
      <p className="mono-label">{eyebrow}</p>
      <h3 className="mt-1 font-serif text-heading font-normal tracking-[-0.02em]">{summary.title}</h3>
      <dl className="mt-3 flex flex-col">
        {summary.lines.map((line) => (
          <div
            key={`${line.label}:${line.value}`}
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-hairline py-2"
          >
            <dt className="mono-label">{line.label}</dt>
            <dd className="m-0 min-w-0">
              <SummaryValue value={line.value} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

type StepStatus = "todo" | "running" | "done" | "failed";

type StepRow = { id: string; label: string; status: StepStatus; note?: string };

export type WalletActionMode = "transaction" | "signature";

function stepRows(state: WalletActionState, mode: WalletActionMode): StepRow[] {
  const walletLabel = mode === "signature" ? "Sign in your wallet" : "Confirm in your wallet";
  const rows: StepRow[] = [
    { id: "check", label: "Check that it will work", status: "todo" },
    { id: "wallet", label: walletLabel, status: "todo" },
  ];
  if (mode === "transaction") {
    rows.push({ id: "chain", label: "Wait for the network to confirm", status: "todo" });
  }
  const set = (id: string, status: StepStatus, note?: string) => {
    const row = rows.find((candidate) => candidate.id === id);
    if (row) {
      row.status = status;
      row.note = note;
    }
  };
  switch (state.phase) {
    case "idle":
      break;
    case "simulating":
      set("check", "running", "Testing the call without sending anything.");
      break;
    case "awaiting_wallet":
      set("check", "done");
      set("wallet", "running", "A wallet window is open. Nothing happens until you confirm it.");
      break;
    case "pending":
      set("check", "done");
      set("wallet", "done");
      set("chain", "running", "Sent. Waiting for the next block, about 4 seconds.");
      break;
    case "confirmed":
      for (const row of rows) {
        row.status = "done";
      }
      break;
    case "failed": {
      const failedAt: Record<WalletActionFailureStage, string> = {
        simulation: "check",
        wallet: "wallet",
        chain: "chain",
      };
      const failedId = failedAt[state.stage];
      let reached = true;
      for (const row of rows) {
        if (row.id === failedId) {
          row.status = "failed";
          reached = false;
        } else if (reached) {
          row.status = "done";
        }
      }
      break;
    }
  }
  return rows;
}

const STATUS_WORD: Record<StepStatus, string> = {
  todo: "waiting",
  running: "in progress",
  done: "done",
  failed: "failed",
};

function StepIcon({ status }: { status: StepStatus }) {
  const base = "mt-0.5 size-4 shrink-0";
  switch (status) {
    case "running":
      return <LoaderCircle aria-hidden="true" className={cn(base, "motion-safe:animate-spin-slow")} />;
    case "done":
      return <Check aria-hidden="true" className={cn(base, "text-ok")} strokeWidth={3} />;
    case "failed":
      return <X aria-hidden="true" className={cn(base, "text-bad")} strokeWidth={3} />;
    case "todo":
      return <Circle aria-hidden="true" className={cn(base, "text-ink-3")} />;
  }
}

function useSlowPending(state: WalletActionState): boolean {
  const startedAt = state.phase === "pending" ? state.startedAt : null;
  const [slowStart, setSlowStart] = useState<number | null>(null);
  useEffect(() => {
    if (startedAt === null) {
      return;
    }
    const remaining = Math.max(0, startedAt + SLOW_AFTER_MS - Date.now());
    const timer = setTimeout(() => setSlowStart(startedAt), remaining);
    return () => clearTimeout(timer);
  }, [startedAt]);
  return startedAt !== null && slowStart === startedAt;
}

const MONEY_LINE: Record<WalletActionFailureStage, string> = {
  simulation: "Nothing was sent to your wallet and nothing was charged.",
  wallet: "Nothing was sent to the network. Your balances did not change.",
  chain: "The transaction did not change anything. At most the network fee was spent.",
};

function FailureBlock({
  error,
  stage,
  hash,
  mode,
  failureNote,
}: {
  error: PortError;
  stage: WalletActionFailureStage;
  hash: Hex | null;
  mode: WalletActionMode;
  failureNote?: string;
}) {
  const described = describeError(error);
  const moneyLine =
    failureNote ??
    (mode === "signature" && stage === "wallet"
      ? "Nothing was signed, so nothing was charged."
      : MONEY_LINE[stage]);
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-card border border-bad/45 bg-bad-wash px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-serif text-heading font-normal tracking-[-0.02em]">{described.title}</p>
        {described.code !== "unknown" ? (
          <code className="rounded-pill border border-bad/40 px-2 py-0.5 font-mono text-label tracking-normal text-bad">
            {described.code}
          </code>
        ) : null}
      </div>
      <p className="text-body text-ink-2">{described.message}</p>
      {described.detail ? <p className="text-control text-ink-2">{described.detail}</p> : null}
      {described.hint ? <p className="text-body text-ink-2">{described.hint}</p> : null}
      <p className="text-body font-semibold">{moneyLine}</p>
      {hash ? (
        <p className="flex flex-wrap items-center gap-2 text-control text-ink-2">
          Transaction <TxLink hash={hash} copy />
        </p>
      ) : null}
    </div>
  );
}

export type WalletActionProps = {
  summary: TxSummary;
  state: WalletActionState;
  onStart: () => void;
  startLabel?: string;
  retryLabel?: string;
  failureNote?: string;
  startDisabledReason?: string | null;
  onCancel?: () => void;
  cancelLabel?: string;
  onDone?: () => void;
  doneLabel?: string;
  confirmedTitle?: string;
  confirmedNote?: ReactNode;
  mode?: WalletActionMode;
  className?: string;
};

export function WalletAction({
  summary,
  state,
  onStart,
  startLabel = "Check and continue",
  retryLabel = "Try again",
  failureNote,
  startDisabledReason = null,
  onCancel,
  cancelLabel = "Back",
  onDone,
  doneLabel = "Done",
  confirmedTitle = "Confirmed",
  confirmedNote,
  mode = "transaction",
  className,
}: WalletActionProps) {
  const slow = useSlowPending(state);
  const rows = stepRows(state, mode);
  const busy = isBusyPhase(state);
  const idle = state.phase === "idle";
  const live =
    state.phase === "simulating"
      ? "Checking the call."
      : state.phase === "awaiting_wallet"
        ? "Waiting for you in the wallet."
        : state.phase === "pending"
          ? "Waiting for the network to confirm."
          : state.phase === "confirmed"
            ? "Confirmed."
            : state.phase === "failed"
              ? "Failed."
              : "";
  const busyLabel =
    state.phase === "simulating" ? "Checking" : state.phase === "awaiting_wallet" ? "Waiting for wallet" : "Confirming";

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <WalletActionSummary summary={summary} />

      {idle ? (
        <p className="flex items-start gap-2 text-control text-ink-2">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            We check the call first without sending anything. Your wallet then asks you to confirm. Nothing
            moves before that.
          </span>
        </p>
      ) : (
        <ol aria-label="Progress" className="flex flex-col gap-2">
          {rows.map((row) => (
            <li key={row.id} className="flex items-start gap-3">
              <StepIcon status={row.status} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex flex-wrap items-baseline gap-x-2.5">
                  <span className={cn("text-body font-semibold", row.status === "todo" && "text-ink-3")}>
                    {row.label}
                  </span>
                  <span className="mono-label">{STATUS_WORD[row.status]}</span>
                </span>
                {row.note ? <span className="text-control text-ink-3">{row.note}</span> : null}
              </span>
            </li>
          ))}
        </ol>
      )}

      <p role="status" aria-live="polite" className="sr-only">
        {live}
      </p>

      {state.phase === "pending" ? (
        <div className="flex flex-col gap-2">
          <Progress value={null} label="Waiting for the network to confirm" />
          {slow ? (
            <p className="text-control text-ink-2">
              This is taking longer than usual. The network is slow right now, but your transaction was sent
              and nothing is lost. You can keep this window open.
            </p>
          ) : null}
          <p className="flex flex-wrap items-center gap-2 text-control text-ink-2">
            Transaction <TxLink hash={state.hash} copy />
          </p>
        </div>
      ) : null}

      {state.phase === "confirmed" ? (
        <div role="status" className="flex flex-col gap-2 rounded-card border border-ok/40 bg-ok-wash px-4 py-3">
          <p className="flex items-center gap-2 font-serif text-heading font-normal tracking-[-0.02em]">
            <Check aria-hidden="true" className="size-4 text-ok" strokeWidth={3} />
            {confirmedTitle}
          </p>
          {state.hash ? (
            <p className="flex flex-wrap items-center gap-2 text-control text-ink-2">
              Transaction <TxLink hash={state.hash} copy />
              {state.blockNumber !== null ? (
                <span className="font-mono text-label tracking-normal">block {state.blockNumber.toString()}</span>
              ) : null}
            </p>
          ) : null}
          {confirmedNote ? <div className="text-body text-ink-2">{confirmedNote}</div> : null}
        </div>
      ) : null}

      {state.phase === "failed" ? (
        <FailureBlock error={state.error} stage={state.stage} hash={state.hash} mode={mode} failureNote={failureNote} />
      ) : null}

      {startDisabledReason && (idle || state.phase === "failed") ? (
        <p className="text-control font-semibold text-ink-2">{startDisabledReason}</p>
      ) : null}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {(idle || state.phase === "failed") && onCancel ? (
          <Button variant="outline" onClick={onCancel}>
            {cancelLabel}
          </Button>
        ) : null}
        {idle || state.phase === "failed" ? (
          <Button onClick={onStart} disabled={startDisabledReason !== null}>
            {state.phase === "failed" ? retryLabel : startLabel}
          </Button>
        ) : null}
        {busy ? (
          <Button loading loadingLabel={busyLabel}>
            {busyLabel}
          </Button>
        ) : null}
        {state.phase === "confirmed" && onDone ? <Button onClick={onDone}>{doneLabel}</Button> : null}
      </div>
    </div>
  );
}
