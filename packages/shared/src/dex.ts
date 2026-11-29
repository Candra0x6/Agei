import { DEFAULT_SLIPPAGE_BPS, QIEDEX } from "./constants";
import type { SwapQuote } from "./agents";

export function amountOutFor(amountIn: bigint, reserveIn: bigint, reserveOut: bigint): bigint {
  if (amountIn <= 0n || reserveIn <= 0n || reserveOut <= 0n) {
    return 0n;
  }
  const net = amountIn * 997n;
  return (net * reserveOut) / (reserveIn * 1000n + net);
}

export function minOutFor(amountOut: bigint, slippageBps: number): bigint {
  return (amountOut * BigInt(10_000 - slippageBps)) / 10_000n;
}

export function priceImpactBpsFor(amountIn: bigint, reserveIn: bigint): number {
  const net = (amountIn * 997n) / 1000n;
  const scaled = (net * 1_000_000n) / (reserveIn + net);
  return Number(scaled) / 100;
}

export function quoteQusdcToWqie(amountInAtomic: bigint, slippageBps: number = DEFAULT_SLIPPAGE_BPS): SwapQuote {
  const amountOut = amountOutFor(amountInAtomic, QIEDEX.reserveQusdc, QIEDEX.reserveWqie);
  const priceImpactBps = priceImpactBpsFor(amountInAtomic, QIEDEX.reserveQusdc);
  return {
    amountInAtomic: amountInAtomic.toString(),
    amountOutAtomic: amountOut.toString(),
    minOutAtomic: minOutFor(amountOut, slippageBps).toString(),
    feeBps: 30,
    priceImpactBps,
    thinLiquidity: priceImpactBps > QIEDEX.thinLiquidityImpactBps,
    slippageBps,
  };
}
