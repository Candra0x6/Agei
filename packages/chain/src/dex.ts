import { type Address, encodeFunctionData, zeroAddress } from "viem";
import {
  DEFAULT_SLIPPAGE_BPS,
  formatQusdc,
  formatWqie,
  getProfile,
  isDenylistedToken,
  minOutFor,
  PortError,
  priceImpactBpsFor,
  QIEDEX,
  shortAddress,
  type SwapQuote,
  TOKENS,
  type TxRequest,
} from "@agei/shared";
import { FACTORY_ABI, PAIR_ABI, QIE_ID_ABI, ROUTER_ABI } from "./abi";
import type { QiePublicClient } from "./chain";
import { extractRevert } from "./errors";

export const DEX = QIEDEX;

export const SWAP_DEADLINE_SECONDS = 600;

export type QuoteSwapArgs = {
  tokenIn: Address;
  tokenOut: Address;
  amountIn: bigint;
  slippageBps?: number;
};

export type SwapQuoteResult = {
  tokenIn: Address;
  tokenOut: Address;
  amountIn: bigint;
  amountOut: bigint;
  minOut: bigint;
  slippageBps: number;
  feeBps: 30;
  priceImpactBps: number;
  thinLiquidity: boolean;
  reserveIn: bigint;
  reserveOut: bigint;
  pair: Address;
};

export async function quoteSwap(client: QiePublicClient, args: QuoteSwapArgs): Promise<SwapQuoteResult> {
  if (args.amountIn <= 0n) {
    throw new PortError("validation_failed", "The swap amount must be above zero.");
  }
  if (isDenylistedToken(args.tokenIn) || isDenylistedToken(args.tokenOut)) {
    throw new PortError("unsupported_token", "That token is not supported.");
  }
  const slippageBps = args.slippageBps ?? DEFAULT_SLIPPAGE_BPS;
  const { router, factory } = getProfile().dex;
  const path = [args.tokenIn, args.tokenOut] as const;

  const [amounts, pair] = await Promise.all([
    client.readContract({ address: router, abi: ROUTER_ABI, functionName: "getAmountsOut", args: [args.amountIn, [...path]] }).catch(
      (error: unknown) => {
        if (extractRevert(error)) {
          throw new PortError("no_liquidity", "There is no liquidity for this swap.");
        }
        throw error;
      },
    ),
    client.readContract({ address: factory, abi: FACTORY_ABI, functionName: "getPair", args: [args.tokenIn, args.tokenOut] }),
  ]);
  const amountOut = amounts[amounts.length - 1];
  if (amountOut === undefined || amountOut === 0n || pair === zeroAddress) {
    throw new PortError("no_liquidity", "There is no liquidity for this swap.");
  }

  const [token0, reserves] = await Promise.all([
    client.readContract({ address: pair, abi: PAIR_ABI, functionName: "token0" }),
    client.readContract({ address: pair, abi: PAIR_ABI, functionName: "getReserves" }),
  ]);
  const inIsToken0 = token0.toLowerCase() === args.tokenIn.toLowerCase();
  const [reserve0, reserve1] = reserves;
  const reserveIn = inIsToken0 ? reserve0 : reserve1;
  const reserveOut = inIsToken0 ? reserve1 : reserve0;
  const priceImpactBps = priceImpactBpsFor(args.amountIn, reserveIn);

  return {
    tokenIn: args.tokenIn,
    tokenOut: args.tokenOut,
    amountIn: args.amountIn,
    amountOut,
    minOut: minOutFor(amountOut, slippageBps),
    slippageBps,
    feeBps: 30,
    priceImpactBps,
    thinLiquidity: priceImpactBps > QIEDEX.thinLiquidityImpactBps,
    reserveIn,
    reserveOut,
    pair,
  };
}

export function toSwapQuote(quote: SwapQuoteResult): SwapQuote {
  return {
    amountInAtomic: quote.amountIn.toString(),
    amountOutAtomic: quote.amountOut.toString(),
    minOutAtomic: quote.minOut.toString(),
    feeBps: quote.feeBps,
    priceImpactBps: quote.priceImpactBps,
    thinLiquidity: quote.thinLiquidity,
    slippageBps: quote.slippageBps,
  };
}

export { minOutFor };

export function buildRouterSwap(args: {
  owner: Address;
  tokenIn: Address;
  tokenOut: Address;
  amountIn: bigint;
  minOut: bigint;
  deadline?: bigint;
}): TxRequest {
  const deadline = args.deadline ?? BigInt(Math.floor(Date.now() / 1000) + SWAP_DEADLINE_SECONDS);
  const usesQusdc = args.tokenIn.toLowerCase() === TOKENS.QUSDC.address.toLowerCase();
  const router = getProfile().dex.router;
  return {
    to: router,
    data: encodeFunctionData({
      abi: ROUTER_ABI,
      functionName: "swapExactTokensForTokens",
      args: [args.amountIn, args.minOut, [args.tokenIn, args.tokenOut], args.owner, deadline],
    }),
    summary: {
      title: "Swap tokens",
      lines: [
        { label: "Swap", value: `${usesQusdc ? formatQusdc(args.amountIn) : args.amountIn.toString()} ${usesQusdc ? "QUSDC" : shortAddress(args.tokenIn)}` },
        { label: "To", value: args.tokenOut.toLowerCase() === TOKENS.WQIE.address.toLowerCase() ? "WQIE, wrapped QIE" : shortAddress(args.tokenOut) },
        { label: "At least", value: `${formatWqie(args.minOut)} WQIE` },
        { label: "Proceeds go to", value: shortAddress(args.owner) },
        { label: "Network", value: `QIE ${getProfile().chainId}` },
      ],
    },
  };
}

export type QieIdResult =
  | { status: "not_available"; reason: string }
  | { status: "invalid_name"; reason: string }
  | { status: "resolved"; name: string; address: Address | null; registered: boolean };

const QIE_NAME_PATTERN = /^[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)*\.qie$/;

export async function resolveQieId(client: QiePublicClient, name: string): Promise<QieIdResult> {
  const proxy = getProfile().qieId.proxy;
  if (proxy === null) {
    return { status: "not_available", reason: getProfile().qieId.note };
  }
  const normalized = name.trim().toLowerCase();
  if (!QIE_NAME_PATTERN.test(normalized) || normalized.length > 128) {
    return { status: "invalid_name", reason: "A QIE ID looks like name.qie." };
  }
  try {
    const address = await client.readContract({
      address: proxy,
      abi: QIE_ID_ABI,
      functionName: "resolveCurrency",
      args: [normalized, "qie"],
    });
    const registered = address !== zeroAddress;
    return { status: "resolved", name: normalized, address: registered ? address : null, registered };
  } catch (error) {
    if (extractRevert(error)) {
      return { status: "resolved", name: normalized, address: null, registered: false };
    }
    throw error;
  }
}
