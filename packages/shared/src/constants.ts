import { type Caip2, getProfile, MAINNET_ADDRESSES, MAINNET_QIE_ID_PROXY, QIE_MCP_MAINNET_URL } from "./network";
import type { Address } from "./primitives";

export const CHAIN = {
  get id(): number {
    return getProfile().chainId;
  },
  get hexId(): string {
    return `0x${getProfile().chainId.toString(16)}`;
  },
  get name(): string {
    return getProfile().name === "testnet" ? "QIE Testnet" : "QIE";
  },
  get caip2(): Caip2 {
    return getProfile().caip2;
  },
  get nativeSymbol(): string {
    return getProfile().nativeSymbol;
  },
  nativeDecimals: 18,
  get explorerUrl(): string {
    return getProfile().explorerUrl;
  },
  get rpcUrls(): readonly string[] {
    return getProfile().rpcUrls;
  },
  blockTimeMs: 3600,
} as const;

export const NETWORK_ID: Caip2 = getProfile().caip2;
export const WRONG_CHAIN_ID = 1;

export const TOKEN_SYMBOLS = ["QUSDC", "WQIE"] as const;
export type TokenSymbol = (typeof TOKEN_SYMBOLS)[number];
export type BalanceSymbol = "QIE" | TokenSymbol;

export const TOKENS = {
  QUSDC: {
    symbol: "QUSDC",
    get address(): Address {
      return getProfile().tokens.QUSDC;
    },
    decimals: 6,
  },
  WQIE: {
    symbol: "WQIE",
    get address(): Address {
      return getProfile().tokens.WQIE;
    },
    decimals: 18,
  },
} as const;

export const TOKEN_DENYLIST: readonly Address[] = getProfile().tokenDenylist;

export const PAYMENT_TOKEN_ALLOWLIST: readonly Address[] = [getProfile().tokens.QUSDC];

export function isDenylistedToken(address: string): boolean {
  return getProfile().tokenDenylist.includes(address.toLowerCase() as Address);
}

export function isAllowedPaymentToken(address: string): boolean {
  return address.toLowerCase() === TOKENS.QUSDC.address.toLowerCase() && !isDenylistedToken(address);
}

export const MOCK_GATE = {
  address: "0x6a1e0c4b8d2f5a7391c4e6b8d0f2a4c6e8b0d2f4" as Address,
  isDeployed: false,
  label: "AgeiGate (mock, not deployed yet)",
} as const;

export const GATE_NAME = "AgeiGate" as const;

export const QIEDEX = {
  get router(): Address {
    return getProfile().dex.router;
  },
  get factory(): Address {
    return getProfile().dex.factory;
  },
  get pair(): Address {
    return getProfile().deployment?.pair ?? MAINNET_ADDRESSES.pair;
  },
  feeBps: 30,
  reserveWqie: 28_614_539_588_918_300_797_359n,
  reserveQusdc: 4_570_606_301n,
  thinLiquidityImpactBps: 100,
} as const;

export const QIE_ID_PROXY: Address = MAINNET_QIE_ID_PROXY;

export const APPROVAL_TTL_SECONDS = 86_400;
export const APPROVAL_QUEUE_LIMIT = 5;
export const APPROVAL_SIGNATURE_WINDOW_SECONDS = 600;
export const DEFAULT_SLIPPAGE_BPS = 50;
export const MAX_NODE_SLIPPAGE_BPS = 500;
export const MAX_GRANT_SLIPPAGE_BPS = 1000;
export const RECOMMENDED_ALLOWANCE_ATOMIC = 500_000n;
export const ALLOWANCE_WARNING_ATOMIC = 5_000_000n;
export const MAX_ALLOWANCE_ATOMIC = 10_000_000_000n;
export const ALLOWANCE_PRESETS_ATOMIC: readonly bigint[] = [500_000n, 1_000_000n, 2_000_000n, 5_000_000n];

export const MOCK_RELAYER: Address = "0x00000000000000000000000000000000fee00001";

export const QIE_MCP_URL = QIE_MCP_MAINNET_URL;

export const QIE_MCP_TOOLS = [
  "qie_get_balances",
  "qie_resolve_name",
  "qie_reverse_lookup",
  "qie_get_tx_status",
  "qie_list_tokens",
  "qie_get_network_info",
] as const;

export const MOCK_STUDIO_ORIGIN = "https://agei.mock.qie";

export const SECRET_NAME_PATTERN = /^[A-Z0-9_]{1,40}$/;

export const RUN_BUDGET = {
  maxNodes: 8,
  wallClockMs: 25_000,
  perNodeTimeoutMs: 10_000,
} as const;

export const CHALLENGE_TTL_SECONDS = 120;
