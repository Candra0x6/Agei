import { Wallet } from "lucide-react";
import type { SignedOutReason } from "@/lib/hooks";
import { EmptyState } from "@/components/feedback/empty-state";
import { NOTICE_COPY } from "@/components/signin/signin-state";
import { Button } from "@/components/ui/button";

export type ConnectGateProps = {
  onConnect: () => void;
  reason: SignedOutReason | null;
};

export function ConnectGate({ onConnect, reason }: ConnectGateProps) {
  const notice = reason === null ? null : NOTICE_COPY[reason];
  return (
    <EmptyState
      title={notice?.title ?? "Connect to watch your agents"}
      description={notice?.body ?? "Connect your QIE wallet to see approvals, agents and their calls. Nothing is sent until you confirm in the wallet."}
      icon={<Wallet aria-hidden="true" className="size-5" />}
      action={
        <Button dot size="lg" onClick={onConnect}>
          Connect
        </Button>
      }
    />
  );
}
