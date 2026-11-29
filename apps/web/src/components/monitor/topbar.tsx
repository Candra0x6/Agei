"use client";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Copy, LogOut, Wallet } from "lucide-react";
import { shortAddress } from "@/lib/contracts";
import { type UseSession, useWallet } from "@/lib/hooks";
import { usePendingApprovalCount } from "@/lib/queries";
import { cn } from "@/lib/utils/cn";
import { WordmarkMark } from "@/components/brand/wordmark";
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

export type TopBarProps = {
  session: UseSession;
  onConnect: () => void;
};

function WalletPill({ session, onConnect }: TopBarProps) {
  const wallet = useWallet();
  const { address } = session;

  if (!address) {
    return (
      <Button dot onClick={onConnect}>
        Connect
      </Button>
    );
  }

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(address ?? "");
      toast.success("Address copied");
    } catch {
      toast.error("Could not copy the address");
    }
  }

  async function disconnect() {
    await session.signOut();
    wallet.disconnect();
  }

  async function switchNetwork() {
    try {
      await wallet.switchChain();
    } catch {
      toast.error("Network switch declined");
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      {wallet.wrongNetwork ? (
        <Button variant="outline" size="sm" onClick={() => void switchNetwork()}>
          Switch network
        </Button>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Wallet menu for ${address}`}
          className="inline-flex h-9 items-center gap-2 rounded-pill bg-pill px-4 font-mono text-[12px] leading-none tracking-normal text-pill-ink transition-colors duration-200 hover:bg-pill-hover data-[state=open]:bg-pill-hover pointer-coarse:h-11"
        >
          <i aria-hidden="true" className="size-1 rounded-full bg-pill-ink" />
          <Wallet aria-hidden="true" className="hidden size-3.5 sm:block" />
          {shortAddress(address)}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-60">
          <DropdownMenuLabel>Connected</DropdownMenuLabel>
          <p className="break-anywhere px-3 pb-2 font-mono text-[12px] tracking-normal text-ink">{address}</p>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void copyAddress()}>
            <Copy aria-hidden="true" />
            Copy address
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void disconnect()}>
            <LogOut aria-hidden="true" />
            Disconnect
          </DropdownMenuItem>
          <TestnetMenuItems address={address} />
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}

function ApprovalsBadge() {
  const count = usePendingApprovalCount();
  const label = count === 0 ? "No approvals waiting" : `${count} ${count === 1 ? "approval" : "approvals"} waiting`;
  return (
    <Button asChild variant="outline" size="sm">
      <Link href="#monitor-approvals" aria-label={label}>
        <span className="hidden sm:inline">Approvals</span>
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex h-5 min-w-5 items-center justify-center gap-1 rounded-pill px-1.5 font-mono text-[11px] leading-none",
            count > 0 ? "bg-ink text-pill-ink" : "border border-dashed border-current",
          )}
        >
          {count > 0 ? <i className="size-1 rounded-full bg-pill-ink" /> : null}
          {count}
        </span>
      </Link>
    </Button>
  );
}

export function MonitorTopBar({ session, onConnect }: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-bg/95 backdrop-blur-sm">
      <div className="mx-auto flex h-[var(--shell-nav-height)] w-full max-w-[1200px] items-center gap-3 px-4 sm:px-6">
        <Link
          href={session.address ? "/studio" : "/"}
          aria-label={session.address ? "Back to Studio" : "Back to the landing page"}
          className="-ml-1 inline-flex size-9 items-center justify-center rounded-pill text-ink-2 transition-colors duration-200 hover:bg-hairline hover:text-ink"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
        </Link>
        <Link href="/" aria-label="Agei home" className="inline-flex min-h-9 items-center rounded-pill">
          <WordmarkMark size="sm" showSuffix={false} />
        </Link>
        <span className="eyebrow hidden sm:inline">Monitor</span>
        <div className="ml-auto flex items-center gap-2">
          {session.address ? <ApprovalsBadge /> : null}
          <Button asChild variant="outline" size="sm">
            <Link href="/studio">
              Studio
              <ArrowUpRight aria-hidden="true" className="hidden sm:block" />
            </Link>
          </Button>
          <WalletPill session={session} onConnect={onConnect} />
        </div>
      </div>
    </header>
  );
}
