"use client";

import { type PolicyView, shortAddress } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks";
import { WalletFlowDialog } from "./wallet-flow-dialog";

export type RevokeAllDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  policies: readonly PolicyView[];
  blockedReason: string | null;
};

export function RevokeAllDialog({ open, onOpenChange, policies, blockedReason }: RevokeAllDialogProps) {
  const { chain } = usePorts();
  const delegates = Array.from(new Set(policies.map((policy) => policy.delegate)));
  const count = delegates.length;
  return (
    <WalletFlowDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Revoke all agents?"
      description={`${count} active ${count === 1 ? "agent" : "agents"} will lose every permission they have.`}
      intro={
        <div className="flex flex-col gap-2 text-body text-ink-2">
          <ul className="flex flex-col gap-1">
            {policies.map((policy) => (
              <li key={`${policy.delegate}-${policy.token}`} className="flex flex-wrap items-baseline gap-2">
                <span className="font-semibold">{policy.label}</span>
                <span className="font-mono text-label tracking-normal text-ink-3">{shortAddress(policy.delegate)}</span>
              </li>
            ))}
          </ul>
          <p>
            You confirm each agent in your wallet, one after another: {count} {count === 1 ? "confirmation" : "confirmations"}{" "}
            and {count === 1 ? "one network fee" : "a network fee each"}. Calls from these agents fail with
            &quot;Agent permission was revoked&quot; and nothing is charged.
          </p>
        </div>
      }
      confirmLabel="Continue to revoke all"
      destructive
      steps={delegates.map((delegate) => ({
        id: `revoke-all-${delegate}`,
        label: `Revoke ${policies.find((policy) => policy.delegate === delegate)?.label ?? shortAddress(delegate)}`,
        request: chain.buildRevokeAll({ delegate }),
      }))}
      startDisabledReason={blockedReason}
      finishLabel="Done"
      finishedNote="Every agent is revoked. Your spending approval is unchanged: remove it too if you want a full stop."
    />
  );
}
