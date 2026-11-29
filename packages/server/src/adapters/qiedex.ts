import {
  DEFAULT_SLIPPAGE_BPS,
  type ExecutionSpec,
  formatWqie,
  minOutFor,
  PortError,
  specWould,
  type WouldExecute,
} from "@agei/shared";
import { defineOperation, fail, type OpContext, type OpOutcome } from "../engine/operation";
import { amountIssue, entry, officialToken, parseAmount } from "./helpers";

async function quoteFor(ctx: OpContext, amountIn: bigint, slippageBps: number) {
  const quote = await ctx.ports.dex.quote({
    tokenIn: officialToken("QUSDC"),
    tokenOut: officialToken("WQIE"),
    amountIn,
  });
  if (quote.amountOut <= 0n) {
    throw new PortError("no_liquidity", "The QIEDEX pool cannot fill a swap of this size right now.");
  }
  return { ...quote, minOut: minOutFor(quote.amountOut, slippageBps) };
}

export const qiedexQuoteOperation = defineOperation({
  nodeType: "qiedex_quote",
  kind: "read",
  template: null,
  validate(config) {
    return parseAmount(config.amountIn) === null ? [amountIssue("amountIn")] : [];
  },
  summarize(config) {
    return `Quote ${config.amountIn} QUSDC to WQIE`;
  },
  async run(ctx, config) {
    const amountIn = parseAmount(config.amountIn);
    if (amountIn === null) {
      return fail("validation_failed", `"${config.amountIn}" is not a valid QUSDC amount.`);
    }
    const quote = await quoteFor(ctx, amountIn, DEFAULT_SLIPPAGE_BPS);
    const output = {
      amountOut: entry(quote.amountOut, formatWqie(quote.amountOut)),
      minOut: entry(quote.minOut, formatWqie(quote.minOut)),
      feeBps: 30,
      priceImpactBps: quote.priceImpactBps,
      thinLiquidity: quote.thinLiquidity,
    };
    return { ok: true, output, outputSummary: { ...output, note: "Quote only, nothing is swapped" } };
  },
});

export const qiedexSwapOperation = defineOperation({
  nodeType: "qiedex_swap",
  kind: "write",
  template: "swap",
  validate(config) {
    return parseAmount(config.amountIn) === null ? [amountIssue("amountIn")] : [];
  },
  summarize(config) {
    return `Swap ${config.amountIn} QUSDC to WQIE`;
  },
  async run(ctx, config): Promise<OpOutcome<unknown>> {
    const amountIn = parseAmount(config.amountIn);
    if (amountIn === null) {
      return fail("validation_failed", `"${config.amountIn}" is not a valid QUSDC amount.`);
    }
    const quote = await quoteFor(ctx, amountIn, config.slippageBps);
    const spec: ExecutionSpec = {
      template: "swap",
      token: officialToken("QUSDC"),
      assetOut: officialToken("WQIE"),
      amountInAtomic: amountIn,
      minOutAtomic: quote.minOut,
    };
    const executorContext = {
      ownerAddress: ctx.ownerAddress,
      agentId: ctx.agentId,
      executionId: ctx.executionId,
      nodeId: ctx.nodeId,
    };
    if (ctx.mode === "test") {
      const decision = ctx.agentId === null ? undefined : await ctx.ports.executor.simulate(spec, executorContext);
      const would: WouldExecute = {
        template: "swap",
        summary: specWould(spec),
        ...(decision ? { decision } : {}),
      };
      return {
        ok: true,
        simulated: true,
        output: {
          simulated: true,
          wouldExecute: would,
          status: "simulated",
          transaction: null,
          amountInAtomic: amountIn.toString(),
          amountOut: entry(quote.amountOut, formatWqie(quote.amountOut)),
        },
        outputSummary: {
          simulated: true,
          message: `${specWould(spec)}. Nothing was moved.`,
          priceImpactBps: quote.priceImpactBps,
          ...(decision ? { decision } : {}),
        },
      };
    }
    const outcome = await ctx.ports.executor.submit(spec, executorContext);
    if (outcome.status === "pending_approval") {
      return { ok: "pending_approval", approvalId: outcome.approvalId };
    }
    if (outcome.status === "rejected") {
      return fail(outcome.code, outcome.message);
    }
    const received = outcome.amountOutAtomic ?? 0n;
    return {
      ok: true,
      output: {
        status: "executed",
        transaction: outcome.transaction,
        amountInAtomic: amountIn.toString(),
        amountOut: entry(received, formatWqie(received)),
      },
    };
  },
});
