"use client";

import { type ReactNode, useEffect, useState } from "react";
import type { TxRequest } from "@/lib/contracts";
import { useTxAction } from "./use-wallet-action";
import { WalletAction } from "./wallet-action";

export type WalletQueueStep = { id: string; label: string; request: TxRequest };

export type WalletQueueProps = {
  steps: readonly WalletQueueStep[];
  onFinished: () => void;
  onBack?: () => void;
  finishLabel?: string;
  finishedNote?: ReactNode;
  startDisabledReason?: string | null;
  onBusyChange?: (busy: boolean) => void;
};

export function WalletQueue({
  steps,
  onFinished,
  onBack,
  finishLabel = "Done",
  finishedNote,
  startDisabledReason = null,
  onBusyChange,
}: WalletQueueProps) {
  const [index, setIndex] = useState(0);
  const { state, start, reset, busy } = useTxAction();

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  const step = steps[index];
  if (!step) {
    return null;
  }
  const next = steps[index + 1];

  function advance() {
    if (next) {
      reset();
      setIndex((current) => current + 1);
    } else {
      onFinished();
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {steps.length > 1 ? (
        <p className="mono-label">
          Transaction {index + 1} of {steps.length}: {step.label}
        </p>
      ) : null}
      <WalletAction
        summary={step.request.summary}
        state={state}
        onStart={() => void start(step.request)}
        startDisabledReason={startDisabledReason}
        onCancel={index === 0 ? onBack : undefined}
        onDone={advance}
        doneLabel={next ? `Next: ${next.label}` : finishLabel}
        confirmedNote={next ? undefined : finishedNote}
      />
    </div>
  );
}
