import { type Address, encodeFunctionData } from "viem";
import {
  type AgentGrantParams,
  formatBps,
  formatQusdc,
  formatWqie,
  getProfile,
  shortAddress,
  templatesToBits,
  TOKENS,
  type TxRequest,
} from "@agei/shared";
import { ERC20_ABI, GATE_ABI } from "./abi";
import { requireGate } from "./profile";
import { formatDuration, formatExpiry } from "./summary";

const GATE_LABEL = "Agei Gate";

function networkLine() {
  return { label: "Network", value: `QIE ${getProfile().chainId}` };
}

function tokenLabel(token: Address): string {
  const lower = token.toLowerCase();
  if (lower === TOKENS.QUSDC.address.toLowerCase()) {
    return "QUSDC";
  }
  if (lower === TOKENS.WQIE.address.toLowerCase()) {
    return "WQIE";
  }
  return shortAddress(token);
}

function amountLine(label: string, token: Address, atomic: bigint) {
  const text = token.toLowerCase() === TOKENS.WQIE.address.toLowerCase() ? formatWqie(atomic) : formatQusdc(atomic);
  return { label, value: `${text} ${tokenLabel(token)}` };
}

function spenderLabel(spender: Address): string {
  const profile = getProfile();
  if (profile.gate && spender.toLowerCase() === profile.gate.toLowerCase()) {
    return `${GATE_LABEL} ${shortAddress(spender)}`;
  }
  if (spender.toLowerCase() === profile.dex.router.toLowerCase()) {
    return `QIEDEX router ${shortAddress(spender)}`;
  }
  return shortAddress(spender);
}

export function buildApprove(args: { amount: bigint; token?: Address; spender?: Address }): TxRequest {
  const token = args.token ?? TOKENS.QUSDC.address;
  const spender = args.spender ?? requireGate();
  return {
    to: token,
    data: encodeFunctionData({ abi: ERC20_ABI, functionName: "approve", args: [spender, args.amount] }),
    summary: {
      title: args.amount === 0n ? `Remove ${tokenLabel(token)} spending approval` : `Approve ${tokenLabel(token)} spending`,
      lines: [
        { label: "Token", value: tokenLabel(token) },
        { label: "Spender", value: spenderLabel(spender) },
        amountLine("Amount", token, args.amount),
        networkLine(),
      ],
    },
  };
}

export type SetGrantArgs = { agent: Address; grant: AgentGrantParams; label?: string };

export function buildSetGrant(args: SetGrantArgs): TxRequest {
  const { grant } = args;
  const swaps = grant.templates.includes("swap");
  return {
    to: requireGate(),
    data: encodeFunctionData({
      abi: GATE_ABI,
      functionName: "setGrant",
      args: [
        args.agent,
        grant.token,
        {
          active: true,
          expiresAt: grant.expiresAt,
          perTxLimit: BigInt(grant.perTxLimit),
          periodLimit: BigInt(grant.periodLimit),
          periodSeconds: grant.periodSeconds,
          templates: templatesToBits(grant.templates),
          recipientAllowlistOn: grant.recipientAllowlistOn,
          maxSlippageBps: grant.maxSlippageBps,
        },
        [...grant.recipients],
        [...grant.assetsOut],
      ],
    }),
    summary: {
      title: "Set agent permissions",
      lines: [
        ...(args.label ? [{ label: "Agent label", value: args.label }] : []),
        { label: "Agent", value: shortAddress(args.agent) },
        {
          label: "Can",
          value: grant.templates.map((template) => (template === "transfer" ? "Transfer" : "Swap")).join(" and "),
        },
        amountLine("Per call", grant.token, BigInt(grant.perTxLimit)),
        amountLine("Per period", grant.token, BigInt(grant.periodLimit)),
        { label: "Period", value: formatDuration(grant.periodSeconds) },
        { label: "Expires", value: formatExpiry(grant.expiresAt) },
        { label: "Recipients", value: grant.recipientAllowlistOn ? `${grant.recipients.length} allowed` : "any" },
        ...(swaps
          ? [
              { label: "Output assets", value: `${grant.assetsOut.length} allowed` },
              { label: "Slippage", value: formatBps(grant.maxSlippageBps) },
            ]
          : []),
        networkLine(),
      ],
    },
  };
}

export function buildRevokeGrant(args: { agent: Address; token?: Address }): TxRequest {
  const token = args.token ?? TOKENS.QUSDC.address;
  return {
    to: requireGate(),
    data: encodeFunctionData({ abi: GATE_ABI, functionName: "revokeGrant", args: [args.agent, token] }),
    summary: {
      title: "Revoke agent permission",
      lines: [
        { label: "Agent", value: shortAddress(args.agent) },
        { label: "Token", value: tokenLabel(token) },
        networkLine(),
      ],
    },
  };
}

export function buildRevokeAll(args: { agent: Address }): TxRequest {
  return {
    to: requireGate(),
    data: encodeFunctionData({ abi: GATE_ABI, functionName: "revokeAll", args: [args.agent] }),
    summary: {
      title: "Revoke all permissions for an agent",
      lines: [{ label: "Agent", value: shortAddress(args.agent) }, { label: "Tokens", value: "all" }, networkLine()],
    },
  };
}

export function buildSetRecipient(args: { agent: Address; recipient: Address; allowed: boolean }): TxRequest {
  return {
    to: requireGate(),
    data: encodeFunctionData({
      abi: GATE_ABI,
      functionName: "setRecipient",
      args: [args.agent, args.recipient, args.allowed],
    }),
    summary: {
      title: args.allowed ? "Allow a recipient for an agent" : "Remove a recipient from an agent",
      lines: [
        { label: "Agent", value: shortAddress(args.agent) },
        { label: "Recipient", value: shortAddress(args.recipient) },
        networkLine(),
      ],
    },
  };
}

export function buildSetAssetOut(args: { agent: Address; asset: Address; allowed: boolean }): TxRequest {
  return {
    to: requireGate(),
    data: encodeFunctionData({
      abi: GATE_ABI,
      functionName: "setAssetOut",
      args: [args.agent, args.asset, args.allowed],
    }),
    summary: {
      title: args.allowed ? "Allow an output asset for an agent" : "Remove an output asset from an agent",
      lines: [
        { label: "Agent", value: shortAddress(args.agent) },
        { label: "Asset", value: tokenLabel(args.asset) },
        networkLine(),
      ],
    },
  };
}

export function buildTransfer(args: { token: Address; to: Address; amount: bigint }): TxRequest {
  return {
    to: args.token,
    data: encodeFunctionData({ abi: ERC20_ABI, functionName: "transfer", args: [args.to, args.amount] }),
    summary: {
      title: "Send tokens",
      lines: [
        { label: "Token", value: tokenLabel(args.token) },
        { label: "To", value: shortAddress(args.to) },
        amountLine("Amount", args.token, args.amount),
        networkLine(),
      ],
    },
  };
}
