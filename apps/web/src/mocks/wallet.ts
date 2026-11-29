import type { WalletPort, WalletState } from "@/lib/ports/types";
import { type Address, CHAIN, type Hex, PortError, shortAddress, type TxSummary } from "@/lib/contracts";
import { submitTransaction } from "./chain";
import { delay } from "./delay";
import { askWallet } from "./prompt-bus";
import { intentMessageSchema, mockSignIntent, mockSignMessage } from "./signature";
import { getScenario, getWorld, update, useMockStore } from "./store";

const DISCONNECTED: WalletState = { status: "disconnected", accounts: [] };
const NO_PROVIDER: WalletState = { status: "no_provider", accounts: [] };
const CONNECTING: WalletState = { status: "connecting", accounts: [] };

function sameState(left: WalletState, right: WalletState): boolean {
  return (
    left.status === right.status &&
    left.address === right.address &&
    left.chainId === right.chainId &&
    left.accounts.length === right.accounts.length &&
    left.accounts.every((account, index) => account === right.accounts[index])
  );
}

function rejected(message: string): PortError {
  return new PortError("wallet_rejected", message);
}

export function createMockWallet(): WalletPort {
  const listeners = new Set<(state: WalletState) => void>();
  let connecting = false;
  let current: WalletState = DISCONNECTED;

  function derive(): WalletState {
    if (getScenario().walletProvider === "missing") {
      return NO_PROVIDER;
    }
    const { wallet } = getWorld();
    if (wallet.connected) {
      return {
        status: "connected",
        address: wallet.activeAccount,
        chainId: wallet.chainId,
        accounts: [wallet.activeAccount],
      };
    }
    return connecting ? CONNECTING : DISCONNECTED;
  }

  function refresh(): void {
    const next = derive();
    if (!sameState(current, next)) {
      current = next;
      for (const listener of listeners) {
        listener(current);
      }
    }
  }

  current = derive();
  useMockStore.subscribe(refresh);

  function requireConnected(): { address: Address; chainId: number } {
    const state = derive();
    if (state.status === "no_provider") {
      throw new PortError("wallet_missing", "No QIE Wallet was found in this browser.");
    }
    if (state.status !== "connected" || state.address === undefined || state.chainId === undefined) {
      throw new PortError("wallet_missing", "Connect your wallet first.");
    }
    return { address: state.address, chainId: state.chainId };
  }

  function requireQie(): Address {
    const { address, chainId } = requireConnected();
    if (chainId !== CHAIN.id) {
      throw new PortError("wrong_network", `The wallet is on another network. Switch to ${CHAIN.name} (${CHAIN.id}) first.`);
    }
    return address;
  }

  async function approve(
    kind: Parameters<typeof askWallet>[0]["kind"],
    account: Address,
    summary: TxSummary,
    rawMessage?: string,
  ): Promise<void> {
    const ok = await askWallet({ kind, account, chainId: getWorld().wallet.chainId, summary, rawMessage });
    if (!ok) {
      throw rejected("You declined the request in the wallet.");
    }
  }

  return {
    getState: () => {
      refresh();
      return current;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async connect() {
      if (getScenario().walletProvider === "missing") {
        throw new PortError("wallet_missing", "No QIE Wallet was found in this browser.");
      }
      connecting = true;
      refresh();
      try {
        await delay("normal");
        if (getScenario().walletConnect === "reject") {
          throw rejected("You declined the connection in the wallet.");
        }
        const account = getWorld().wallet.activeAccount;
        await approve("connect", account, {
          title: "Connect to Agei",
          lines: [
            { label: "Account", value: shortAddress(account) },
            { label: "Network", value: `QIE ${CHAIN.id}` },
            { label: "Access", value: "See your address. No funds move." },
          ],
        });
        update((world) => {
          world.wallet.connected = true;
        });
        return { address: account };
      } finally {
        connecting = false;
        refresh();
      }
    },
    async switchChain() {
      requireConnected();
      await delay("normal");
      if (getScenario().walletSwitchChain === "rejected") {
        throw rejected("You declined the network switch in the wallet.");
      }
      await approve("switch_chain", getWorld().wallet.activeAccount, {
        title: "Switch network",
        lines: [{ label: "Switch to", value: `${CHAIN.name} (${CHAIN.id})` }],
      });
      update((world) => {
        world.wallet.chainId = CHAIN.id;
      });
    },
    async signMessage(message): Promise<Hex> {
      const { address } = requireConnected();
      await delay("normal");
      if (getScenario().walletSigning === "reject") {
        throw rejected("You declined to sign in the wallet.");
      }
      await approve(
        "sign_message",
        address,
        { title: "Sign message", lines: [{ label: "Signing as", value: shortAddress(address) }] },
        message,
      );
      return mockSignMessage(message, address);
    },
    async signTypedData(request): Promise<Hex> {
      const address = requireQie();
      await delay("normal");
      if (getScenario().walletSigning === "reject" || getScenario().approval === "signature_rejected") {
        throw rejected("You declined to sign in the wallet.");
      }
      const parsed = intentMessageSchema.safeParse(request.message);
      if (!parsed.success) {
        throw new PortError("validation_failed", "The wallet could not read this signature request.");
      }
      await approve("sign_typed_data", address, request.summary);
      return mockSignIntent(parsed.data, address);
    },
    async sendTransaction(request) {
      const address = requireQie();
      await delay("normal");
      if (getScenario().walletTransactions === "reject") {
        throw rejected("You declined the transaction in the wallet.");
      }
      await approve("send_transaction", address, request.summary);
      const hash = submitTransaction({ from: address, to: request.to, data: request.data, summary: request.summary });
      return { hash };
    },
    disconnect() {
      update((world) => {
        world.wallet.connected = false;
      });
    },
  };
}
