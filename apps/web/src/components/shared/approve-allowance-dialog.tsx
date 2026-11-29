"use client";

import { useState } from "react";
import {
  ALLOWANCE_PRESETS_ATOMIC,
  ALLOWANCE_WARNING_ATOMIC,
  CHAIN,
  describeError,
  type DescribedError,
  formatQusdc,
  formatQusdcCompact,
  type Hex,
  MAX_ALLOWANCE_ATOMIC,
  PortError,
  RECOMMENDED_ALLOWANCE_ATOMIC,
  tryParseQusdc,
} from "@/lib/contracts";
import { usePorts, useWallet } from "@/lib/hooks";
import { useInvalidateChain, useRefreshIntegration } from "@/lib/queries";
import { cn } from "@/lib/utils/cn";
import { Banner } from "@/components/feedback/banner";
import { AddressLink, TxLink } from "@/components/feedback/explorer-link";
import { toast } from "@/components/feedback/toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export type AllowanceResult = { hash: Hex; amountAtomic: bigint };

export type ApproveAllowanceDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode?: "approve" | "remove";
  currentAllowanceAtomic?: bigint;
  balanceAtomic?: bigint;
  onComplete?: (result: AllowanceResult) => void;
};

type Phase =
  | { step: "edit" }
  | { step: "review"; amount: bigint }
  | { step: "wallet"; amount: bigint; stage: "signing" | "mining"; hash?: Hex }
  | { step: "done"; amount: bigint; hash: Hex }
  | { step: "failed"; amount: bigint; error: DescribedError };

type AmountCheck = { ok: true; value: bigint } | { ok: false; error: string };

export function checkAllowanceAmount(text: string): AmountCheck {
  const trimmed = text.trim();
  if (trimmed === "") {
    return { ok: false, error: "Enter an amount." };
  }
  const parsed = tryParseQusdc(trimmed);
  if (parsed === null) {
    return { ok: false, error: "Use a number with up to 6 decimals, for example 0.50." };
  }
  if (parsed === 0n) {
    return { ok: false, error: "Use an amount above 0. To take the approval back, use Remove allowance." };
  }
  if (parsed > MAX_ALLOWANCE_ATOMIC) {
    return { ok: false, error: `The largest cap is ${formatQusdcCompact(MAX_ALLOWANCE_ATOMIC)} QUSDC. There is no unlimited option.` };
  }
  return { ok: true, value: parsed };
}

function SummaryList({ amount, mode }: { amount: bigint; mode: "approve" | "remove" }) {
  const { chain } = usePorts();
  const gate = chain.deployment;
  return (
    <dl className="flex flex-col gap-3 rounded-card border border-hairline bg-surface px-4 py-3">
      <div className="flex flex-col gap-0.5">
        <dt className="mono-label">Token</dt>
        <dd className="text-body text-ink">QUSDC</dd>
      </div>
      <div className="flex flex-col gap-0.5">
        <dt className="mono-label">{mode === "remove" ? "New allowance" : "Amount the Gate may move"}</dt>
        <dd className="text-body text-ink">{formatQusdc(amount)} QUSDC</dd>
      </div>
      <div className="flex flex-col gap-0.5">
        <dt className="mono-label">Spender</dt>
        <dd className="flex flex-wrap items-center gap-2 text-body text-ink">
          <span>Agei Gate{gate.mock ? (gate.isDeployed ? " (simulated on this device)" : " (mock, not deployed yet)") : ""}</span>
          <AddressLink address={gate.address} />
        </dd>
      </div>
      <div className="flex flex-col gap-0.5">
        <dt className="mono-label">Network</dt>
        <dd className="text-body text-ink">
          QIE {CHAIN.id} ({CHAIN.caip2})
        </dd>
      </div>
    </dl>
  );
}

