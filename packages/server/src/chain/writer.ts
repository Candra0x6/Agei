import { createQieWalletClient, GATE_ABI, type QieWalletClient, requireGate, simulateExecute } from "@agei/chain";
import { PortError } from "@agei/shared";
import { relayerAccount, relayerAddress } from "../keys/relayer-key";
import type { ChainWriter } from "../ports/chain";
import { publicClient } from "./client";

type NonceGlobal = typeof globalThis & { __ageiRelayerNonce?: number };

const nonceStore = globalThis as NonceGlobal;

let wallet: QieWalletClient | null = null;

function walletClient(): QieWalletClient {
  wallet ??= createQieWalletClient(relayerAccount());
  return wallet;
}

export function createChainWriter(): ChainWriter {
  return {
    relayerAddress,
    simulateExecute: (intent, signature) => simulateExecute(publicClient(), intent, signature),
    async submitExecute(intent, signature) {
      const account = relayerAccount();
      const pending = await publicClient().getTransactionCount({ address: account.address, blockTag: "pending" });
      const nonce = Math.max(pending, nonceStore.__ageiRelayerNonce ?? 0);
      try {
        const hash = await walletClient().writeContract({
          address: requireGate(),
          abi: GATE_ABI,
          functionName: "execute",
          args: [intent, signature],
          nonce,
        });
        nonceStore.__ageiRelayerNonce = nonce + 1;
        return hash;
      } catch (error) {
        nonceStore.__ageiRelayerNonce = undefined;
        console.error(`[agei] relayer submit failed: ${error instanceof Error ? error.name : "unknown"}`);
        throw new PortError("settlement_failed", "The relayer could not send the transaction.");
      }
    },
  };
}
