import { type Address, type Hex, ZERO_ADDRESS, isAddress } from "../primitives";
import { DEPLOYMENTS, type DeploymentRecord, type Deployments } from "./deployments";

export const NETWORK_NAMES = ["testnet", "mainnet"] as const;
export type NetworkName = (typeof NETWORK_NAMES)[number];
export const DEFAULT_NETWORK: NetworkName = "testnet";

export type Caip2 = `eip155:${number}`;

export type NetworkProfile = {
  name: NetworkName;
  chainId: number;
  caip2: Caip2;
  nativeSymbol: string;
  rpcUrls: string[];
  explorerUrl: string;
  tokens: { QUSDC: Address; WQIE: Address };
  tokenDenylist: Address[];
  dex: { router: Address; factory: Address };
  gate: Address | null;
  qieId: { proxy: Address | null; mcpUrl: string | null; note: string };
  confirmationTimeoutMs: number;
};

export type ResolvedProfile = NetworkProfile & {
  isReady: boolean;
  missing: string[];
  deployment: DeploymentRecord | null;
};

export type ProfileEnv = Partial<Record<ProfileEnvKey, string | undefined>>;

export const PROFILE_ENV_KEYS = [
  "QIE_NETWORK",
  "NEXT_PUBLIC_QIE_NETWORK",
  "QIE_RPC_URLS",
  "QIE_CHAIN_ID",
  "QUSDC_ADDRESS",
  "WQIE_ADDRESS",
  "DEX_ROUTER_ADDRESS",
  "DEX_FACTORY_ADDRESS",
  "GATE_ADDRESS",
] as const;
export type ProfileEnvKey = (typeof PROFILE_ENV_KEYS)[number];

export const QIE_MCP_MAINNET_URL = "https://mcp.qie.digital/mcp";

export const MAINNET_QIE_ID_PROXY: Address = "0x8777d01d509d0ea71fb38f88f79867da558d5018";

export const MAINNET_ADDRESSES = {
  qusdc: "0x3f43da82ec9a4f5285f10faf1f26eca7319e5da5",
  wqie: "0x0087904d95bee9e5f24dc8852804b547981a9139",
  wqieLookalike: "0x883e3098ef144f91818037936a722b8bd448074b",
  router: "0x08cd2e72e156d8563b4351eb4065c262a9f553ef",
  factory: "0x8e23128a5511223be6c0d64106e2d4508c08398c",
  pair: "0x73a3ccf7da7e473ed2e9994ae764f0e30f4e4dfe",
} as const satisfies Record<string, Address>;

const TESTNET_RPC_URLS = [
  "https://rpc4testnet.qie.digital",
  "https://rpc5testnet.qie.digital",
  "https://rpc2testnet.qie.digital",
  "https://rpc1testnet.qie.digital",
  "https://rpc3testnet.qie.digital",
  "https://rpc6testnet.qie.digital",
];

const MAINNET_RPC_URLS = [
  "https://rpc1mainnet.qie.digital/",
  "https://rpc2mainnet.qie.digital/",
  "https://rpc3mainnet.qie.digital/",
  "https://rpc4mainnet.qie.digital/",
  "https://rpc5mainnet.qie.digital/",
];

function lower(address: Address): Address {
  return address.toLowerCase() as Address;
}

function buildTestnet(deployment: DeploymentRecord | null): NetworkProfile {
  return {
    name: "testnet",
    chainId: 1983,
    caip2: "eip155:1983",
    nativeSymbol: "QIE",
    rpcUrls: [...TESTNET_RPC_URLS],
    explorerUrl: "https://testnet.qie.digital",
    tokens: {
      QUSDC: deployment ? lower(deployment.qusdc) : ZERO_ADDRESS,
      WQIE: deployment ? lower(deployment.wqie) : ZERO_ADDRESS,
    },
    tokenDenylist: [],
    dex: {
      router: deployment ? lower(deployment.router) : ZERO_ADDRESS,
      factory: deployment ? lower(deployment.factory) : ZERO_ADDRESS,
    },
    gate: deployment ? lower(deployment.gate) : null,
    qieId: {
      proxy: null,
      mcpUrl: QIE_MCP_MAINNET_URL,
      note: "QIE ID is not deployed on testnet. Names are read from the mainnet record.",
    },
    confirmationTimeoutMs: 90_000,
  };
}

function buildMainnet(deployment: DeploymentRecord | null): NetworkProfile {
  return {
    name: "mainnet",
    chainId: 1990,
    caip2: "eip155:1990",
    nativeSymbol: "QIE",
    rpcUrls: [...MAINNET_RPC_URLS],
    explorerUrl: "https://mainnet.qie.digital",
    tokens: { QUSDC: MAINNET_ADDRESSES.qusdc, WQIE: MAINNET_ADDRESSES.wqie },
    tokenDenylist: [MAINNET_ADDRESSES.wqieLookalike],
    dex: { router: MAINNET_ADDRESSES.router, factory: MAINNET_ADDRESSES.factory },
    gate: deployment ? lower(deployment.gate) : null,
    qieId: {
      proxy: MAINNET_QIE_ID_PROXY,
      mcpUrl: QIE_MCP_MAINNET_URL,
      note: "Names resolve through the QIE ID record store and the QIE MCP server.",
    },
    confirmationTimeoutMs: 30_000,
  };
}

