"use client";

import { useState } from "react";
import { encodeFunctionData, parseAbi } from "viem";
import { Droplets, ExternalLink } from "lucide-react";
import { toast } from "@/components/feedback/toast";
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import {
  type Address,
  describeError,
  explorerTxUrl,
  formatQie,
  formatQusdc,
  getProfile,
  TOKENS,
} from "@/lib/contracts";
import { usePorts } from "@/lib/hooks/ports-context";
import { useBalances, useInvalidateChain } from "@/lib/queries";

const MINT_ABI = parseAbi(["function mintTest(address to, uint256 amount)"]);
const MINT_AMOUNT = 1_000_000_000n;
export const TESTNET_FAUCET_URL = "https://www.qie.digital/faucet";

export function isTestnet(): boolean {
  return getProfile().name === "testnet";
}

function balanceText(value: bigint | undefined, format: (v: bigint) => string): string {
  return value === undefined ? "..." : format(value);
}

/** Menu entries for a connected wallet on testnet: balances, mint test QUSDC, link to the QIE faucet. Renders nothing elsewhere. */
export function TestnetMenuItems({ address }: { address: Address }) {
  const { wallet, chain } = usePorts();
  const balances = useBalances(address);
  const invalidate = useInvalidateChain();
  const [busy, setBusy] = useState(false);

  if (!isTestnet()) {
    return null;
  }

  async function mint() {
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      const { hash } = await wallet.sendTransaction({
        to: TOKENS.QUSDC.address,
        data: encodeFunctionData({ abi: MINT_ABI, functionName: "mintTest", args: [address, MINT_AMOUNT] }),
        summary: {
          title: "Mint test QUSDC",
          lines: [
            { label: "Token", value: "QUSDC (testnet)" },
            { label: "Amount", value: "1,000 QUSDC" },
            { label: "Network", value: "QIE Testnet" },
          ],
        },
      });
      toast.info("Minting 1,000 test QUSDC", { description: "Waiting for the block.", action: { label: "View", href: explorerTxUrl(hash) } });
      const receipt = await chain.waitForReceipt(hash);
      if (receipt.status === "success") {
        toast.success("1,000 test QUSDC minted", { action: { label: "View", href: explorerTxUrl(hash) } });
      } else {
        toast.error("Mint reverted", { action: { label: "View", href: explorerTxUrl(hash) } });
      }
      await invalidate();
    } catch (error) {
      toast.error("Could not mint test QUSDC", { description: describeError(error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>Testnet</DropdownMenuLabel>
      <p className="px-3 pb-2 font-mono text-[12px] leading-5 tracking-normal text-ink-2">
        {balanceText(balances.data?.QIE, formatQie)} QIE
        <br />
        {balanceText(balances.data?.QUSDC, formatQusdc)} QUSDC
      </p>
      <DropdownMenuItem disabled={busy} onSelect={() => void mint()}>
        <Droplets aria-hidden="true" />
        {busy ? "Minting..." : "Mint 1,000 test QUSDC"}
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <a href={TESTNET_FAUCET_URL} target="_blank" rel="noreferrer">
          <ExternalLink aria-hidden="true" />
          Get test QIE (gas)
        </a>
      </DropdownMenuItem>
    </>
  );
}
