import { type Address, getAbiItem, type Hex } from "viem";
import { getProfile } from "@agei/shared";
import { GATE_ABI } from "./abi";
import type { QiePublicClient } from "./chain";
import { requireGate } from "./profile";

export const DEFAULT_LOG_CHUNK_BLOCKS = 5_000n;
export const MIN_LOG_CHUNK_BLOCKS = 250n;

const RANGE_ERROR_PATTERN = /range|limit|exceed|too many|more than|too large|response size|query returned/i;

type LogPosition = { blockNumber: bigint; logIndex: number; transactionHash: Hex };

export type GrantEvent = LogPosition &
  (
    | {
        type: "GrantSet";
        token: Address;
        active: boolean;
        expiresAt: number;
        perTxLimit: bigint;
        periodLimit: bigint;
        periodSeconds: number;
        templates: number;
        recipientAllowlistOn: boolean;
        maxSlippageBps: number;
      }
    | { type: "RecipientSet"; recipient: Address; allowed: boolean }
    | { type: "AssetOutSet"; asset: Address; allowed: boolean }
    | { type: "GrantRevoked"; token: Address }
    | { type: "AllRevoked" }
  );

export type ExecutedEvent = {
  owner: Address;
  agent: Address;
  token: Address;
  kind: number;
  recipient: Address;
  assetOut: Address;
  amount: bigint;
  amountOut: bigint;
  resourceId: Hex;
  nonce: Hex;
  blockNumber: bigint | null;
  transactionHash: Hex | null;
};

export type LogRange = { fromBlock: bigint; toBlock?: bigint; chunkBlocks?: bigint };

function isRangeError(error: unknown): boolean {
  return error instanceof Error && RANGE_ERROR_PATTERN.test(`${error.message} ${error.cause instanceof Error ? error.cause.message : ""}`);
}

export async function fetchChunked<T>(
  client: QiePublicClient,
  range: LogRange,
  fetchRange: (fromBlock: bigint, toBlock: bigint) => Promise<T[]>,
): Promise<T[]> {
  const latest = range.toBlock ?? (await client.getBlockNumber());
  const results: T[] = [];
  const pending: [bigint, bigint][] = [];
  const chunk = range.chunkBlocks ?? DEFAULT_LOG_CHUNK_BLOCKS;
  let cursor = range.fromBlock;
  while (cursor <= latest) {
    const end = cursor + chunk - 1n < latest ? cursor + chunk - 1n : latest;
    pending.push([cursor, end]);
    cursor = end + 1n;
  }
  while (pending.length > 0) {
    const next = pending.shift();
    if (!next) {
      break;
    }
    const [from, to] = next;
    try {
      results.push(...(await fetchRange(from, to)));
    } catch (error) {
      const span = to - from + 1n;
      if (!isRangeError(error) || span <= MIN_LOG_CHUNK_BLOCKS) {
        throw error;
      }
      const middle = from + span / 2n;
      pending.unshift([from, middle - 1n], [middle, to]);
    }
  }
  return results;
}

function byPosition(left: LogPosition, right: LogPosition): number {
  if (left.blockNumber !== right.blockNumber) {
    return left.blockNumber < right.blockNumber ? -1 : 1;
  }
  return left.logIndex - right.logIndex;
}

