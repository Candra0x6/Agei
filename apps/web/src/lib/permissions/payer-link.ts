import { type Address, isAddress, slugProblem, toAddress } from "@/lib/contracts";

export type PayerPrefill = { payee: Address; actionSlug: string; priceAtomic: bigint };

export type PayerQuery = { prefill: PayerPrefill | null; problem: string | null };

export type RawQuery = Record<string, string | string[] | undefined>;

export const PERMISSIONS_PATH = "/studio/permissions";

export function buildPayerPath(args: { payee: Address; actionSlug: string; priceAtomic: bigint }): string {
  const query = new URLSearchParams({
    payee: args.payee,
    action: args.actionSlug,
    price: args.priceAtomic.toString(),
  });
  return `${PERMISSIONS_PATH}?${query.toString()}`;
}

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parsePayerQuery(query: RawQuery): PayerQuery {
  const payee = firstValue(query.payee);
  const action = firstValue(query.action);
  const price = firstValue(query.price);
  if (payee === undefined && action === undefined && price === undefined) {
    return { prefill: null, problem: null };
  }
  const nothing = (field: string): PayerQuery => ({
    prefill: null,
    problem: `This payer link has a missing or malformed ${field}, so nothing was prefilled. Ask the publisher for a fresh link.`,
  });
  if (payee === undefined || !isAddress(payee)) {
    return nothing("payee address");
  }
  if (action === undefined || slugProblem(action) !== null) {
    return nothing("action name");
  }
  if (price === undefined || !/^\d{1,18}$/.test(price) || BigInt(price) <= 0n) {
    return nothing("price");
  }
  return {
    prefill: { payee: toAddress(payee), actionSlug: action, priceAtomic: BigInt(price) },
    problem: null,
  };
}
