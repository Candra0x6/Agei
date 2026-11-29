"use client";

import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { FlowDialog } from "./flow-dialog";
import { WalletQueue, type WalletQueueStep } from "./wallet-queue";

export type WalletFlowDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  intro?: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  steps: readonly WalletQueueStep[];
  finishLabel?: string;
  finishedNote?: ReactNode;
  startDisabledReason?: string | null;
};

function WalletFlowBody({
  intro,
  confirmLabel,
  destructive,
  steps,
  finishLabel,
  finishedNote,
  startDisabledReason,
  onClose,
  onBusyChange,
}: Pick<
  WalletFlowDialogProps,
  "intro" | "confirmLabel" | "destructive" | "steps" | "finishLabel" | "finishedNote" | "startDisabledReason"
> & { onClose: () => void; onBusyChange: (busy: boolean) => void }) {
  const [stage, setStage] = useState<"confirm" | "wallet">("confirm");
  const [frozenSteps] = useState(steps);

  if (stage === "confirm") {
    return (
      <div className="flex flex-col gap-4">
        {intro}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={destructive ? "destructive" : "primary"} onClick={() => setStage("wallet")}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <WalletQueue
      steps={frozenSteps}
      onFinished={onClose}
      onBack={() => setStage("confirm")}
      finishLabel={finishLabel}
      finishedNote={finishedNote}
      startDisabledReason={startDisabledReason}
      onBusyChange={onBusyChange}
    />
  );
}

export function WalletFlowDialog({
  open,
  onOpenChange,
  title,
  description,
  intro,
  confirmLabel,
  destructive = false,
  steps,
  finishLabel = "Done",
  finishedNote,
  startDisabledReason,
}: WalletFlowDialogProps) {
  const [busy, setBusy] = useState(false);

  function close() {
    setBusy(false);
    onOpenChange(false);
  }

  return (
    <FlowDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      title={title}
      description={description}
      locked={busy}
    >
      <WalletFlowBody
        intro={intro}
        confirmLabel={confirmLabel}
        destructive={destructive}
        steps={steps}
        finishLabel={finishLabel}
        finishedNote={finishedNote}
        startDisabledReason={startDisabledReason}
        onClose={close}
        onBusyChange={setBusy}
      />
    </FlowDialog>
  );
}
