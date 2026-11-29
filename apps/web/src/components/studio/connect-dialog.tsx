"use client";

import { OctagonAlert } from "lucide-react";
import { WalletPicker } from "@/components/shared/wallet-picker";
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
import { describeError } from "@/lib/contracts";
import { type SignInStep, useSession, useWallet } from "@/lib/hooks";
import { useStudioController } from "./use-studio-controller";
import { useStudioStore } from "./studio-store";

const STEP_LABEL: Record<SignInStep, string> = {
  idle: "Starting",
  connecting: "Approve the connection in your wallet",
  switching: "Switch to QIE in your wallet",
  requesting_nonce: "Preparing the message",
  signing: "Sign the message in your wallet",
  verifying: "Verifying",
};

export function ConnectDialog() {
  const open = useStudioStore((state) => state.connectOpen);
  const closeConnect = useStudioStore((state) => state.closeConnect);
  const session = useSession();
  const wallet = useWallet();
  const controller = useStudioController();
  const { signInProgress } = session;
  const failure = signInProgress.error === null ? null : describeError(signInProgress.error);

  async function connect() {
    try {
      await session.signIn();
    } catch {
      return;
    }
    closeConnect();
    controller.afterConnect();
  }

  function onOpenChange(next: boolean) {
    if (!next) {
      closeConnect();
      signInProgress.reset();
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" className="qas-sheet">
        <DialogHeader>
          <span aria-hidden="true" className="qas-art qas-art-scroll qas-art-fade" />
          <DialogTitle className="text-title tracking-[-0.025em]">Connect your wallet</DialogTitle>
          <DialogDescription>One signature proves the wallet is yours. No funds move.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <WalletPicker disabled={signInProgress.busy} />
          {signInProgress.busy ? (
            <p role="status" className="font-mono text-[12px] leading-5 text-ink-2">
              {STEP_LABEL[signInProgress.step]}
            </p>
          ) : null}
          {failure !== null && !signInProgress.busy ? (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-field border border-bad/50 bg-bad-wash px-3 py-2 text-control text-ink"
            >
              <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-bad" />
              <span>
                <span className="font-semibold">{failure.title}.</span> {failure.hint ?? failure.message}
              </span>
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button dot disabled={wallet.needsPick} loading={signInProgress.busy} loadingLabel="Connecting" onClick={connect}>
            {failure !== null ? "Try again" : "Connect"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
