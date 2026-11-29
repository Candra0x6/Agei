"use client";

import { usePorts } from "@/lib/hooks";
import { WalletFlowDialog } from "./wallet-flow-dialog";

export type RemoveAllowanceDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  blockedReason: string | null;
};

export function RemoveAllowanceDialog({ open, onOpenChange, blockedReason }: RemoveAllowanceDialogProps) {
  const { chain } = usePorts();
  return (
    <WalletFlowDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Remove your spending approval"
      description="This sets the QUSDC the Gate may move to zero."
      intro={
        <div className="flex flex-col gap-2 text-body text-ink-2">
          <p>
            After this, no agent can pay anything, even if its own permission is still active. Agent permissions
            stay on file, so approving again brings them back with the same limits.
          </p>
          <p>It costs a small network fee. No QUSDC leaves your wallet.</p>
        </div>
      }
      confirmLabel="Continue to remove"
      destructive
      steps={[{ id: "remove", label: "Remove approval", request: chain.buildApprove({ amount: 0n }) }]}
      startDisabledReason={blockedReason}
      finishedNote="Agents cannot spend until you approve again."
    />
  );
}
