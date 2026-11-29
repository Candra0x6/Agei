"use client";

import { useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { type Approval, describeError, type DescribedError, type Hex, shortHash } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks/ports-context";
import { useApproveApproval, usePrepareApproval } from "@/lib/queries";
import { Banner } from "@/components/feedback/banner";
import { TxLink } from "@/components/feedback/explorer-link";
import { Skeleton, SkeletonRegion } from "@/components/feedback/skeleton";
import { toast } from "@/components/feedback/toast";
import { WalletActionSummary } from "@/components/permissions/wallet-action";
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
import { cn } from "@/lib/utils/cn";
import { approvalSummaryText } from "./monitor-model";
import { StepDot } from "./tx-progress";
import type { TxStepState } from "./use-tx-flow";

export type ApprovalSignDialogProps = {
  approval: Approval;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type Phase =
  | { step: "review" }
  | { step: "signing" }
  | { step: "sending" }
  | { step: "done"; approval: Approval }
  | { step: "failed"; stage: "sign" | "send"; error: DescribedError };

function stepStates(phase: Phase): { sign: TxStepState; send: TxStepState } {
  switch (phase.step) {
    case "review":
      return { sign: "todo", send: "todo" };
    case "signing":
      return { sign: "active", send: "todo" };
    case "sending":
      return { sign: "done", send: "active" };
    case "done":
      return { sign: "done", send: "done" };
    case "failed":
      return phase.stage === "sign" ? { sign: "failed", send: "todo" } : { sign: "done", send: "failed" };
  }
}

function SignSteps({ phase }: { phase: Phase }) {
  const states = stepStates(phase);
  const rows = [
    { id: "sign", label: "Sign in your wallet", state: states.sign },
    { id: "send", label: "Agei sends it to QIE", state: states.send },
  ] as const;
  return (
    <ol aria-label="Progress" className="flex flex-col gap-2">
      {rows.map((row) => (
        <li key={row.id} className="flex items-center gap-3">
          <StepDot state={row.state} />
          <span className={cn("text-body font-semibold", row.state === "todo" && "text-ink-3")}>{row.label}</span>
        </li>
      ))}
    </ol>
  );
}

function SignBody({ approval, onOpenChange, onBusyChange }: Omit<ApprovalSignDialogProps, "open"> & { onBusyChange: (busy: boolean) => void }) {
  const { wallet } = usePorts();
  const prepare = usePrepareApproval();
  const approve = useApproveApproval();
  const [phase, setPhase] = useState<Phase>({ step: "review" });
  const requested = useRef(false);
  const { mutate: prepareMutate } = prepare;

  useEffect(() => {
    if (requested.current) {
      return;
    }
    requested.current = true;
    prepareMutate(approval.id);
  }, [approval.id, prepareMutate]);

  const busy = phase.step === "signing" || phase.step === "sending";

  useEffect(() => {
    onBusyChange(busy);
  }, [busy, onBusyChange]);

  useEffect(() => () => onBusyChange(false), [onBusyChange]);

  async function sign() {
    const prepared = prepare.data;
    if (prepared === undefined) {
      return;
    }
    setPhase({ step: "signing" });
    let signature: Hex;
    try {
      signature = await wallet.signTypedData(prepared.typedData);
    } catch (error) {
      setPhase({ step: "failed", stage: "sign", error: describeError(error) });
      return;
    }
    setPhase({ step: "sending" });
    try {
      const result = await approve.mutateAsync({ id: approval.id, signature });
      setPhase({ step: "done", approval: result });
      toast.success("Approved and executed", {
        description: `${approvalSummaryText(result)}.${result.txHash === null ? "" : ` Transaction ${shortHash(result.txHash)}.`}`,
      });
    } catch (error) {
      setPhase({ step: "failed", stage: "send", error: describeError(error) });
    }
  }

  function retry() {
    setPhase({ step: "review" });
    prepare.mutate(approval.id);
  }

  const preparing = prepare.isPending || prepare.isIdle;
  const canRetry = phase.step === "failed" && phase.error.code === "wallet_rejected";

  return (
    <>
      <DialogHeader>
        <DialogTitle>Approve this request</DialogTitle>
        <DialogDescription>
          {approval.agentLabel} asked to do the one thing below. You sign this single request. It does not change the
          agent&apos;s limits.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        {preparing ? (
          <SkeletonRegion label="Preparing the approval" className="flex flex-col gap-3">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-24 w-full" />
          </SkeletonRegion>
        ) : prepare.isError ? (
          <Banner tone="error" title={describeError(prepare.error).title}>
            <p>{describeError(prepare.error).message}</p>
            {describeError(prepare.error).hint ? <p>{describeError(prepare.error).hint}</p> : null}
          </Banner>
        ) : prepare.data ? (
          <>
            <WalletActionSummary summary={prepare.data.typedData.summary} eyebrow="You are about to sign" />
            {phase.step === "review" ? (
              <p className="flex items-start gap-2 text-control text-ink-2">
                <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span>
                  Your wallet opens next and asks you to sign exactly these details. Nothing moves until you confirm
                  there.
                </span>
              </p>
            ) : (
              <SignSteps phase={phase} />
            )}
            {phase.step === "done" ? (
              <div role="status" className="flex flex-wrap items-center gap-2 text-control text-ink-2">
                <span className="font-semibold text-ink">Executed.</span>
                {phase.approval.txHash === null ? null : <TxLink hash={phase.approval.txHash} copy />}
              </div>
            ) : null}
            {phase.step === "failed" ? (
              <div role="alert" className="flex flex-col gap-1.5 rounded-card border border-bad/45 bg-bad-wash px-4 py-3">
                <p className="font-serif text-heading font-normal tracking-[-0.02em]">{phase.error.title}</p>
                <p className="text-body text-ink-2">{phase.error.message}</p>
                {phase.error.detail ? <p className="text-control text-ink-2">{phase.error.detail}</p> : null}
                {phase.error.hint ? <p className="text-body text-ink-2">{phase.error.hint}</p> : null}
                <p className="text-body font-semibold">Nothing was executed.</p>
              </div>
            ) : null}
          </>
        ) : null}
      </DialogBody>
      <DialogFooter>
        {phase.step === "done" ? (
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        ) : (
          <>
            <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              {phase.step === "failed" ? "Close" : "Cancel"}
            </Button>
            {prepare.isError ? (
              <Button onClick={() => prepare.mutate(approval.id)}>Try again</Button>
            ) : canRetry ? (
              <Button onClick={retry}>Try again</Button>
            ) : phase.step === "failed" ? null : (
              <Button
                dot
                loading={busy}
                loadingLabel={phase.step === "signing" ? "Confirm in wallet" : "Sending"}
                disabled={prepare.data === undefined}
                onClick={() => void sign()}
              >
                Sign in wallet
              </Button>
            )}
          </>
        )}
      </DialogFooter>
    </>
  );
}

export function ApprovalSignDialog({ approval, open, onOpenChange }: ApprovalSignDialogProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => (busy && !next ? undefined : onOpenChange(next))}>
      <DialogContent
        size="md"
        hideClose={busy}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          if (busy) {
            event.preventDefault();
          }
        }}
      >
        {open ? <SignBody approval={approval} onOpenChange={onOpenChange} onBusyChange={setBusy} /> : null}
      </DialogContent>
    </Dialog>
  );
}
