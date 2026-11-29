import { TOKENS } from "./constants";
import { PortError } from "./errors";
import type { Address } from "./primitives";

export function tryParseUnits(value: string, decimals: number): bigint | null {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const whole = match[1] ?? "0";
  const fraction = match[2] ?? "";
  if (fraction.length > decimals) {
    return null;
  }
  return BigInt(whole + fraction.padEnd(decimals, "0"));
}

export function formatUnitsFixed(atomic: bigint, decimals: number, fractionDigits: number): string {
  const negative = atomic < 0n;
  const absolute = negative ? -atomic : atomic;
  const scale = 10n ** BigInt(decimals);
  const whole = absolute / scale;
  const remainder = (absolute % scale).toString().padStart(decimals, "0");
  const fraction = remainder.slice(0, fractionDigits).padEnd(fractionDigits, "0");
  const body = fractionDigits > 0 ? `${whole}.${fraction}` : `${whole}`;
  return negative ? `-${body}` : body;
}

export function tryParseQusdc(value: string): bigint | null {
  return tryParseUnits(value, TOKENS.QUSDC.decimals);
}

export function parseQusdc(value: string): bigint {
  const parsed = tryParseQusdc(value);
  if (parsed === null) {
    throw new PortError("validation_failed", `"${value}" is not a QUSDC amount with at most 6 decimals.`);
  }
  return parsed;
}

export function formatQusdc(atomic: bigint | string): string {
  return formatUnitsFixed(typeof atomic === "string" ? BigInt(atomic) : atomic, TOKENS.QUSDC.decimals, 6);
}

export function formatQie(wei: bigint | string): string {
  return formatUnitsFixed(typeof wei === "string" ? BigInt(wei) : wei, 18, 4);
}

export function formatWqie(wei: bigint | string): string {
  return formatUnitsFixed(typeof wei === "string" ? BigInt(wei) : wei, TOKENS.WQIE.decimals, 4);
}

export function shortAddress(address: Address | string, head = 6, tail = 4): string {
  if (address.length <= head + tail + 1) {
    return address;
  }
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

export function shortHash(hash: string): string {
  return shortAddress(hash, 10, 6);
}

export function formatBps(bps: number): string {
  const percent = bps / 100;
  const text = Number.isInteger(percent) ? percent.toFixed(1) : percent.toString();
  return `${text} percent`;
}

export function formatTokenAmount(atomic: bigint | string, symbol: "QUSDC" | "WQIE" | "QIE"): string {
  switch (symbol) {
    case "QUSDC":
      return `${formatQusdc(atomic)} QUSDC`;
    case "WQIE":
      return `${formatWqie(atomic)} WQIE`;
    case "QIE":
      return `${formatQie(atomic)} QIE`;
  }
}

export function trimDecimals(text: string, minimum = 2): string {
  const [whole = "0", fraction = ""] = text.split(".");
  let end = fraction.length;
  while (end > minimum && fraction.endsWith("0", end)) {
    end -= 1;
  }
  const kept = fraction.slice(0, end).padEnd(minimum, "0");
  return minimum === 0 && kept === "" ? whole : `${whole}.${kept}`;
}

export function formatQusdcCompact(atomic: bigint | string): string {
  return trimDecimals(formatQusdc(atomic));
}

export function formatWqieCompact(atomic: bigint | string): string {
  return trimDecimals(formatWqie(atomic));
}
