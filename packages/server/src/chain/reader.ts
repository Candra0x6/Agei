import {
  findExecutedByResourceId,
  getBlockNumber,
  isAssetOutAllowed,
  isNonceUsed,
  isRecipientAllowed,
  quoteSwap,
  readAllowance,
  readBalances,
  readExecutedEvent,
  readExposure,
  readGrantEvents,
  readTokenBalance,
  rebuildAllowlists,
  waitForReceipt,
} from "@agei/chain";
import { getProfile, PortError } from "@agei/shared";
import type { ChainReader } from "../ports/chain";
import { publicClient } from "./client";

const DEFAULT_RECONCILE_BLOCKS = 50_000n;

export function createChainReader(): ChainReader {
  return {
    getBlockNumber: () => getBlockNumber(publicClient()),
    async getHeadTimestamp() {
      const block = await publicClient().getBlock();
      return Number(block.timestamp);
    },
    readNativeBalance: (address) => publicClient().getBalance({ address }),
    readErc20Balance: (token, address) => readTokenBalance(publicClient(), token, address),
    readBalances: (address) => readBalances(publicClient(), address),
    readAllowance: (args) => readAllowance(publicClient(), args),
    readExposure: (args) => readExposure(publicClient(), args),
    async readAgentState(args) {
      const client = publicClient();
      const [exposure, events, headBlock] = await Promise.all([
        readExposure(client, { owner: args.owner, agent: args.agent, token: args.token }),
        readGrantEvents(client, { owner: args.owner, agent: args.agent, fromBlock: args.fromBlock }),
        client.getBlockNumber(),
      ]);
      const rebuilt = rebuildAllowlists(events);
      const [recipients, assetsOut] = await Promise.all([
        Promise.all(
          rebuilt.recipients.map(async (recipient) =>
            (await isRecipientAllowed(client, { owner: args.owner, agent: args.agent, recipient })) ? recipient : null,
          ),
        ),
        Promise.all(
          rebuilt.assetsOut.map(async (asset) =>
            (await isAssetOutAllowed(client, { owner: args.owner, agent: args.agent, asset })) ? asset : null,
          ),
        ),
      ]);
      return {
        exposure,
        recipients: recipients.flatMap((entry) => (entry === null ? [] : [entry])),
        assetsOut: assetsOut.flatMap((entry) => (entry === null ? [] : [entry])),
        everGranted: events.some((event) => event.type === "GrantSet" && event.active),
        headBlock,
      };
    },
    isRecipientAllowed: (args) => isRecipientAllowed(publicClient(), args),
    isAssetOutAllowed: (args) => isAssetOutAllowed(publicClient(), args),
    isNonceUsed: (owner, nonce) => isNonceUsed(publicClient(), owner, nonce),
    async quoteSwap(args) {
      const quote = await quoteSwap(publicClient(), args);
      return { amountOut: quote.amountOut, priceImpactBps: quote.priceImpactBps, thinLiquidity: quote.thinLiquidity };
    },
    async call(request) {
      const result = await publicClient().call({ to: request.to, data: request.data });
      return result.data ?? "0x";
    },
    async waitForReceipt(hash, timeoutMs) {
      const result = await waitForReceipt(publicClient(), hash, { timeoutMs });
      if (result.status === "timeout") {
        return null;
      }
      return { status: result.status, blockNumber: result.blockNumber, transactionHash: hash };
    },
    async waitForExecution(hash, timeoutMs) {
      let result: Awaited<ReturnType<typeof waitForReceipt>>;
      try {
        result = await waitForReceipt(publicClient(), hash, { timeoutMs });
      } catch {
        return { status: "timeout", transaction: hash };
      }
      if (result.status === "timeout") {
        return { status: "timeout", transaction: hash };
      }
      if (result.status === "reverted") {
        return { status: "reverted", transaction: hash };
      }
      const executed = readExecutedEvent(result.receipt);
      if (executed === null) {
        return { status: "reverted", transaction: hash };
      }
      return { status: "success", transaction: hash, amountOut: executed.amountOut, blockNumber: result.blockNumber };
    },
    async findExecuted(args) {
      const client = publicClient();
      const head = await client.getBlockNumber();
      const deployBlock = BigInt(getProfile().deployment?.deployBlock ?? 0);
      const window = args.sinceBlocks ?? DEFAULT_RECONCILE_BLOCKS;
      const fromBlock = head > window + deployBlock ? head - window : deployBlock;
      const event = await findExecutedByResourceId(client, { resourceId: args.resourceId, owner: args.owner, fromBlock });
      if (event === null || event.transactionHash === null) {
        return null;
      }
      return { transaction: event.transactionHash, amountOut: event.amountOut, blockNumber: event.blockNumber };
    },
    async receiptStatus(hash) {
      try {
        const receipt = await publicClient().getTransactionReceipt({ hash });
        return receipt.status;
      } catch (error) {
        if (error instanceof Error && error.name === "TransactionReceiptNotFoundError") {
          return "unknown";
        }
        throw new PortError("rpc_unavailable", "The QIE RPC did not answer.");
      }
    },
  };
}
