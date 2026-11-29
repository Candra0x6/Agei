import { DEFAULT_SLIPPAGE_BPS, MAX_NODE_SLIPPAGE_BPS, tryParseQusdc } from "@/lib/contracts";

export const EXAMPLE_QUOTE_AMOUNT_ATOMIC = 50_000n;

export type QuoteAmountSource = "literal" | "template" | "empty" | "invalid";

export type QuoteAmount = { atomic: bigint; source: QuoteAmountSource };

export function quoteAmountFor(amountIn: string): QuoteAmount {
  const trimmed = amountIn.trim();
  if (trimmed === "") {
    return { atomic: EXAMPLE_QUOTE_AMOUNT_ATOMIC, source: "empty" };
  }
  if (trimmed.includes("{{")) {
    return { atomic: EXAMPLE_QUOTE_AMOUNT_ATOMIC, source: "template" };
  }
  const parsed = tryParseQusdc(trimmed);
  if (parsed === null || parsed <= 0n) {
    return { atomic: EXAMPLE_QUOTE_AMOUNT_ATOMIC, source: "invalid" };
  }
  return { atomic: parsed, source: "literal" };
}

export function quoteNote(source: QuoteAmountSource): string | null {
  switch (source) {
    case "literal":
      return null;
    case "template":
      return "The amount arrives with each call, so this is an example for 0.05 QUSDC.";
    case "empty":
      return "No amount yet. Showing an example for 0.05 QUSDC.";
    case "invalid":
      return "That amount is not valid yet. Showing an example for 0.05 QUSDC.";
  }
}

export function slippageBpsOf(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_NODE_SLIPPAGE_BPS
    ? value
    : DEFAULT_SLIPPAGE_BPS;
}

export function percentFromBps(bps: number): string {
  return (bps / 100).toFixed(2);
}
