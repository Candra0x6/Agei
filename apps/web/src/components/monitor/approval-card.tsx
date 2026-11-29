"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { Gauge, Timer, X } from "lucide-react";
import { type Approval, describeError, ERROR_COPY } from "@/lib/contracts";
import { useRejectApproval } from "@/lib/queries";
import { StatusPill, approvalPillStatus } from "@/components/feedback/status-pill";
import { TxLink } from "@/components/feedback/explorer-link";
import { toast } from "@/components/feedback/toast";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { ApprovalSignDialog } from "./approval-sign-dialog";
import { formatLeft } from "./format";
import { approvalReasonText, approvalSummaryText } from "./monitor-model";

const EASE = [0.2, 0.7, 0.2, 1] as const;

export type ApprovalCardProps = {
  approval: Approval;
  nowMs: number;
  index: number;
  blockedReason: string | null;
  onDismiss: (id: string) => void;
};

function ResolvedNote({ approval }: { approval: Approval }) {
  if (approval.status === "executed") {
    return (
      <p className="flex flex-wrap items-center gap-2 text-control text-ink-2">
        <span className="font-semibold text-ink">Executed.</span>
        {approval.txHash === null ? null : <TxLink hash={approval.txHash} copy />}
      </p>
    );
  }
  if (approval.status === "rejected") {
    return <p className="text-control text-ink-2">You rejected this request. Nothing was moved.</p>;
  }
  if (approval.status === "expired") {
    return (
      <p className="text-control text-ink-2">
        <span className="font-semibold text-ink">Expired.</span> {ERROR_COPY.approval_expired.hint}
      </p>
    );
  }
  const code = approval.errorCode ?? "internal_error";
  return (
    <p className="text-control text-ink-2">
      <span className="font-semibold text-ink">{ERROR_COPY[code].title}.</span> {ERROR_COPY[code].message} Nothing was executed.
    </p>
  );
}

export function ApprovalCard({ approval, nowMs, index, blockedReason, onDismiss }: ApprovalCardProps) {
  const reject = useRejectApproval();
  const [signing, setSigning] = useState(false);
  const pending = approval.status === "pending";
  const secondsLeft = Math.floor((Date.parse(approval.expiresAt) - nowMs) / 1000);
  const expired = pending && secondsLeft <= 0;
  const dormant = approval.status === "rejected" || approval.status === "expired";

  async function rejectRequest() {
    try {
      await reject.mutateAsync(approval.id);
      toast.success("Request rejected", { description: "Nothing was moved." });
    } catch (error) {
      const failure = describeError(error);
      toast.error(failure.title, { description: failure.message });
    }
  }

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 14, rotate: -1 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, ease: EASE, delay: Math.min(index, 4) * 0.06 }}
      style={dormant ? { borderStyle: "dashed" } : undefined}
      className={cn("paper-card flex flex-col gap-4 p-5", dormant ? "paper-card--sunken" : "paper-card--ornate")}
    >
      <header className="relative z-[2] flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold leading-5 text-ink">{approval.agentLabel}</p>
          <p className="truncate font-mono text-[12px] leading-4 text-ink-3">{approval.actionName}</p>
        </div>
        <StatusPill status={approvalPillStatus(approval.status)} />
      </header>

      <p className="relative z-[2] font-serif text-[22px] font-normal leading-[28px] tracking-[-0.02em] text-ink">
        {approvalSummaryText(approval)}
      </p>

      {pending ? (
        <div className="relative z-[2] flex flex-wrap items-center gap-2">
          <span className="inline-flex min-h-6 items-center gap-1.5 rounded-pill border border-dashed border-line px-2.5 py-1 font-mono text-label leading-4 text-line">
            <Gauge aria-hidden="true" className="size-3 shrink-0" />
            {approvalReasonText(approval)}
          </span>
          <span className="inline-flex min-h-6 items-center gap-1.5 rounded-pill border border-hairline-strong px-2.5 py-1 font-mono text-label leading-4 text-ink-2">
            <Timer aria-hidden="true" className="size-3 shrink-0" />
            {formatLeft(secondsLeft)}
          </span>
        </div>
      ) : (
        <div className="relative z-[2]">
          <ResolvedNote approval={approval} />
        </div>
      )}

      <div className="relative z-[2] mt-auto flex flex-wrap items-center gap-2">
        {pending ? (
          <>
            <Button
              variant="outline"
              size="sm"
              loading={reject.isPending}
              loadingLabel="Rejecting"
              onClick={() => void rejectRequest()}
            >
              Reject
            </Button>
            <Button
              size="sm"
              disabled={blockedReason !== null || expired}
              onClick={() => setSigning(true)}
              aria-describedby={blockedReason !== null ? `blocked-${approval.id}` : undefined}
            >
              Approve
            </Button>
            {blockedReason !== null ? (
              <span id={`blocked-${approval.id}`} className="text-control text-ink-2">
                {blockedReason}
              </span>
            ) : expired ? (
              <span className="text-control text-ink-2">This request expired and can no longer be approved.</span>
            ) : null}
          </>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            leading={<X aria-hidden="true" />}
            onClick={() => onDismiss(approval.id)}
          >
            Dismiss
          </Button>
        )}
      </div>
      <ApprovalSignDialog approval={approval} open={signing} onOpenChange={setSigning} />
    </motion.article>
  );
}