export const NETWORK_PROFILES: Record<NetworkName, NetworkProfile> = {
  testnet: buildTestnet(DEPLOYMENTS.testnet),
  mainnet: buildMainnet(DEPLOYMENTS.mainnet),
};

export function caip2(profile: Pick<NetworkProfile, "chainId">): Caip2 {
  return `eip155:${profile.chainId}`;
}

export function isNetworkName(value: unknown): value is NetworkName {
  return value === "testnet" || value === "mainnet";
}

function readProcessEnv(): ProfileEnv {
  if (typeof process === "undefined") {
    return {};
  }
  return {
    QIE_NETWORK: process.env.QIE_NETWORK,
    NEXT_PUBLIC_QIE_NETWORK: process.env.NEXT_PUBLIC_QIE_NETWORK,
    QIE_RPC_URLS: process.env.QIE_RPC_URLS,
    QIE_CHAIN_ID: process.env.QIE_CHAIN_ID,
    QUSDC_ADDRESS: process.env.QUSDC_ADDRESS,
    WQIE_ADDRESS: process.env.WQIE_ADDRESS,
    DEX_ROUTER_ADDRESS: process.env.DEX_ROUTER_ADDRESS,
    DEX_FACTORY_ADDRESS: process.env.DEX_FACTORY_ADDRESS,
    GATE_ADDRESS: process.env.GATE_ADDRESS,
  };
}

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function selectedNetwork(env: ProfileEnv = readProcessEnv()): NetworkName {
  const server = clean(env.QIE_NETWORK);
  const client = clean(env.NEXT_PUBLIC_QIE_NETWORK);
  const chosen = server ?? client;
  return isNetworkName(chosen) ? chosen : DEFAULT_NETWORK;
}

function overrideAddress(value: string | undefined, fallback: Address): Address {
  const text = clean(value);
  return text && isAddress(text) ? lower(text) : fallback;
}

function overrideUrls(value: string | undefined, fallback: string[]): string[] {
  const urls = (clean(value) ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => /^https?:\/\//.test(entry));
  return urls.length > 0 ? urls : fallback;
}

function overrideChainId(value: string | undefined, fallback: number): number {
  const text = clean(value);
  const parsed = text ? Number(text) : Number.NaN;
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function isPlaceholder(address: Address): boolean {
  return address === ZERO_ADDRESS;
}

export function resolveProfile(
  name: NetworkName,
  env: ProfileEnv = {},
  deployments: Deployments = DEPLOYMENTS,
): ResolvedProfile {
  const deployment = deployments[name];
  const base = name === "testnet" ? buildTestnet(deployment) : buildMainnet(deployment);
  const chainId = overrideChainId(env.QIE_CHAIN_ID, base.chainId);
  const gateOverride = clean(env.GATE_ADDRESS);
  const gate = gateOverride && isAddress(gateOverride) ? lower(gateOverride) : base.gate;
  const profile: NetworkProfile = {
    ...base,
    chainId,
    caip2: caip2({ chainId }),
    rpcUrls: overrideUrls(env.QIE_RPC_URLS, base.rpcUrls),
    tokens: {
      QUSDC: overrideAddress(env.QUSDC_ADDRESS, base.tokens.QUSDC),
      WQIE: overrideAddress(env.WQIE_ADDRESS, base.tokens.WQIE),
    },
    dex: {
      router: overrideAddress(env.DEX_ROUTER_ADDRESS, base.dex.router),
      factory: overrideAddress(env.DEX_FACTORY_ADDRESS, base.dex.factory),
    },
    gate,
  };
  const missing: string[] = [];
  if (isPlaceholder(profile.tokens.QUSDC)) {
    missing.push("QUSDC");
  }
  if (isPlaceholder(profile.tokens.WQIE)) {
    missing.push("WQIE");
  }
  if (isPlaceholder(profile.dex.router)) {
    missing.push("DEX router");
  }
  if (isPlaceholder(profile.dex.factory)) {
    missing.push("DEX factory");
  }
  if (profile.gate === null) {
    missing.push("AgeiGate");
  }
  return { ...profile, isReady: missing.length === 0, missing, deployment };
}

export function getProfile(env: ProfileEnv = readProcessEnv()): ResolvedProfile {
  return resolveProfile(selectedNetwork(env), env);
}

export function explorerTxUrl(hash: Hex, profile: Pick<NetworkProfile, "explorerUrl"> = getProfile()): string {
  return `${profile.explorerUrl}/tx/${hash}`;
}

export function explorerAddressUrl(
  address: Address,
  profile: Pick<NetworkProfile, "explorerUrl"> = getProfile(),
): string {
  return `${profile.explorerUrl}/address/${address}`;
}
