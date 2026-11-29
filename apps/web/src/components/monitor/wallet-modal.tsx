"use client";

import { useState } from "react";
import { Wallet } from "lucide-react";
import { describeError } from "@/lib/contracts";
import { type UseSession, useWallet } from "@/lib/hooks";
import { WalletPicker } from "@/components/shared/wallet-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StepDot } from "./tx-progress";
import type { TxStepState } from "./use-tx-flow";

export type WalletModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: UseSession;
};

const ACTIVE_INDEX = {
  idle: null,
  connecting: 0,
  switching: 1,
  requesting_nonce: 2,
  signing: 2,
  verifying: 2,
} as const;

function stateOf(done: boolean, active: boolean): TxStepState {
  return done ? "done" : active ? "active" : "todo";
}

function ModalBody({ session, onClose }: { session: UseSession; onClose: () => void }) {
  const wallet = useWallet();
  const [failure, setFailure] = useState<unknown>(null);
  const { signInProgress } = session;
  const active = ACTIVE_INDEX[signInProgress.step];
  const connected = wallet.state.status === "connected";
  const onQie = connected && !wallet.wrongNetwork;
  const missing = wallet.state.status === "no_provider";
  const steps = [
    { id: "connect", label: "Connect", state: stateOf(connected, active === 0) },
    { id: "network", label: "Network", state: stateOf(onQie, active === 1) },
    { id: "sign", label: "Sign", state: stateOf(session.status === "signed_in", active === 2) },
  ];
  const failed = failure ? describeError(failure) : null;

  async function connect() {
    setFailure(null);
    try {
      await session.signIn();
      onClose();
    } catch (error) {
      setFailure(error);
    }
  }

  return (
    <>
      <DialogHeader>
        <span
          aria-hidden="true"
          className="mb-1 inline-flex size-11 items-center justify-center rounded-full border border-hairline-strong"
        >
          <Wallet className="size-5" />
        </span>
        <DialogTitle>Connect wallet</DialogTitle>
        <DialogDescription>One signature. No funds move.</DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-3 px-6 py-3" role="status" aria-live="polite">
        <ol className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {steps.map((step) => (
            <li key={step.id} className="flex items-center gap-2">
              <StepDot state={step.state} />
              <span className="font-mono text-[11px] uppercase leading-4 text-ink-2">{step.label}</span>
            </li>
          ))}
        </ol>
        <WalletPicker disabled={signInProgress.busy} />
        {missing ? <p className="text-control text-bad">No QIE Wallet found in this browser.</p> : null}
        {failed ? (
          <p className="text-control text-bad">
            <span className="font-semibold">{failed.title}.</span> {failed.message}
          </p>
        ) : null}
      </div>
      <DialogFooter>
        <Button variant="outline" disabled={signInProgress.busy} onClick={onClose}>
          Cancel
        </Button>
        <Button
          dot
          disabled={missing || wallet.needsPick}
          loading={signInProgress.busy}
          loadingLabel="Waiting"
          onClick={() => void connect()}
        >
          {failed ? "Try again" : connected ? "Sign in" : "Connect"}
        </Button>
      </DialogFooter>
    </>
  );
}

export function WalletModal({ open, onOpenChange, session }: WalletModalProps) {
  const busy = session.signInProgress.busy;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && busy) {
          return;
        }
        onOpenChange(next);
      }}
    >
      <DialogContent
        size="sm"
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
        {open ? <ModalBody session={session} onClose={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
