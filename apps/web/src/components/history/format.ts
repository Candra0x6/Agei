import type { ExecutionCaller, ExecutionStatus, ExecutionSummary, PaymentRecord } from "@/lib/contracts";
import type { Status } from "@/components/feedback/status-pill";

const TIMESTAMP = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

export function formatTimestamp(iso: string): string {
  const milliseconds = Date.parse(iso);
  return Number.isNaN(milliseconds) ? iso : TIMESTAMP.format(milliseconds);
}

export function formatDuration(milliseconds: number): string {
  if (milliseconds < 1000) {
    return `${Math.round(milliseconds)} ms`;
  }
  return `${(milliseconds / 1000).toFixed(milliseconds < 10_000 ? 2 : 1)} s`;
}

export const CALLER_LABELS: Record<ExecutionCaller, string> = {
  test: "Test console",
  mcp: "MCP agent",
  rest: "REST client",
};

export const STATUS_OPTIONS: readonly { value: ExecutionStatus; label: string }[] = [
  { value: "succeeded", label: "Succeeded" },
  { value: "failed", label: "Failed" },
  { value: "payment_required", label: "Payment required" },
  { value: "settlement_pending", label: "Settling" },
];

export type PillView = { status: Status; label: string };

export function executionPill(status: ExecutionStatus): PillView {
  switch (status) {
    case "succeeded":
      return { status: "succeeded", label: "Succeeded" };
    case "failed":
      return { status: "failed", label: "Failed" };
    case "payment_required":
      return { status: "pending", label: "Payment required" };
    case "settlement_pending":
      return { status: "pending", label: "Settling" };
    case "pending_approval":
      return { status: "pending", label: "Awaiting approval" };
    case "rejected":
      return { status: "failed", label: "Rejected" };
  }
}

export function paymentPill(summary: ExecutionSummary): PillView | null {
  if (summary.paid) {
    return { status: "succeeded", label: "Settled" };
  }
  if (summary.status === "settlement_pending") {
    return { status: "pending", label: "Settling" };
  }
  if (summary.amountAtomic !== null) {
    return summary.caller === "test"
      ? { status: "simulated", label: "Simulated" }
      : { status: "failed", label: "Not charged" };
  }
  return null;
}

export function paymentRecordPill(status: PaymentRecord["status"]): PillView {
  switch (status) {
    case "settled":
      return { status: "succeeded", label: "Settled" };
    case "pending":
      return { status: "pending", label: "Settling" };
    case "failed":
      return { status: "failed", label: "Not settled" };
    case "simulated":
      return { status: "simulated", label: "Simulated" };
  }
}

export function toJson(value: unknown): string {
  return value === undefined ? "null" : JSON.stringify(value, null, 2);
}

export function containsRedaction(value: unknown): boolean {
  return value !== undefined && JSON.stringify(value).includes("«secret:");
}
