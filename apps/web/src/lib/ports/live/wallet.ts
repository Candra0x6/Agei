import { stringToHex, toHex } from "viem";
import { type Address, CHAIN, getProfile, type Hex, isAddress, PortError, toAddress } from "@/lib/contracts";
import type { SendTransactionRequest, WalletPort, WalletProviderInfo, WalletState } from "../types";

type Eip1193Provider = {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?(event: string, listener: (...args: unknown[]) => void): void;
  removeListener?(event: string, listener: (...args: unknown[]) => void): void;
};

type AnnounceDetail = { info: { rdns: string; name?: unknown; icon?: unknown }; provider: Eip1193Provider };

type Announced = { provider: Eip1193Provider; name: string; icon?: string };

const QIE_INJECTED_ID = "window.qie";
const ETHEREUM_INJECTED_ID = "window.ethereum";
const SELECTED_STORAGE_KEY = "agei.wallet.provider";

const QIE_WALLET_RDNS = "me.qiewallet";
const DISCOVERY_GRACE_MS = 600;
const NO_PROVIDER: WalletState = { status: "no_provider", accounts: [] };
const DISCONNECTED: WalletState = { status: "disconnected", accounts: [] };

function isProvider(value: unknown): value is Eip1193Provider {
  return typeof value === "object" && value !== null && "request" in value && typeof value.request === "function";
}

function isAnnounce(value: unknown): value is AnnounceDetail {
  if (typeof value !== "object" || value === null || !("info" in value) || !("provider" in value)) {
    return false;
  }
  const { info, provider } = value;
  return typeof info === "object" && info !== null && "rdns" in info && typeof info.rdns === "string" && isProvider(provider);
}

function errorCode(error: unknown): number | null {
  if (typeof error === "object" && error !== null && "code" in error && typeof error.code === "number") {
    return error.code;
  }
  return null;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : typeof error === "object" && error !== null && "message" in error ? String(error.message) : "";
}

function toWalletError(error: unknown, action: string): PortError {
  if (error instanceof PortError) {
    return error;
  }
  const code = errorCode(error);
  if (code === 4001) {
    return new PortError("wallet_rejected", `You declined ${action} in the wallet.`);
  }
  if (code === -32002) {
    return new PortError("wallet_rejected", "The wallet already has a request waiting. Open it and answer, then try again.");
  }
  return new PortError("internal_error", errorText(error) || `The wallet could not complete ${action}.`);
}

function parseChainId(value: unknown): number | undefined {
  if (typeof value === "string") {
    const parsed = value.startsWith("0x") ? Number.parseInt(value, 16) : Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
  }
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
}

function sameState(left: WalletState, right: WalletState): boolean {
  return (
    left.status === right.status &&
    left.address === right.address &&
    left.chainId === right.chainId &&
    left.accounts.length === right.accounts.length &&
    left.accounts.every((account, index) => account === right.accounts[index]) &&
    left.providerId === right.providerId &&
    sameProviders(left.providers, right.providers)
  );
}

function sameProviders(left: WalletProviderInfo[] | undefined, right: WalletProviderInfo[] | undefined): boolean {
  const a = left ?? [];
  const b = right ?? [];
  return a.length === b.length && a.every((entry, index) => entry.id === b[index]?.id && entry.name === b[index]?.name);
}

