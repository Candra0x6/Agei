"use client";

import { AnimatePresence } from "motion/react";
import { useMemo, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useWallet } from "@/lib/hooks";
import { useApprovals } from "@/lib/queries";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton, SkeletonRegion } from "@/components/feedback/skeleton";
import { ApprovalCard } from "./approval-card";
import { groupApprovals } from "./monitor-model";
import { useTicker } from "./use-ticker";

export function ApprovalQueue() {
  const approvals = useApprovals("all");
  const wallet = useWallet();
  const nowMs = useTicker(1000);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set());

  const groups = useMemo(
    () => groupApprovals(approvals.data ?? [], nowMs, dismissed),
    [approvals.data, nowMs, dismissed],
  );
  const cards = [...groups.pending, ...groups.resolved];
  const blockedReason = wallet.wrongNetwork ? "Switch your wallet to QIE to approve." : null;

  function dismiss(id: string) {
    setDismissed((current) => new Set(current).add(id));
  }

  return (
    <section
      id="monitor-approvals"
      aria-labelledby="monitor-approvals-title"
      className="flex scroll-mt-[calc(var(--shell-nav-height)+16px)] flex-col gap-4"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="monitor-approvals-title" className="eyebrow">
          Approvals
        </h2>
        <span aria-live="polite" className="font-mono text-[11px] uppercase leading-4 text-ink-3">
          {groups.pending.length === 0 ? "None waiting" : `${groups.pending.length} waiting`}
        </span>
      </div>
      {approvals.isError ? (
        <ErrorState
          compact
          error={approvals.error}
          onRetry={() => void approvals.refetch()}
          retrying={approvals.isFetching}
        />
      ) : approvals.data === undefined ? (
        <SkeletonRegion label="Loading approvals">
          <Skeleton className="paper-card h-24" />
        </SkeletonRegion>
      ) : cards.length === 0 ? (
        <div className="paper-card paper-card--sunken flex items-center gap-4 px-5 py-6">
          <span
            aria-hidden="true"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-dashed border-hairline-strong text-ink-2"
          >
            <ShieldCheck className="size-4" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="font-serif text-heading font-normal tracking-[-0.02em] text-ink">Nothing is waiting for you.</p>
            <p className="text-control text-ink-2">When an agent asks for more than its cap, the request shows up here.</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <AnimatePresence initial={false}>
            {cards.map((approval, index) => (
              <ApprovalCard
                key={approval.id}
                approval={approval}
                nowMs={nowMs}
                index={index}
                blockedReason={blockedReason}
                onDismiss={dismiss}
              />
            ))}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
