import { formatQusdc } from "@/lib/contracts";
import { formatDuration } from "@/lib/permissions/format";

export { periodNoun } from "@/lib/permissions/format";

const CLOCK = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

const CLOCK_SHORT = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatAmountShort(atomic: bigint | string): string {
  const [whole = "0", fraction = ""] = formatQusdc(atomic).split(".");
  const trimmed = fraction.replace(/0+$/, "").padEnd(2, "0");
  return `${whole}.${trimmed}`;
}

export function amountDecimals(atomic: bigint): number {
  const [, fraction = ""] = formatQusdc(atomic).split(".");
  return Math.max(2, fraction.replace(/0+$/, "").length);
}

export function atomicToNumber(atomic: bigint): number {
  return Number(atomic) / 1_000_000;
}

export function formatClock(milliseconds: number): string {
  return CLOCK.format(milliseconds);
}

export function formatClockShort(milliseconds: number): string {
  return CLOCK_SHORT.format(milliseconds);
}

export function formatLeft(secondsLeft: number): string {
  return secondsLeft > 0 ? `${formatDuration(secondsLeft)} left` : "Expired";
}

export function initialsOf(label: string): string {
  const words = label.trim().split(/\s+/).filter((word) => word !== "");
  const first = words[0]?.[0] ?? "A";
  const second = words[1]?.[0] ?? "";
  return `${first}${second}`.toUpperCase();
}
