import { decodeFunctionData, encodeFunctionData } from "viem";
import {
  type Address,
  ERC20_ABI,
  GATE_ABI,
  type GrantTerms,
  type Hex,
  type Intent,
  MOCK_GATE,
  TOKENS,
  toAddress,
} from "@/lib/contracts";

export type DecodedCall =
  | { kind: "approve"; token: Address; spender: Address; amount: bigint }
  | { kind: "transfer"; token: Address; to: Address; amount: bigint }
  | { kind: "setGrant"; agent: Address; token: Address; grant: GrantTerms; recipients: Address[]; assetsOut: Address[] }
  | { kind: "revokeGrant"; agent: Address; token: Address }
  | { kind: "revokeAll"; agent: Address }
  | { kind: "setRecipient"; agent: Address; recipient: Address; allowed: boolean }
  | { kind: "setAssetOut"; agent: Address; asset: Address; allowed: boolean }
  | { kind: "execute"; intent: Intent; signature: Hex };

export function encodeApprove(spender: Address, amount: bigint): Hex {
  return encodeFunctionData({ abi: ERC20_ABI, functionName: "approve", args: [spender, amount] });
}

export function encodeTransfer(to: Address, amount: bigint): Hex {
  return encodeFunctionData({ abi: ERC20_ABI, functionName: "transfer", args: [to, amount] });
}

export function encodeSetGrant(
  agent: Address,
  token: Address,
  grant: GrantTerms,
  recipients: readonly Address[],
  assetsOut: readonly Address[],
): Hex {
  return encodeFunctionData({
    abi: GATE_ABI,
    functionName: "setGrant",
    args: [agent, token, grant, [...recipients], [...assetsOut]],
  });
}

export function encodeRevokeGrant(agent: Address, token: Address): Hex {
  return encodeFunctionData({ abi: GATE_ABI, functionName: "revokeGrant", args: [agent, token] });
}

export function encodeRevokeAll(agent: Address): Hex {
  return encodeFunctionData({ abi: GATE_ABI, functionName: "revokeAll", args: [agent] });
}

export function encodeSetRecipient(agent: Address, recipient: Address, allowed: boolean): Hex {
  return encodeFunctionData({ abi: GATE_ABI, functionName: "setRecipient", args: [agent, recipient, allowed] });
}

export function encodeSetAssetOut(agent: Address, asset: Address, allowed: boolean): Hex {
  return encodeFunctionData({ abi: GATE_ABI, functionName: "setAssetOut", args: [agent, asset, allowed] });
}

export function encodeExecute(intent: Intent, signature: Hex): Hex {
  return encodeFunctionData({ abi: GATE_ABI, functionName: "execute", args: [intent, signature] });
}

function asKind(value: number): 0 | 1 {
  return value === 1 ? 1 : 0;
}

export function decodeCall(to: Address, data: Hex): DecodedCall | null {
  const target = to.toLowerCase();
  try {
    if (target === TOKENS.QUSDC.address || target === TOKENS.WQIE.address) {
      const decoded = decodeFunctionData({ abi: ERC20_ABI, data });
      const token = toAddress(target);
      if (decoded.functionName === "approve") {
        const [spender, amount] = decoded.args;
        return { kind: "approve", token, spender: toAddress(spender), amount };
      }
      if (decoded.functionName === "transfer") {
        const [recipient, amount] = decoded.args;
        return { kind: "transfer", token, to: toAddress(recipient), amount };
      }
      return null;
    }
    if (target !== MOCK_GATE.address) {
      return null;
    }
    const decoded = decodeFunctionData({ abi: GATE_ABI, data });
    switch (decoded.functionName) {
      case "setGrant": {
        const [agent, token, grant, recipients, assetsOut] = decoded.args;
        return {
          kind: "setGrant",
          agent: toAddress(agent),
          token: toAddress(token),
          grant: {
            active: grant.active,
            expiresAt: Number(grant.expiresAt),
            perTxLimit: grant.perTxLimit,
            periodLimit: grant.periodLimit,
            periodSeconds: Number(grant.periodSeconds),
            templates: Number(grant.templates),
            recipientAllowlistOn: grant.recipientAllowlistOn,
            maxSlippageBps: Number(grant.maxSlippageBps),
          },
          recipients: recipients.map(toAddress),
          assetsOut: assetsOut.map(toAddress),
        };
      }
      case "revokeGrant": {
        const [agent, token] = decoded.args;
        return { kind: "revokeGrant", agent: toAddress(agent), token: toAddress(token) };
      }
      case "revokeAll": {
        const [agent] = decoded.args;
        return { kind: "revokeAll", agent: toAddress(agent) };
      }
      case "setRecipient": {
        const [agent, recipient, allowed] = decoded.args;
        return { kind: "setRecipient", agent: toAddress(agent), recipient: toAddress(recipient), allowed };
      }
      case "setAssetOut": {
        const [agent, asset, allowed] = decoded.args;
        return { kind: "setAssetOut", agent: toAddress(agent), asset: toAddress(asset), allowed };
      }
      case "execute": {
        const [intent, signature] = decoded.args;
        return {
          kind: "execute",
          intent: {
            owner: toAddress(intent.owner),
            agent: toAddress(intent.agent),
            kind: asKind(intent.kind),
            token: toAddress(intent.token),
            recipient: toAddress(intent.recipient),
            assetOut: toAddress(intent.assetOut),
            amount: intent.amount,
            minOut: intent.minOut,
            resourceId: intent.resourceId,
            nonce: intent.nonce,
            validAfter: Number(intent.validAfter),
            validBefore: Number(intent.validBefore),
          },
          signature,
        };
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}
