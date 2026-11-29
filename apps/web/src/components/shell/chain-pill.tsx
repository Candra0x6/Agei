"use client";

import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { CHAIN, describeError } from "@/lib/contracts";
import { useWallet } from "@/lib/hooks";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/feedback/toast";

export function ChainPill() {
  const { state, wrongNetwork, switchChain } = useWallet();
  const [switching, setSwitching] = useState(false);

  async function onSwitch() {
    setSwitching(true);
    try {
      await switchChain();
      toast.success(`Switched to ${CHAIN.name} ${CHAIN.id}`);
    } catch (error) {
      const described = describeError(error);
      toast.error(described.title, { description: described.message });
    } finally {
      setSwitching(false);
    }
  }

  if (wrongNetwork) {
    return (
      <span className="inline-flex items-center gap-2">
        <span
          role="status"
          className="inline-flex h-7 items-center gap-1.5 rounded-pill border border-dashed border-ink px-2.5 font-mono text-label uppercase leading-none tracking-[0.04em] text-ink"
        >
          <TriangleAlert aria-hidden="true" className="size-3" />
          Wrong network
        </span>
        <Button
          size="sm"
          variant="outline"
          loading={switching}
          loadingLabel="Switching"
          onClick={onSwitch}
        >
          Switch
        </Button>
      </span>
    );
  }

  return (
    <span
      title={state.chainId ? `Connected to chain ${state.chainId}` : CHAIN.caip2}
      className="inline-flex h-7 items-center gap-1.5 rounded-pill border border-hairline-strong px-2.5 font-mono text-label uppercase leading-none tracking-[0.04em] text-ink-2"
    >
      <i aria-hidden="true" className="size-1 rounded-full bg-ink" />
      {CHAIN.name} {CHAIN.id}
    </span>
  );
}
