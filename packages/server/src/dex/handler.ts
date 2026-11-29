import { DEFAULT_SLIPPAGE_BPS, minOutFor, PortError, type SwapQuote, TOKENS, ZERO_ADDRESS } from "@agei/shared";
import { z } from "zod";
import { guarded, json, parseWith, rateLimit, readJson } from "../http";
import { getChainReader } from "../ports/chain";
import { onChain } from "../ports/chain-guard";

const MAX_UINT128 = (1n << 128n) - 1n;

const quoteBody = z.object({
  amountInAtomic: z.string().regex(/^\d{1,39}$/),
  slippageBps: z.number().int().min(0).max(1000).optional(),
});

export const dexQuoteHandler = guarded(async (request: Request) => {
  rateLimit(request, "dex-quote", 30, 60_000);
  const body = parseWith(quoteBody, await readJson(request, 2_000));
  const amountIn = BigInt(body.amountInAtomic);
  if (amountIn <= 0n || amountIn > MAX_UINT128) {
    throw new PortError("validation_failed", "The amount must be above zero.", { details: { field: "amountInAtomic" } });
  }
  const reader = getChainReader();
  if (reader === null || TOKENS.QUSDC.address === ZERO_ADDRESS || TOKENS.WQIE.address === ZERO_ADDRESS) {
    throw new PortError("rpc_unavailable", "Quotes are not available on this deployment yet.");
  }
  const slippageBps = body.slippageBps ?? DEFAULT_SLIPPAGE_BPS;
  const quote = await onChain(() =>
    reader.quoteSwap({ tokenIn: TOKENS.QUSDC.address, tokenOut: TOKENS.WQIE.address, amountIn }),
  );
  const result: SwapQuote = {
    amountInAtomic: amountIn.toString(),
    amountOutAtomic: quote.amountOut.toString(),
    minOutAtomic: minOutFor(quote.amountOut, slippageBps).toString(),
    feeBps: 30,
    priceImpactBps: quote.priceImpactBps,
    thinLiquidity: quote.thinLiquidity,
    slippageBps,
  };
  return json(result);
});