function readSelected(): string | null {
  try {
    return window.localStorage.getItem(SELECTED_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeSelected(id: string | null): void {
  try {
    if (id === null) {
      window.localStorage.removeItem(SELECTED_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SELECTED_STORAGE_KEY, id);
    }
  } catch {
    // storage can be blocked; the choice then lasts for this page only
  }
}

function jsonSafe(value: unknown): string {
  return JSON.stringify(value, (_key, entry: unknown) => (typeof entry === "bigint" ? entry.toString() : entry));
}

export function createLiveWallet(): WalletPort {
  const listeners = new Set<(state: WalletState) => void>();
  const announced = new Map<string, Announced>();
  let selectedId: string | null = null;
  let provider: Eip1193Provider | null = null;
  let current: WalletState = DISCONNECTED;
  let userDisconnected = false;
  let discoveryDone = false;

  function injected(id: string): Eip1193Provider | null {
    if (typeof window === "undefined") {
      return null;
    }
    const value: unknown = Reflect.get(window, id === QIE_INJECTED_ID ? "qie" : "ethereum");
    return isProvider(value) ? value : null;
  }

  function providerList(): WalletProviderInfo[] {
    const list: WalletProviderInfo[] = [...announced.entries()].map(([id, entry]) => ({
      id,
      name: id === QIE_WALLET_RDNS ? "QIE Wallet" : entry.name,
      ...(entry.icon === undefined ? {} : { icon: entry.icon }),
    }));
    if (!announced.has(QIE_WALLET_RDNS) && injected(QIE_INJECTED_ID) !== null) {
      list.push({ id: QIE_INJECTED_ID, name: "QIE Wallet" });
    }
    if (announced.size === 0 && injected(ETHEREUM_INJECTED_ID) !== null) {
      list.push({ id: ETHEREUM_INJECTED_ID, name: "Browser wallet" });
    }
    return list.sort((a, b) => Number(b.name === "QIE Wallet") - Number(a.name === "QIE Wallet"));
  }

  function resolve(id: string): Eip1193Provider | null {
    return announced.get(id)?.provider ?? (id === QIE_INJECTED_ID || id === ETHEREUM_INJECTED_ID ? injected(id) : null);
  }

  function effectiveId(): string | null {
    const ids = providerList().map((entry) => entry.id);
    if (selectedId !== null && ids.includes(selectedId)) {
      return selectedId;
    }
    if (announced.has(QIE_WALLET_RDNS)) {
      return QIE_WALLET_RDNS;
    }
    return ids.includes(QIE_INJECTED_ID) ? QIE_INJECTED_ID : null;
  }

  function publish(raw: WalletState): void {
    const next: WalletState = { ...raw, providers: providerList(), ...(effectiveId() === null ? {} : { providerId: effectiveId() ?? undefined }) };
    if (sameState(current, next)) {
      return;
    }
    current = next;
    for (const listener of listeners) {
      listener(current);
    }
  }

  function pickProvider(): Eip1193Provider | null {
    const id = effectiveId();
    return id === null ? null : resolve(id);
  }

  function applyAccounts(accounts: unknown, chainId: number | undefined): void {
    const list = Array.isArray(accounts)
      ? accounts.filter((entry): entry is string => typeof entry === "string" && isAddress(entry)).map(toAddress)
      : [];
    const [first] = list;
    if (first === undefined) {
      publish(DISCONNECTED);
      return;
    }
    publish({ status: "connected", address: first, chainId, accounts: list });
  }

  function onAccountsChanged(accounts: unknown): void {
    applyAccounts(accounts, current.chainId);
  }

  function onChainChanged(chainId: unknown): void {
    if (current.status === "connected") {
      publish({ ...current, chainId: parseChainId(chainId) });
    }
  }

  async function bind(found: Eip1193Provider): Promise<void> {
    if (provider === found) {
      return;
    }
    provider?.removeListener?.("accountsChanged", onAccountsChanged);
    provider?.removeListener?.("chainChanged", onChainChanged);
    provider = found;
    found.on?.("accountsChanged", onAccountsChanged);
    found.on?.("chainChanged", onChainChanged);
    if (userDisconnected) {
      return;
    }
    try {
      const accounts = await found.request({ method: "eth_accounts" });
      const chainId = parseChainId(await found.request({ method: "eth_chainId" }));
      applyAccounts(accounts, chainId);
    } catch {
      publish(DISCONNECTED);
    }
  }

  function discover(): void {
    if (typeof window === "undefined") {
      return;
    }
    window.addEventListener("eip6963:announceProvider", (event) => {
      if (event instanceof CustomEvent && isAnnounce(event.detail)) {
        const { info } = event.detail;
        announced.set(info.rdns, {
          provider: event.detail.provider,
          name: typeof info.name === "string" && info.name !== "" ? info.name : info.rdns,
          ...(typeof info.icon === "string" ? { icon: info.icon } : {}),
        });
        const best = pickProvider();
        if (best) {
          void bind(best);
        }
        publish(current);
      }
    });
    selectedId = readSelected();
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    const immediate = pickProvider();
    if (immediate) {
      void bind(immediate);
    }
    setTimeout(() => {
      discoveryDone = true;
      const late = pickProvider();
      if (late) {
        void bind(late);
      } else {
        publish(providerList().length > 0 ? DISCONNECTED : NO_PROVIDER);
      }
    }, DISCOVERY_GRACE_MS);
  }

  discover();

  function requireProvider(): Eip1193Provider {
    const found = provider ?? (typeof window === "undefined" ? null : pickProvider());
    if (found === null) {
      if (providerList().length > 0) {
        throw new PortError("wallet_missing", "Choose a wallet first.");
      }
      if (discoveryDone) {
        publish(NO_PROVIDER);
      }
      throw new PortError("wallet_missing", "No QIE Wallet was found in this browser.");
    }
    return found;
  }

  function requireConnected(): { found: Eip1193Provider; address: Address } {
    const found = requireProvider();
    if (current.status !== "connected" || current.address === undefined) {
      throw new PortError("wallet_missing", "Connect your wallet first.");
    }
    return { found, address: current.address };
  }

  function requireProfileChain(): { found: Eip1193Provider; address: Address } {
    const session = requireConnected();
    if (current.chainId !== CHAIN.id) {
      throw new PortError("wrong_network", `The wallet is on another network. Switch to ${CHAIN.name} (${CHAIN.id}) first.`);
    }
    return session;
  }

  return {
    getState: () => current,
    selectProvider(id) {
      const found = resolve(id);
      if (found === null) {
        return;
      }
      selectedId = id;
      writeSelected(id);
      userDisconnected = false;
      if (provider !== null && provider !== found) {
        provider.removeListener?.("accountsChanged", onAccountsChanged);
        provider.removeListener?.("chainChanged", onChainChanged);
        provider = null;
      }
      publish(DISCONNECTED);
      void bind(found);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async connect() {
      const found = requireProvider();
      userDisconnected = false;
      publish({ status: "connecting", accounts: [] });
      try {
        await bind(found);
        const accounts = await found.request({ method: "eth_requestAccounts" });
        const chainId = parseChainId(await found.request({ method: "eth_chainId" }));
        applyAccounts(accounts, chainId);
        if (current.status !== "connected" || current.address === undefined) {
          throw new PortError("wallet_missing", "The wallet did not share an account.");
        }
        return { address: current.address };
      } catch (error) {
        publish(DISCONNECTED);
        throw toWalletError(error, "the connection");
      }
    },
    async switchChain() {
      const { found } = requireConnected();
      const profile = getProfile();
      const chainId = toHex(profile.chainId);
      try {
        await found.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
      } catch (error) {
        const code = errorCode(error);
        const unknownChain = code === 4902 || /unrecognized chain|not been added|unknown chain/i.test(errorText(error));
        if (!unknownChain) {
          throw toWalletError(error, "the network switch");
        }
        try {
          await found.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId,
                chainName: CHAIN.name,
                nativeCurrency: { name: profile.nativeSymbol, symbol: profile.nativeSymbol, decimals: 18 },
                rpcUrls: profile.rpcUrls,
                blockExplorerUrls: [profile.explorerUrl],
              },
            ],
          });
        } catch (addError) {
          throw toWalletError(addError, "adding the network");
        }
      }
      const confirmed = parseChainId(await found.request({ method: "eth_chainId" }).catch(() => undefined));
      if (current.status === "connected" && confirmed !== undefined) {
        publish({ ...current, chainId: confirmed });
      }
    },
    async signMessage(message): Promise<Hex> {
      const { found, address } = requireConnected();
      try {
        const signature = await found.request({ method: "personal_sign", params: [stringToHex(message), address] });
        if (typeof signature !== "string" || !/^0x[0-9a-fA-F]+$/.test(signature)) {
          throw new PortError("internal_error", "The wallet returned a signature Agei could not read.");
        }
        return signature as Hex;
      } catch (error) {
        throw toWalletError(error, "signing");
      }
    },
    async signTypedData(request): Promise<Hex> {
      const { found, address } = requireProfileChain();
      const typed = jsonSafe({
        domain: request.domain,
        primaryType: request.primaryType,
        message: request.message,
        types: { EIP712Domain: eip712Domain(request.domain), ...request.types },
      });
      try {
        const signature = await found.request({ method: "eth_signTypedData_v4", params: [address, typed] });
        if (typeof signature !== "string" || !/^0x[0-9a-fA-F]+$/.test(signature)) {
          throw new PortError("internal_error", "The wallet returned a signature Agei could not read.");
        }
        return signature as Hex;
      } catch (error) {
        throw toWalletError(error, "signing");
      }
    },
    async sendTransaction(request: SendTransactionRequest) {
      const { found, address } = requireProfileChain();
      try {
        const hash = await found.request({
          method: "eth_sendTransaction",
          params: [
            {
              from: address,
              to: request.to,
              data: request.data,
              value: request.value === undefined ? undefined : toHex(request.value),
            },
          ],
        });
        if (typeof hash !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(hash)) {
          throw new PortError("internal_error", "The wallet returned a transaction hash Agei could not read.");
        }
        return { hash: hash as Hex };
      } catch (error) {
        throw toWalletError(error, "the transaction");
      }
    },
    disconnect() {
      userDisconnected = true;
      publish(DISCONNECTED);
    },
  };
}

function eip712Domain(domain: object): { name: string; type: string }[] {
  const fields: { key: string; type: string }[] = [
    { key: "name", type: "string" },
    { key: "version", type: "string" },
    { key: "chainId", type: "uint256" },
    { key: "verifyingContract", type: "address" },
    { key: "salt", type: "bytes32" },
  ];
  return fields.filter(({ key }) => key in domain).map(({ key, type }) => ({ name: key, type }));
}
