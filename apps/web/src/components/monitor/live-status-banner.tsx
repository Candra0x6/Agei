"use client";

import { config } from "@/lib/config";
import { CHAIN, getProfile } from "@/lib/contracts";
import { useWallet } from "@/lib/hooks";
import type { UseSession } from "@/lib/hooks";
import { useServerNetwork } from "@/lib/ports/live/server-network";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";

export type LiveStatusBannerProps = {
  session: Pick<UseSession, "status">;
  onSignIn: () => void;
};

export function LiveStatusBanner({ session, onSignIn }: LiveStatusBannerProps) {
  const wallet = useWallet();
  const serverChainId = useServerNetwork((state) => state.chainId);
  const serverName = useServerNetwork((state) => state.name);
  if (config.mode !== "live") {
    return null;
  }

  const profile = getProfile();
  if (!profile.isReady) {
    return (
      <Banner tone="error" title={`Agei is not configured for ${CHAIN.name}`}>
        Missing {profile.missing.join(", ")}. Wallet actions are off until the deployment is set.
      </Banner>
    );
  }
  if (serverChainId !== null && serverChainId !== CHAIN.id) {
    return (
      <Banner tone="error" title="The app and the server use different networks">
        The server runs on {serverName} (chain {serverChainId}) and this app on {CHAIN.name} (chain {CHAIN.id}). Set
        NEXT_PUBLIC_QIE_NETWORK and QIE_NETWORK to the same value and restart.
      </Banner>
    );
  }
  if (session.status === "signed_out" && wallet.state.status === "connected") {
    return (
      <Banner
        tone="warning"
        title="No Agei session for this wallet"
        action={
          <Button size="sm" onClick={onSignIn}>
            Sign in
          </Button>
        }
      >
        Your wallet is connected, but the server has no session for it. Sign in to load your agents and approvals.
      </Banner>
    );
  }
  return null;
}
