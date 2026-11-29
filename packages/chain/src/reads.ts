import type { Address, Hex } from "viem";
import { type GrantState, type GrantTerms, TOKENS } from "@agei/shared";
import { ERC20_ABI, GATE_ABI } from "./abi";
import type { QiePublicClient } from "./chain";
import { requireGate } from "./profile";

export type GrantSnapshot = {
  grant: GrantTerms | null;
  spent: bigint;
  remainingInWindow: bigint;
  windowEndsAt: number;
};

export type Exposure = GrantSnapshot & { allowance: bigint; balance: bigint };

export type ChainBalances = { QIE: bigint; QUSDC: bigint; WQIE: bigint };

export type GrantQuery = { owner: Address; agent: Address; token?: Address };

export async function getBlockNumber(client: QiePublicClient): Promise<bigint> {
  return client.getBlockNumber();
}

export async function readAllowance(
  client: QiePublicClient,
  args: { owner: Address; token?: Address; spender?: Address },
): Promise<bigint> {
  return client.readContract({
    address: args.token ?? TOKENS.QUSDC.address,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: [args.owner, args.spender ?? requireGate()],
  });
}

export async function readTokenBalance(client: QiePublicClient, token: Address, account: Address): Promise<bigint> {
  return client.readContract({ address: token, abi: ERC20_ABI, functionName: "balanceOf", args: [account] });
}

export async function readBalances(client: QiePublicClient, address: Address): Promise<ChainBalances> {
  const [QIE, QUSDC, WQIE] = await Promise.all([
    client.getBalance({ address }),
    readTokenBalance(client, TOKENS.QUSDC.address, address),
    readTokenBalance(client, TOKENS.WQIE.address, address),
  ]);
  return { QIE, QUSDC, WQIE };
}

export async function readGrant(client: QiePublicClient, args: GrantQuery): Promise<GrantSnapshot> {
  const gate = requireGate();
  const token = args.token ?? TOKENS.QUSDC.address;
  const common = { address: gate, abi: GATE_ABI } as const;
  const [grant, spent, remaining] = await Promise.all([
    client.readContract({ ...common, functionName: "grantOf", args: [args.owner, args.agent, token] }),
    client.readContract({ ...common, functionName: "spentOf", args: [args.owner, args.agent, token] }),
    client.readContract({ ...common, functionName: "remainingInWindow", args: [args.owner, args.agent, token] }),
  ]);
  const [, spentAmount] = spent;
  const [remainingInWindow, windowEndsAt] = remaining;
  return {
    grant: grant.active
      ? {
          active: grant.active,
          expiresAt: grant.expiresAt,
          perTxLimit: grant.perTxLimit,
          periodLimit: grant.periodLimit,
          periodSeconds: grant.periodSeconds,
          templates: grant.templates,
          recipientAllowlistOn: grant.recipientAllowlistOn,
          maxSlippageBps: grant.maxSlippageBps,
        }
      : null,
    spent: spentAmount,
    remainingInWindow,
    windowEndsAt: Number(windowEndsAt),
  };
}

export async function readExposure(client: QiePublicClient, args: GrantQuery): Promise<Exposure> {
  const token = args.token ?? TOKENS.QUSDC.address;
  const [snapshot, allowance, balance] = await Promise.all([
    readGrant(client, args),
    readAllowance(client, { owner: args.owner, token }),
    readTokenBalance(client, token, args.owner),
  ]);
  return { ...snapshot, allowance, balance };
}

export function toGrantState(
  snapshot: GrantSnapshot,
  lists: { recipients: readonly Address[]; assetsOut: readonly Address[] },
): GrantState {
  return { ...snapshot, recipients: [...lists.recipients], assetsOut: [...lists.assetsOut] };
}

export async function isNonceUsed(client: QiePublicClient, owner: Address, nonce: Hex): Promise<boolean> {
  return client.readContract({
    address: requireGate(),
    abi: GATE_ABI,
    functionName: "isNonceUsed",
    args: [owner, nonce],
  });
}

export async function isRecipientAllowed(
  client: QiePublicClient,
  args: { owner: Address; agent: Address; recipient: Address },
): Promise<boolean> {
  return client.readContract({
    address: requireGate(),
    abi: GATE_ABI,
    functionName: "isRecipientAllowed",
    args: [args.owner, args.agent, args.recipient],
  });
}

export async function isAssetOutAllowed(
  client: QiePublicClient,
  args: { owner: Address; agent: Address; asset: Address },
): Promise<boolean> {
  return client.readContract({
    address: requireGate(),
    abi: GATE_ABI,
    functionName: "isAssetOutAllowed",
    args: [args.owner, args.agent, args.asset],
  });
}

export async function readDomainSeparator(client: QiePublicClient): Promise<Hex> {
  return client.readContract({ address: requireGate(), abi: GATE_ABI, functionName: "DOMAIN_SEPARATOR" });
}
