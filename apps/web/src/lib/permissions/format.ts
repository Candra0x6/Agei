const MINUTE = 60;
const HOUR = 3600;
const DAY = 86400;

export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  if (seconds < MINUTE) {
    return `${seconds}s`;
  }
  const days = Math.floor(seconds / DAY);
  const hours = Math.floor((seconds % DAY) / HOUR);
  const minutes = Math.floor((seconds % HOUR) / MINUTE);
  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${minutes}m`;
}

export function secondsUntil(unixSeconds: number, nowMs: number): number {
  return unixSeconds - Math.floor(nowMs / 1000);
}

export function formatUtc(unixSeconds: number): string {
  return `${new Date(unixSeconds * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

export function formatUtcIso(iso: string): string {
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? iso : formatUtc(Math.floor(parsed / 1000));
}

export const PERIOD_OPTIONS = [
  { seconds: 3600, label: "1 hour" },
  { seconds: 86400, label: "1 day" },
  { seconds: 604800, label: "7 days" },
] as const;

export const EXPIRY_OPTIONS = [
  { seconds: 3600, label: "1 hour" },
  { seconds: 86400, label: "24 hours" },
  { seconds: 604800, label: "7 days" },
  { seconds: 2592000, label: "30 days" },
] as const;

export function periodLabel(seconds: number): string {
  const known = PERIOD_OPTIONS.find((option) => option.seconds === seconds);
  return known ? known.label : formatDuration(seconds);
}

export function perPeriodLabel(seconds: number): string {
  if (seconds === 3600) {
    return "per hour";
  }
  if (seconds === 86400) {
    return "per day";
  }
  return `per ${periodLabel(seconds)}`;
}

export function periodNoun(seconds: number): string {
  if (seconds === 3600) {
    return "hour";
  }
  if (seconds === 86400) {
    return "day";
  }
  if (seconds === 604800) {
    return "week";
  }
  return formatDuration(seconds);
}