export async function readGrantEvents(
  client: QiePublicClient,
  args: { owner: Address; agent: Address; fromBlock?: bigint; toBlock?: bigint; chunkBlocks?: bigint },
): Promise<GrantEvent[]> {
  const gate = requireGate();
  const fromBlock = args.fromBlock ?? BigInt(getProfile().deployment?.deployBlock ?? 0);
  const filter = { owner: args.owner, agent: args.agent };
  const range: LogRange = { fromBlock, toBlock: args.toBlock, chunkBlocks: args.chunkBlocks };
  const latest = range.toBlock ?? (await client.getBlockNumber());
  const bounded: LogRange = { ...range, toBlock: latest };

  const [grantSet, recipientSet, assetOutSet, grantRevoked, allRevoked] = await Promise.all([
    fetchChunked(client, bounded, (from, to) =>
      client.getLogs({
        address: gate,
        event: getAbiItem({ abi: GATE_ABI, name: "GrantSet" }),
        args: filter,
        fromBlock: from,
        toBlock: to,
        strict: true,
      }),
    ),
    fetchChunked(client, bounded, (from, to) =>
      client.getLogs({
        address: gate,
        event: getAbiItem({ abi: GATE_ABI, name: "RecipientSet" }),
        args: filter,
        fromBlock: from,
        toBlock: to,
        strict: true,
      }),
    ),
    fetchChunked(client, bounded, (from, to) =>
      client.getLogs({
        address: gate,
        event: getAbiItem({ abi: GATE_ABI, name: "AssetOutSet" }),
        args: filter,
        fromBlock: from,
        toBlock: to,
        strict: true,
      }),
    ),
    fetchChunked(client, bounded, (from, to) =>
      client.getLogs({
        address: gate,
        event: getAbiItem({ abi: GATE_ABI, name: "GrantRevoked" }),
        args: filter,
        fromBlock: from,
        toBlock: to,
        strict: true,
      }),
    ),
    fetchChunked(client, bounded, (from, to) =>
      client.getLogs({
        address: gate,
        event: getAbiItem({ abi: GATE_ABI, name: "AllRevoked" }),
        args: filter,
        fromBlock: from,
        toBlock: to,
        strict: true,
      }),
    ),
  ]);

  const events: GrantEvent[] = [];
  for (const log of grantSet) {
    events.push({
      type: "GrantSet",
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
      transactionHash: log.transactionHash,
      token: log.args.token,
      active: log.args.active,
      expiresAt: log.args.expiresAt,
      perTxLimit: log.args.perTxLimit,
      periodLimit: log.args.periodLimit,
      periodSeconds: log.args.periodSeconds,
      templates: log.args.templates,
      recipientAllowlistOn: log.args.recipientAllowlistOn,
      maxSlippageBps: log.args.maxSlippageBps,
    });
  }
  for (const log of recipientSet) {
    events.push({
      type: "RecipientSet",
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
      transactionHash: log.transactionHash,
      recipient: log.args.recipient,
      allowed: log.args.allowed,
    });
  }
  for (const log of assetOutSet) {
    events.push({
      type: "AssetOutSet",
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
      transactionHash: log.transactionHash,
      asset: log.args.asset,
      allowed: log.args.allowed,
    });
  }
  for (const log of grantRevoked) {
    events.push({
      type: "GrantRevoked",
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
      transactionHash: log.transactionHash,
      token: log.args.token,
    });
  }
  for (const log of allRevoked) {
    events.push({
      type: "AllRevoked",
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
      transactionHash: log.transactionHash,
    });
  }
  return events.sort(byPosition);
}

export type Allowlists = { recipients: Address[]; assetsOut: Address[] };

export function rebuildAllowlists(events: readonly GrantEvent[]): Allowlists {
  const recipients = new Map<string, Address>();
  const assetsOut = new Map<string, Address>();
  for (const event of [...events].sort(byPosition)) {
    switch (event.type) {
      case "AllRevoked":
        recipients.clear();
        assetsOut.clear();
        break;
      case "RecipientSet":
        if (event.allowed) {
          recipients.set(event.recipient.toLowerCase(), event.recipient);
        } else {
          recipients.delete(event.recipient.toLowerCase());
        }
        break;
      case "AssetOutSet":
        if (event.allowed) {
          assetsOut.set(event.asset.toLowerCase(), event.asset);
        } else {
          assetsOut.delete(event.asset.toLowerCase());
        }
        break;
      case "GrantSet":
      case "GrantRevoked":
        break;
    }
  }
  return { recipients: [...recipients.values()], assetsOut: [...assetsOut.values()] };
}

export async function findExecutedByResourceId(
  client: QiePublicClient,
  args: { resourceId: Hex; owner?: Address; fromBlock?: bigint; toBlock?: bigint; chunkBlocks?: bigint },
): Promise<ExecutedEvent | null> {
  const gate = requireGate();
  const fromBlock = args.fromBlock ?? BigInt(getProfile().deployment?.deployBlock ?? 0);
  const logs = await fetchChunked(client, { fromBlock, toBlock: args.toBlock, chunkBlocks: args.chunkBlocks }, (from, to) =>
    client.getLogs({
      address: gate,
      event: getAbiItem({ abi: GATE_ABI, name: "Executed" }),
      args: args.owner ? { owner: args.owner } : undefined,
      fromBlock: from,
      toBlock: to,
      strict: true,
    }),
  );
  const match = logs.find((log) => log.args.resourceId === args.resourceId);
  if (!match) {
    return null;
  }
  return {
    owner: match.args.owner,
    agent: match.args.agent,
    token: match.args.token,
    kind: match.args.kind,
    recipient: match.args.recipient,
    assetOut: match.args.assetOut,
    amount: match.args.amount,
    amountOut: match.args.amountOut,
    resourceId: match.args.resourceId,
    nonce: match.args.nonce,
    blockNumber: match.blockNumber,
    transactionHash: match.transactionHash,
  };
}
