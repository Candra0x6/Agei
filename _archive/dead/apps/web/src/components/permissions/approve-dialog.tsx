"use client";

import { useState } from "react";
import { type TxRequest, formatQusdc } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks";
import {
  ALLOWANCE_PRESETS,
  MAX_QUSDC_CAP,
  parseAmountInput,
  RECOMMENDED_ALLOWANCE,
} from "@/lib/permissions/policy-form";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils/cn";
import { FlowDialog } from "./flow-dialog";
import { WalletQueue } from "./wallet-queue";

export type ApproveDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  allowance: bigint;
  balance: bigint;
  blockedReason: string | null;
};

type BodyProps = Pick<ApproveDialogProps, "allowance" | "balance" | "blockedReason"> & {
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
};

function ApproveBody({ allowance, balance, blockedReason, onClose, onBusyChange }: BodyProps) {
  const { chain } = usePorts();
  const [amountText, setAmountText] = useState(() => formatQusdc(RECOMMENDED_ALLOWANCE));
  const [error, setError] = useState<string | null>(null);
  const [request, setRequest] = useState<TxRequest | null>(null);

  const parsed = parseAmountInput(amountText);
  const exceedsBalance = parsed.ok && parsed.value > balance;

  function review() {
    const result = parseAmountInput(amountText);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setRequest(chain.buildApprove({ amount: result.value }));
  }

  if (request) {
    return (
      <WalletQueue
        steps={[{ id: "approve", label: "Approve QUSDC spending", request }]}
        onBack={() => setRequest(null)}
        onFinished={onClose}
        onBusyChange={onBusyChange}
        startDisabledReason={blockedReason}
        finishedNote="Your agents can now spend up to this amount, and never more than their own limits."
      />
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        review();
      }}
    >
      <Field
        label="Spending cap in QUSDC"
        hint={`This replaces your current approval of ${formatQusdc(allowance)} QUSDC, it does not add to it. The recommended cap is ${formatQusdc(RECOMMENDED_ALLOWANCE)}.`}
        error={error ?? undefined}
        required
      >
        <Input
          mono
          inputMode="decimal"
          autoComplete="off"
          value={amountText}
          onChange={(event) => {
            setAmountText(event.target.value);
            setError(null);
          }}
        />
      </Field>
      <div role="group" aria-label="Preset caps" className="flex flex-wrap gap-2">
        {ALLOWANCE_PRESETS.map((preset) => {
          const selected = parsed.ok && parsed.value === preset;
          return (
            <Button
              key={preset.toString()}
              variant="outline"
              size="sm"
              aria-pressed={selected}
              className={cn(selected && "border-ink bg-ink text-pill-ink")}
              onClick={() => {
                setAmountText(formatQusdc(preset));
                setError(null);
              }}
            >
              {formatQusdc(preset)}
              {preset === RECOMMENDED_ALLOWANCE ? " recommended" : ""}
            </Button>
          );
        })}
      </div>
      <p className="text-control text-ink-3">
        There is no unlimited option. The largest cap you can set is {formatQusdc(MAX_QUSDC_CAP)} QUSDC, and you can
        lower or remove it at any time.
      </p>
      {exceedsBalance ? (
        <Banner tone="warning" title="More than you hold right now">
          You hold {formatQusdc(balance)} QUSDC. You can still approve this cap, but payments fail with &quot;Not
          enough QUSDC&quot; until your balance covers them.
        </Banner>
      ) : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={blockedReason !== null}>
          Review
        </Button>
      </div>
      {blockedReason ? <p className="text-control font-semibold text-ink-2">{blockedReason}</p> : null}
    </form>
  );
}

export function ApproveDialog({ open, onOpenChange, allowance, balance, blockedReason }: ApproveDialogProps) {
  const [busy, setBusy] = useState(false);
  function close() {
    setBusy(false);
    onOpenChange(false);
  }
  return (
    <FlowDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      title="Approve spending"
      description="Choose the most the QIE Agent Gate may move from your wallet. You confirm the details in your wallet next."
      locked={busy}
    >
      <ApproveBody
        allowance={allowance}
        balance={balance}
        blockedReason={blockedReason}
        onClose={close}
        onBusyChange={setBusy}
      />
    </FlowDialog>
  );
}
