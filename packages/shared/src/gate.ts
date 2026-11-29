import { hashTypedData, parseAbi } from "viem";
import { CHAIN, GATE_NAME, MOCK_GATE, TOKENS } from "./constants";
import type { TxSummary, TypedDataRequest } from "./dto";
import { formatQusdc, formatWqie, shortAddress } from "./money";
import { type Address, type Hex, ZERO_ADDRESS } from "./primitives";
import type { IntentJson } from "./x402";

export const GATE_ABI = parseAbi([
  "struct Grant { bool active; uint48 expiresAt; uint128 perTxLimit; uint128 periodLimit; uint32 periodSeconds; uint8 templates; bool recipientAllowlistOn; uint16 maxSlippageBps; }",
  "struct Intent { address owner; address agent; uint8 kind; address token; address recipient; address assetOut; uint256 amount; uint256 minOut; bytes32 resourceId; bytes32 nonce; uint48 validAfter; uint48 validBefore; }",
  "function setGrant(address agent, address token, Grant grant, address[] recipients, address[] assetsOut)",
  "function revokeGrant(address agent, address token)",
  "function revokeAll(address agent)",
  "function setRecipient(address agent, address recipient, bool allowed)",
  "function setAssetOut(address agent, address asset, bool allowed)",
  "function execute(Intent intent, bytes signature) returns (uint256 amountOut)",
  "function grantOf(address owner, address agent, address token) view returns (Grant)",
  "function spentOf(address owner, address agent, address token) view returns (uint64 windowStart, uint128 amount)",
  "function remainingInWindow(address owner, address agent, address token) view returns (uint256 remaining, uint64 windowEndsAt)",
  "function isRecipientAllowed(address owner, address agent, address recipient) view returns (bool)",
  "function isAssetOutAllowed(address owner, address agent, address asset) view returns (bool)",
  "function isNonceUsed(address owner, bytes32 nonce) view returns (bool)",
  "function ROUTER() view returns (address)",
  "function DOMAIN_SEPARATOR() view returns (bytes32)",
  "event GrantSet(address indexed owner, address indexed agent, address indexed token, bool active, uint48 expiresAt, uint128 perTxLimit, uint128 periodLimit, uint32 periodSeconds, uint8 templates, bool recipientAllowlistOn, uint16 maxSlippageBps)",
  "event GrantRevoked(address indexed owner, address indexed agent, address indexed token)",
  "event AllRevoked(address indexed owner, address indexed agent)",
  "event RecipientSet(address indexed owner, address indexed agent, address indexed recipient, bool allowed)",
  "event AssetOutSet(address indexed owner, address indexed agent, address indexed asset, bool allowed)",
  "event Executed(address indexed owner, address indexed agent, address indexed token, uint8 kind, address recipient, address assetOut, uint256 amount, uint256 amountOut, bytes32 resourceId, bytes32 nonce)",
  "error InvalidSignature()",
  "error IntentNotYetValid()",
  "error IntentExpired()",
  "error NonceUsed()",
  "error ZeroAmount()",
  "error InvalidIntent()",
  "error GrantInactive()",
  "error GrantExpired()",
  "error TemplateNotAllowed()",
  "error PerTxLimitExceeded()",
  "error PeriodLimitExceeded()",
  "error RecipientNotAllowed()",
  "error AssetNotAllowed()",
  "error SlippageTooHigh()",
  "error SwapFailed()",
  "error InvalidGrant()",
  "error Reentrancy()",
]);

export const ERC20_ABI = parseAbi([
  "function approve(address spender, uint256 amount) returns (bool)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address account) view returns (uint256)",
]);

export const INTENT_PRIMARY_TYPE = "Intent" as const;

export const INTENT_TYPES = {
  Intent: [
    { name: "owner", type: "address" },
    { name: "agent", type: "address" },
    { name: "kind", type: "uint8" },
    { name: "token", type: "address" },
    { name: "recipient", type: "address" },
    { name: "assetOut", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "minOut", type: "uint256" },
    { name: "resourceId", type: "bytes32" },
    { name: "nonce", type: "bytes32" },
    { name: "validAfter", type: "uint48" },
    { name: "validBefore", type: "uint48" },
  ],
} as const;

export const TEMPLATE_BIT = { transfer: 1, swap: 2 } as const;
export const INTENT_KIND = { transfer: 0, swap: 1 } as const;

export function GATE_DOMAIN(gate: Address = MOCK_GATE.address) {
  return {
    name: GATE_NAME,
    version: "1",
    chainId: CHAIN.id,
    verifyingContract: gate,
  } as const;
}

