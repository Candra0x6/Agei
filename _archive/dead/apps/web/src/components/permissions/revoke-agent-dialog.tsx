"use client";

import { type PolicyView, shortAddress } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks";
import { WalletFlowDialog } from "./wallet-flow-dialog";

export type RevokeAgentDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  policy: PolicyView;
  blockedReason: string | null;
};

export function RevokeAgentDialog({ open, onOpenChange, policy, blockedReason }: RevokeAgentDialogProps) {
  const { chain } = usePorts();
  return (
    <WalletFlowDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Revoke ${policy.label}?`}
      description={`The agent at ${shortAddress(policy.delegate)} will not be able to spend from your wallet any more.`}
      intro={
        <div className="flex flex-col gap-2 text-body text-ink-2">
          <p>
            Its next call fails with &quot;Agent permission was revoked&quot; and nothing is charged. Other agents are
            not affected, and your spending approval stays as it is.
          </p>
          <p>You confirm once in your wallet and pay a small network fee. This cannot be undone, but you can create a
            new permission any time.</p>
        </div>
      }
      confirmLabel="Continue to revoke"
      destructive
      steps={[
        { id: "revoke", label: "Revoke agent", request: chain.buildRevokePolicy({ delegate: policy.delegate }) },
      ]}
      startDisabledReason={blockedReason}
      finishedNote="This agent can no longer spend. The list shows it as revoked."
    />
  );
}
