import type { ComponentProps, ReactNode } from "react";
import {
  Ban,
  Check,
  CircleAlert,
  CircleDashed,
  Clock,
  FlaskConical,
  Hourglass,
  Minus,
  Pause,
  X,
} from "lucide-react";
import type { ApprovalStatus } from "@/lib/contracts";
import { cn } from "@/lib/utils/cn";

export type Status =
  | "draft"
  | "published"
  | "paused"
  | "succeeded"
  | "failed"
  | "pending"
  | "simulated"
  | "revoked"
  | "expired"
  | "active"
  | "running"
  | "skipped"
  | "connected"
  | "needs_action"
  | "not_connected"
  | "pending_approval"
  | "executed"
  | "rejected";

type StatusSpec = {
  label: string;
  className: string;
  icon: ReactNode;
};

const ICON = "size-3 shrink-0";

const SPECS: Record<Status, StatusSpec> = {
  draft: {
    label: "Draft",
    className: "border border-line text-line",
    icon: <CircleDashed aria-hidden="true" className={ICON} />,
  },
  published: {
    label: "Published",
    className: "border border-ink bg-ink text-pill-ink",
    icon: <i aria-hidden="true" className="size-1 shrink-0 rounded-full bg-pill-ink" />,
  },
  paused: {
    label: "Paused",
    className: "border border-dashed border-line text-line",
    icon: <Pause aria-hidden="true" className={ICON} />,
  },
  succeeded: {
    label: "Succeeded",
    className: "border border-ok/40 bg-ok-wash text-ok",
    icon: <Check aria-hidden="true" className={ICON} strokeWidth={3} />,
  },
  failed: {
    label: "Failed",
    className: "border border-bad/40 bg-bad-wash text-bad",
    icon: <X aria-hidden="true" className={ICON} strokeWidth={3} />,
  },
  pending: {
    label: "Pending",
    className: "border border-line text-line",
    icon: <Clock aria-hidden="true" className={ICON} />,
  },
  simulated: {
    label: "Simulated",
    className: "border border-dashed border-line text-line",
    icon: <FlaskConical aria-hidden="true" className={ICON} />,
  },
  revoked: {
    label: "Revoked",
    className: "border border-hairline-strong bg-surface-sunken text-ink-2",
    icon: <Ban aria-hidden="true" className={ICON} />,
  },
  expired: {
    label: "Expired",
    className: "border border-dashed border-hairline-strong text-ink-2",
    icon: <Hourglass aria-hidden="true" className={ICON} />,
  },
  active: {
    label: "Active",
    className: "border border-ink text-ink",
    icon: <i aria-hidden="true" className="size-1 shrink-0 rounded-full bg-ink" />,
  },
  running: {
    label: "Running",
    className: "border border-ink text-ink",
    icon: (
      <i
        aria-hidden="true"
        className="size-1.5 shrink-0 rounded-full bg-ink motion-safe:animate-skeleton"
      />
    ),
  },
  connected: {
    label: "Connected",
    className: "border border-ink bg-ink text-pill-ink",
    icon: <i aria-hidden="true" className="size-1 shrink-0 rounded-full bg-pill-ink" />,
  },
  needs_action: {
    label: "Needs action",
    className: "border border-dashed border-line text-line",
    icon: <CircleAlert aria-hidden="true" className={ICON} />,
  },
  not_connected: {
    label: "Not connected",
    className: "border border-line text-line",
    icon: <i aria-hidden="true" className="size-1 shrink-0 rounded-full border border-line" />,
  },
  pending_approval: {
    label: "Pending",
    className: "border border-ink text-ink",
    icon: <i aria-hidden="true" className="size-1 shrink-0 rounded-full bg-ink" />,
  },
  executed: {
    label: "Executed",
    className: "border border-ink bg-ink text-pill-ink",
    icon: <Check aria-hidden="true" className={ICON} strokeWidth={3} />,
  },
  rejected: {
    label: "Rejected",
    className: "border border-dashed border-line text-line",
    icon: <X aria-hidden="true" className={ICON} strokeWidth={3} />,
  },
  skipped: {
    label: "Skipped",
    className: "border border-dashed border-hairline-strong text-ink-3",
    icon: <Minus aria-hidden="true" className={ICON} />,
  },
};

export type IntegrationPillStatus = "connected" | "needs_action" | "not_connected";
export type ApprovalPillStatus = "pending_approval" | "executed" | "rejected" | "expired";

export const STATUS_LABELS: Record<Status, string> = Object.fromEntries(
  Object.entries(SPECS).map(([status, spec]) => [status, spec.label]),
) as Record<Status, string>;

export type StatusPillProps = Omit<ComponentProps<"span">, "children"> & {
  status: Status;
  label?: string;
};

export function StatusPill({ status, label, className, ...props }: StatusPillProps) {
  const spec = SPECS[status];
  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-pill px-2.5 font-mono text-label uppercase leading-none tracking-[0.04em]",
        spec.className,
        className,
      )}
      {...props}
    >
      {spec.icon}
      {label ?? spec.label}
    </span>
  );
}

export function approvalPillStatus(status: ApprovalStatus): Status {
  switch (status) {
    case "pending":
      return "pending_approval";
    case "executed":
      return "executed";
    case "rejected":
      return "rejected";
    case "expired":
      return "expired";
    case "failed":
      return "failed";
  }
}