export type Intent = {
  owner: Address;
  agent: Address;
  kind: 0 | 1;
  token: Address;
  recipient: Address;
  assetOut: Address;
  amount: bigint;
  minOut: bigint;
  resourceId: Hex;
  nonce: Hex;
  validAfter: number;
  validBefore: number;
};

export function randomBytes32(): Hex {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let hex = "";
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, "0");
  }
  return `0x${hex}`;
}

export type BuildIntentArgs = {
  owner: Address;
  agent: Address;
  kind?: "transfer" | "swap";
  token?: Address;
  recipient?: Address;
  assetOut?: Address;
  amount: bigint;
  minOut?: bigint;
  resourceId: Hex;
  validForSeconds: number;
  nonce?: Hex;
  nowSeconds?: number;
  validAfterSeconds?: number;
};

export function buildIntent(args: BuildIntentArgs): Intent {
  const now = args.nowSeconds ?? Math.floor(Date.now() / 1000);
  const kind = args.kind ?? "transfer";
  return {
    owner: args.owner,
    agent: args.agent,
    kind: INTENT_KIND[kind],
    token: args.token ?? TOKENS.QUSDC.address,
    recipient: kind === "transfer" ? (args.recipient ?? ZERO_ADDRESS) : ZERO_ADDRESS,
    assetOut: kind === "swap" ? (args.assetOut ?? TOKENS.WQIE.address) : ZERO_ADDRESS,
    amount: args.amount,
    minOut: kind === "swap" ? (args.minOut ?? 0n) : 0n,
    resourceId: args.resourceId,
    nonce: args.nonce ?? randomBytes32(),
    validAfter: args.validAfterSeconds ?? 0,
    validBefore: now + args.validForSeconds,
  };
}

export function intentToJson(intent: Intent): IntentJson {
  return { ...intent, amount: intent.amount.toString(), minOut: intent.minOut.toString() };
}

export function intentFromJson(json: IntentJson): Intent {
  return { ...json, amount: BigInt(json.amount), minOut: BigInt(json.minOut) };
}

export function describeIntent(intent: Intent): TxSummary {
  const expiresInSeconds = Math.max(0, intent.validBefore - Math.floor(Date.now() / 1000));
  const common = [
    { label: "From", value: shortAddress(intent.owner) },
    { label: "Signed by", value: shortAddress(intent.agent) },
    { label: "Network", value: `QIE ${CHAIN.id}` },
    { label: "Valid for", value: `${expiresInSeconds} s` },
    { label: "Request id", value: shortAddress(intent.resourceId, 10, 6) },
  ];
  if (intent.kind === INTENT_KIND.swap) {
    return {
      title: "Authorize a swap",
      lines: [
        { label: "Swap", value: `${formatQusdc(intent.amount)} QUSDC` },
        { label: "To", value: "WQIE, wrapped QIE" },
        { label: "At least", value: `${formatWqie(intent.minOut)} WQIE` },
        { label: "Proceeds go to", value: shortAddress(intent.owner) },
        ...common,
      ],
    };
  }
  return {
    title: "Authorize a payment",
    lines: [
      { label: "Pay", value: `${formatQusdc(intent.amount)} QUSDC` },
      { label: "To", value: shortAddress(intent.recipient) },
      ...common,
    ],
  };
}

export function buildIntentTypedData(intent: Intent, gate: Address = MOCK_GATE.address): TypedDataRequest {
  return {
    domain: GATE_DOMAIN(gate),
    types: INTENT_TYPES,
    primaryType: INTENT_PRIMARY_TYPE,
    message: { ...intent },
    summary: describeIntent(intent),
  };
}

export function hashIntent(intent: Intent, gate: Address = MOCK_GATE.address): Hex {
  return hashTypedData({
    domain: GATE_DOMAIN(gate),
    types: INTENT_TYPES,
    primaryType: INTENT_PRIMARY_TYPE,
    message: { ...intent },
  });
}

export function templatesToBits(templates: readonly ("transfer" | "swap")[]): number {
  return templates.reduce((bits, template) => bits | TEMPLATE_BIT[template], 0);
}

export function bitsToTemplates(bits: number): ("transfer" | "swap")[] {
  const templates: ("transfer" | "swap")[] = [];
  if ((bits & TEMPLATE_BIT.transfer) !== 0) {
    templates.push("transfer");
  }
  if ((bits & TEMPLATE_BIT.swap) !== 0) {
    templates.push("swap");
  }
  return templates;
}
