import { type Address, PortError, TOKENS, tryParseQusdc, ZERO_ADDRESS } from "@agei/shared";

export function officialToken(symbol: "QUSDC" | "WQIE"): Address {
  const address = TOKENS[symbol].address;
  if (address === ZERO_ADDRESS) {
    throw new PortError(
      "rpc_unavailable",
      `${symbol} is not deployed on the active network yet, so this step cannot run.`,
    );
  }
  return address;
}

export function parseAmount(value: string): bigint | null {
  const parsed = tryParseQusdc(value);
  return parsed === null || parsed <= 0n ? null : parsed;
}

export function amountIssue(path: string): { path: string; message: string } {
  return { path, message: "must be a QUSDC amount above 0 with at most 6 decimals" };
}

export function entry(raw: bigint, formatted: string): { raw: string; formatted: string } {
  return { raw: raw.toString(), formatted };
}
