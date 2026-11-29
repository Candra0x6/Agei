"use client";

import { useEffect, useMemo, useState } from "react";
import { type Agent, describeError, type DescribedError, shortAddress, CHAIN } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks/ports-context";
import { useRevokeAgent, useSyncAgent } from "@/lib/queries";
import { Banner } from "@/components/feedback/banner";
import { toast } from "@/components/feedback/toast";
import { useTxAction } from "@/components/permissions/use-wallet-action";
import { WalletAction } from "@/components/permissions/wallet-action";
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
import { isRevokeUnfinished } from "./monitor-model";
import { StepDot } from "./tx-progress";
import type { TxStepState } from "./use-tx-flow";

export type RevokeDialogProps = {
  agent: Agent | null;
  onOpenChange: (open: boolean) => void;
};

type Phase = "confirm" | "key" | "chain";

type BodyProps = {
  agent: Agent;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
};

function StepRow({ state, label, note }: { state: TxStepState; label: string; note: string }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5">
        <StepDot state={state} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className={cn("text-body font-semibold", state === "todo" && "text-ink-2")}>{label}</span>
        <span className="text-control text-ink-3">{note}</span>
      </span>
    </li>
  );
}

function RevokeBody({ agent, onClose, onBusyChange }: BodyProps) {
  const { chain } = usePorts();
  const revokeKey = useRevokeAgent();
  const syncAgent = useSyncAgent();
  const { state, start, busy: txBusy } = useTxAction();
  const hasKey = agent.delegateMode === "managed";
  const resumed = isRevokeUnfinished(agent);
  const [phase, setPhase] = useState<Phase>(resumed ? "chain" : "confirm");
  const [keyFailure, setKeyFailure] = useState<DescribedError | null>(null);
  const [stamped, setStamped] = useState(false);
  const request = useMemo(() => chain.buildRevokeAll({ agent: agent.delegateAddress }), [chain, agent.delegateAddress]);

  const busy = phase === "key" || txBusy;

  useEffect(() => {
    onBusyChange(busy);
  }, [busy, onBusyChange]);

  useEffect(() => () => onBusyChange(false), [onBusyChange]);

  async function revoke() {
    setKeyFailure(null);
    if (!hasKey || agent.keyState === "revoked") {
      setPhase("chain");
      return;
    }
    setPhase("key");
    try {
      await revokeKey.mutateAsync(agent.id);
      setPhase("chain");
    } catch (error) {
      setKeyFailure(describeError(error));
      setPhase("confirm");
    }
  }

  async function confirmOnChain() {
    const ok = await start(request);
    if (!ok) {
      return;
    }
    try {
      await syncAgent.mutateAsync(agent.id);
    } catch {
      toast.error("Revoked on QIE, but the card has not refreshed yet", {
        description: "It updates in a moment.",
      });
    }
    setStamped(true);
    toast.success(`${agent.label} revoked`, { description: "The key and the on-chain permission are both off." });
  }

  const keyState: TxStepState = !hasKey
    ? "done"
    : phase === "confirm"
      ? "todo"
      : phase === "key"
        ? "active"
        : "done";
  const chainState: TxStepState =
    state.phase === "confirmed"
      ? "done"
      : state.phase === "failed"
        ? "failed"
        : phase !== "chain"
          ? "todo"
          : txBusy
            ? "active"
            : "todo";
  const keyNote = hasKey
    ? keyState === "done"
      ? "The key no longer works."
      : "Stops the MCP key at once. No wallet needed."
    : "This agent signs with its own key, so there is no MCP key to revoke.";

  return (
    <>
      {stamped ? <span aria-hidden="true" data-stamp className="paper-seal" style={{ right: 56, top: 18 }} /> : null}
      <DialogHeader>
        <DialogTitle>Revoke {agent.label}?</DialogTitle>
        <DialogDescription>
          It stops spending right away. The agent cannot call anything with this key, and the Gate stops honouring its
          limits.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <ol aria-label="Revoke steps" className="m-0 flex list-none flex-col gap-3 p-0">
          <StepRow state={keyState} label="1. Revoke the key" note={keyNote} />
          <StepRow
            state={chainState}
            label="2. End the permission on QIE"
            note={`Your wallet confirms revokeAll for the delegate ${shortAddress(agent.delegateAddress)} on ${CHAIN.name} ${CHAIN.id}. Nothing is moved.`}
          />
        </ol>
        {keyFailure ? (
          <Banner tone="error" title={keyFailure.title}>
            <p>{keyFailure.message}</p>
            {keyFailure.hint ? <p>{keyFailure.hint}</p> : null}
          </Banner>
        ) : null}
        {phase === "chain" && hasKey ? (
          <Banner tone="warning" title="Key revoked.">
            The on-chain permission is still active until you confirm.
          </Banner>
        ) : null}
        {phase === "chain" ? (
          <WalletAction
            summary={request.summary}
            state={state}
            onStart={() => void confirmOnChain()}
            startLabel="Confirm in wallet"
            retryLabel="Retry"
            failureNote="Nothing was sent to QIE. The permission stays active until you retry."
            onCancel={onClose}
            cancelLabel="Later"
            onDone={onClose}
            doneLabel="Done"
            confirmedTitle="Permission ended on QIE"
          />
        ) : null}
      </DialogBody>
      {phase === "chain" ? null : (
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" loading={phase === "key"} loadingLabel="Revoking key" onClick={() => void revoke()}>
            {keyFailure ? "Try again" : "Revoke"}
          </Button>
        </DialogFooter>
      )}
    </>
  );
}

export function RevokeDialog({ agent, onOpenChange }: RevokeDialogProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={agent !== null}
      onOpenChange={(next) => {
        if (!next && busy) {
          return;
        }
        onOpenChange(next);
      }}
    >
      <DialogContent
        size="md"
        hideClose={busy}
        onInteractOutside={(event) => {
          if (busy) {
            event.preventDefault();
          }
        }}
        onEscapeKeyDown={(event) => {
          if (busy) {
            event.preventDefault();
          }
        }}
      >
        {agent ? <RevokeBody key={agent.id} agent={agent} onClose={() => onOpenChange(false)} onBusyChange={setBusy} /> : null}
      </DialogContent>
    </Dialog>
  );
}
