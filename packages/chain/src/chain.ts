import {
  type Account,
  type Chain,
  createPublicClient,
  createWalletClient,
  defineChain,
  fallback,
  http,
  MethodNotSupportedRpcError,
  type PublicClient,
  type Transport,
  type WalletClient,
} from "viem";
import { getProfile, type ResolvedProfile } from "@agei/shared";

export const RPC_TIMEOUT_MS = 8_000;
export const RPC_RETRY_COUNT = 1;
export const RPC_RETRY_DELAY_MS = 250;
export const TRANSPORT_RETRY_COUNT = 2;

export type QieChain = Chain;
export type QiePublicClient = PublicClient<Transport, Chain>;
export type QieWalletClient = WalletClient<Transport, Chain, Account>;

export function createQieChain(profile: ResolvedProfile = getProfile()): QieChain {
  const [primary] = profile.rpcUrls;
  return defineChain({
    id: profile.chainId,
    name: profile.name === "testnet" ? "QIE Testnet" : "QIE",
    nativeCurrency: { name: "QIE", symbol: profile.nativeSymbol, decimals: 18 },
    rpcUrls: { default: { http: primary ? profile.rpcUrls : [] } },
    blockExplorers: { default: { name: "QIE Explorer", url: profile.explorerUrl } },
    testnet: profile.name === "testnet",
  });
}

export function createQieTransport(profile: ResolvedProfile = getProfile()): Transport {
  const transports = profile.rpcUrls.map((url) =>
    http(url, { timeout: RPC_TIMEOUT_MS, retryCount: RPC_RETRY_COUNT, retryDelay: RPC_RETRY_DELAY_MS }),
  );
  const inner = fallback(transports, { retryCount: TRANSPORT_RETRY_COUNT, rank: false });
  return (params) => {
    const transport = inner(params);
    return {
      ...transport,
      request: (async (args: { method: string; params?: unknown }, options?: unknown) => {
        if (args.method === "eth_fillTransaction") {
          throw new MethodNotSupportedRpcError(new Error("eth_fillTransaction is not available"), { method: args.method });
        }
        return transport.request(args, options as never);
      }) as typeof transport.request,
    };
  };
}

export const qie: QieChain = createQieChain();

export const qieTransport: Transport = createQieTransport();

export function createQiePublicClient(profile: ResolvedProfile = getProfile()): QiePublicClient {
  return createPublicClient({ chain: createQieChain(profile), transport: createQieTransport(profile) });
}

export function createQieWalletClient(account: Account, profile: ResolvedProfile = getProfile()): QieWalletClient {
  return createWalletClient({ account, chain: createQieChain(profile), transport: createQieTransport(profile) });
}
