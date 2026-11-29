"use client";

import { CHAIN } from "@/lib/contracts";
import { useWallet } from "@/lib/hooks";
import { Banner } from "@/components/feedback/banner";
import { toast } from "@/components/feedback/toast";
import { Button } from "@/components/ui/button";

export function NetworkBanner() {
  const wallet = useWallet();
  if (!wallet.wrongNetwork) {
    return null;
  }

  async function switchNetwork() {
    try {
      await wallet.switchChain();
    } catch {
      toast.error("Network switch declined");
    }
  }

  return (
    <Banner
      tone="warning"
      title="Your wallet is on the wrong network"
      action={
        <Button size="sm" onClick={() => void switchNetwork()}>
          Switch network
        </Button>
      }
    >
      Switch to {CHAIN.name} (chain {CHAIN.id}). Approving and signing stay off until you do, and nothing was sent.
    </Banner>
  );
}