function AllowanceBody({
  mode,
  currentAllowanceAtomic,
  balanceAtomic,
  onClose,
  onComplete,
  onBusyChange,
}: Required<Pick<ApproveAllowanceDialogProps, "mode">> &
  Pick<ApproveAllowanceDialogProps, "currentAllowanceAtomic" | "balanceAtomic" | "onComplete"> & {
    onClose: () => void;
    onBusyChange: (busy: boolean) => void;
  }) {
  const { chain, wallet } = usePorts();
  const { state: walletState } = useWallet();
  const refresh = useRefreshIntegration();
  const invalidateChain = useInvalidateChain();
  const [text, setText] = useState(() => formatQusdc(RECOMMENDED_ALLOWANCE_ATOMIC));
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>(mode === "remove" ? { step: "review", amount: 0n } : { step: "edit" });

  const check = checkAllowanceAmount(text);
  const exceedsBalance = check.ok && balanceAtomic !== undefined && check.value > balanceAtomic;
  const aboveWarning = check.ok && check.value > ALLOWANCE_WARNING_ATOMIC;

  async function send(amount: bigint) {
    const owner = walletState.address;
    if (owner === undefined) {
      setPhase({ step: "failed", amount, error: describeError(new PortError("wallet_missing", "Connect your wallet first.")) });
      return;
    }
    setPhase({ step: "wallet", amount, stage: "signing" });
    onBusyChange(true);
    try {
      const request = chain.buildApprove({ amount });
      const simulated = await chain.simulate(request, owner);
      if (!simulated.ok) {
        throw new PortError(simulated.code === "unknown" ? "tx_reverted" : simulated.code, simulated.message);
      }
      const { hash } = await wallet.sendTransaction({ to: request.to, data: request.data, summary: request.summary });
      setPhase({ step: "wallet", amount, stage: "mining", hash });
      const receipt = await chain.waitForReceipt(hash);
      if (receipt.status !== "success") {
        throw new PortError("tx_reverted", "The chain reverted the approval, so your allowance did not change.");
      }
      await refresh.mutateAsync("qusdc");
      await invalidateChain();
      setPhase({ step: "done", amount, hash });
      toast.success(amount === 0n ? "Allowance removed" : "Allowance set", {
        description: amount === 0n ? "The Gate can no longer move your QUSDC." : `The Gate may now move up to ${formatQusdcCompact(amount)} QUSDC.`,
      });
      onComplete?.({ hash, amountAtomic: amount });
    } catch (error) {
      setPhase({ step: "failed", amount, error: describeError(error) });
    } finally {
      onBusyChange(false);
    }
  }

  function review() {
    const result = checkAllowanceAmount(text);
    if (!result.ok) {
      setFieldError(result.error);
      return;
    }
    setFieldError(null);
    setPhase({ step: "review", amount: result.value });
  }

  if (phase.step === "edit") {
    return (
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          review();
        }}
      >
        <DialogBody>
          <Field
            label="Allowance in QUSDC"
            hint={`This sets your approval to this amount, it does not add to what you have approved${currentAllowanceAtomic !== undefined ? ` (now ${formatQusdcCompact(currentAllowanceAtomic)} QUSDC)` : ""}. Recommended: ${formatQusdcCompact(RECOMMENDED_ALLOWANCE_ATOMIC)}.`}
            error={fieldError ?? undefined}
            required
          >
            <Input
              mono
              inputMode="decimal"
              autoComplete="off"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setFieldError(null);
              }}
            />
          </Field>
          <div role="group" aria-label="Preset allowances" className="flex flex-wrap gap-2">
            {ALLOWANCE_PRESETS_ATOMIC.map((preset) => {
              const selected = check.ok && check.value === preset;
              return (
                <Button
                  key={preset.toString()}
                  variant="outline"
                  size="sm"
                  aria-pressed={selected}
                  className={cn(selected && "border-ink bg-ink text-pill-ink")}
                  onClick={() => {
                    setText(formatQusdc(preset));
                    setFieldError(null);
                  }}
                >
                  {formatQusdcCompact(preset)}
                  {preset === RECOMMENDED_ALLOWANCE_ATOMIC ? " recommended" : ""}
                </Button>
              );
            })}
          </div>
          <p className="text-control text-ink-3">
            There is no unlimited option. Your QUSDC stays in your wallet, and each agent is still held to its own per-call and per-day limits.
          </p>
          {aboveWarning ? (
            <Banner tone="warning" title="That is a large allowance">
              Most agents need less than {formatQusdcCompact(ALLOWANCE_WARNING_ATOMIC)} QUSDC. A smaller cap limits the worst case if a key leaks.
            </Banner>
          ) : null}
          {exceedsBalance ? (
            <Banner tone="info" title="More than you hold right now">
              You hold {formatQusdcCompact(balanceAtomic ?? 0n)} QUSDC. You can still approve this, but transfers fail with &quot;Not enough QUSDC&quot; until your balance covers them.
            </Banner>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Review</Button>
        </DialogFooter>
      </form>
    );
  }

  if (phase.step === "review") {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <DialogBody>
          <SummaryList amount={phase.amount} mode={mode} />
          <p className="text-control text-ink-2">
            {mode === "remove"
              ? "Agents will not be able to move any QUSDC until you approve an allowance again. Their permissions stay in place."
              : "Your wallet will ask you to confirm this approval next. Nothing moves yet: this only sets the ceiling the Gate can use."}
          </p>
        </DialogBody>
        <DialogFooter>
          {mode === "approve" ? (
            <Button variant="outline" onClick={() => setPhase({ step: "edit" })}>
              Back
            </Button>
          ) : (
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
          )}
          <Button variant={mode === "remove" ? "destructive" : "primary"} onClick={() => void send(phase.amount)}>
            {mode === "remove" ? "Remove in wallet" : "Approve in wallet"}
          </Button>
        </DialogFooter>
      </div>
    );
  }

  if (phase.step === "wallet") {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <DialogBody>
          <SummaryList amount={phase.amount} mode={mode} />
          <p role="status" className="text-control text-ink-2">
            {phase.stage === "signing"
              ? "Waiting for you to confirm in your wallet."
              : "Sent. Waiting for QIE to confirm the transaction."}
          </p>
          {phase.hash ? <TxLink hash={phase.hash} /> : null}
        </DialogBody>
        <DialogFooter>
          <Button loading loadingLabel={phase.stage === "signing" ? "Confirm in wallet" : "Confirming"}>
            Working
          </Button>
        </DialogFooter>
      </div>
    );
  }

  if (phase.step === "done") {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <DialogBody>
          <Banner tone="info" title={phase.amount === 0n ? "Allowance removed" : "Allowance set"}>
            {phase.amount === 0n
              ? "The Gate can no longer move your QUSDC."
              : `The Gate may now move up to ${formatQusdcCompact(phase.amount)} QUSDC, and only for agents you permit.`}
          </Banner>
          <TxLink hash={phase.hash} />
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <Banner tone="error" title={phase.error.title}>
          <p>{phase.error.message}</p>
          {phase.error.hint ? <p>{phase.error.hint}</p> : null}
        </Banner>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
        <Button onClick={() => setPhase({ step: "review", amount: phase.amount })}>Try again</Button>
      </DialogFooter>
    </div>
  );
}

export function ApproveAllowanceDialog({
  open,
  onOpenChange,
  mode = "approve",
  currentAllowanceAtomic,
  balanceAtomic,
  onComplete,
}: ApproveAllowanceDialogProps) {
  const [busy, setBusy] = useState(false);
  const title = mode === "remove" ? "Remove QUSDC allowance" : "Approve QUSDC allowance";
  const description =
    mode === "remove"
      ? "This sends an approval of 0 QUSDC to the Gate. You confirm it in your wallet."
      : "Choose the most the Gate may move from your wallet. You confirm the details in your wallet next.";
  return (
    <Dialog open={open} onOpenChange={(next) => (busy && !next ? undefined : onOpenChange(next))}>
      <DialogContent size="md" hideClose={busy} onInteractOutside={(event) => busy && event.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <AllowanceBody
          mode={mode}
          currentAllowanceAtomic={currentAllowanceAtomic}
          balanceAtomic={balanceAtomic}
          onComplete={onComplete}
          onClose={() => onOpenChange(false)}
          onBusyChange={setBusy}
        />
      </DialogContent>
    </Dialog>
  );
}
