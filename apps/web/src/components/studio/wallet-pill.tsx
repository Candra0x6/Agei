"use client";

import { Copy, LogOut, Wallet } from "lucide-react";
import { ChainPill } from "@/components/shell/chain-pill";
import { toast } from "@/components/feedback/toast";
import { TestnetMenuItems } from "@/components/shared/testnet-tools";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { shortAddress } from "@/lib/contracts";
import { useSession, useWallet } from "@/lib/hooks";
import { useStudioStore } from "./studio-store";

export function WalletPill() {
  const session = useSession();
  const wallet = useWallet();
  const openConnect = useStudioStore((state) => state.openConnect);
  const setActionId = useStudioStore((state) => state.setActionId);

  if (session.status !== "signed_in" || session.address === undefined) {
    return (
      <Button
        variant="outline"
        leading={<Wallet aria-hidden="true" />}
        disabled={session.status === "loading"}
        onClick={() => openConnect(null)}
      >
        Connect
      </Button>
    );
  }

  if (wallet.wrongNetwork) {
    return <ChainPill />;
  }

  const address = session.address;

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(address);
      toast.success("Address copied");
    } catch {
      toast.error("Could not copy the address");
    }
  }

  async function disconnect() {
    setActionId(null);
    try {
      await session.signOut();
    } finally {
      wallet.disconnect();
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Wallet menu for ${address}`}
        className="inline-flex h-9 items-center gap-2 rounded-pill border border-hairline-strong bg-surface-raised px-4 font-mono text-[12px] leading-none tracking-normal text-ink transition-colors duration-200 hover:border-ink-3 data-[state=open]:border-ink pointer-coarse:h-11"
      >
        <i aria-hidden="true" className="size-1.5 rounded-full bg-ok" />
        {shortAddress(address)}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        <DropdownMenuLabel>Connected</DropdownMenuLabel>
        <p className="break-anywhere px-3 pb-2 font-mono text-[12px] tracking-normal text-ink">{address}</p>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={copyAddress}>
          <Copy aria-hidden="true" />
          Copy address
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={disconnect}>
          <LogOut aria-hidden="true" />
          Disconnect
        </DropdownMenuItem>
        <TestnetMenuItems address={address} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
