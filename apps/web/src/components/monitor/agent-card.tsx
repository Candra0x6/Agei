"use client";

import { motion } from "motion/react";
import { useId, useState } from "react";
import { ChevronDown, Plus, RotateCw, Timer } from "lucide-react";
import { type Address, type Agent, shortAddress } from "@/lib/contracts";
import { useAgentPermissions } from "@/lib/queries";
import { Banner } from "@/components/feedback/banner";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { StatusPill } from "@/components/feedback/status-pill";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { CountUp } from "./count-up";
import { amountDecimals, atomicToNumber, formatAmountShort, formatLeft, initialsOf, periodNoun } from "./format";
import { agentPill, isRevokeUnfinished, spendRatio } from "./monitor-model";
import { PermissionsPanel } from "./permissions-panel";
import { SpendBar, type SpendBarState } from "./spend-bar";

const EASE = [0.2, 0.7, 0.2, 1] as const;

export type AgentCardProps = {
  agent: Agent;
  owner: Address;
  nowMs: number;
  index: number;
  onEdit: () => void;
  onRevoke: () => void;
};

export function AgentCard({ agent, owner, nowMs, index, onEdit, onRevoke }: AgentCardProps) {
  const panelId = useId();
  const [expanded, setExpanded] = useState(false);
  const permissions = useAgentPermissions(agent.id);
  const pill = agentPill(agent);
  const dormant = agent.status === "revoked" || agent.status === "expired";
  const pendingChain = agent.status === "pending_chain";
  const unfinished = isRevokeUnfinished(agent);
  const limit = BigInt(agent.grant.periodLimit);
  const spent = permissions.data === undefined ? 0n : BigInt(permissions.data.spentAtomic);
  const remaining = permissions.data === undefined ? limit : BigInt(permissions.data.remainingInWindowAtomic);
  const ratio = spendRatio(spent, limit);
  const barState: SpendBarState = dormant || pendingChain ? "muted" : remaining === 0n ? "full" : "active";
  const secondsLeft = agent.grant.expiresAt - Math.floor(nowMs / 1000);
  const timeLabel =
    agent.status === "revoked"
      ? "No spending"
      : agent.status === "expired"
        ? "Expired"
        : agent.grant.expiresAt === 0
          ? "No expiry"
          : formatLeft(secondsLeft);
  const limitText = formatAmountShort(limit);
  const open = permissions.data?.openApprovals ?? 0;

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 16, rotate: -1.4 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ duration: 0.5, ease: EASE, delay: Math.min(index, 5) * 0.08 }}
      style={dormant || pendingChain ? { borderStyle: "dashed" } : undefined}
      className={cn(
        "paper-card flex flex-col gap-5 self-start p-6",
        dormant || pendingChain ? "paper-card--sunken" : "paper-card--ornate paper-lift",
      )}
    >
      <span key={`${agent.status}:${spent}`} aria-hidden="true" className="paper-sweep" />
      {agent.status === "revoked" ? (
        <span aria-hidden="true" data-stamp className="paper-seal" style={{ right: 20, bottom: 14, width: 44, height: 44 }} />
      ) : null}
      <header className="relative z-[2] flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className={cn(
              "inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-hairline-strong bg-[color:var(--ln-paper-raised)] font-serif text-[17px] transition-colors duration-300",
              dormant ? "text-ink-3" : "text-[color:var(--ln-gold-ink)]",
            )}
          >
            {initialsOf(agent.label)}
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-semibold leading-5 text-ink">{agent.label}</h3>
            <p className="truncate font-mono text-[11px] leading-4 text-ink-3">
              {shortAddress(agent.delegateAddress)}
              <span className="ml-2">{agent.delegateMode === "managed" ? "Managed key" : "Own key"}</span>
            </p>
          </div>
        </div>
        <StatusPill status={pill.status} label={pill.label} />
      </header>

      {pendingChain ? (
        <div className="relative z-[2] flex flex-col gap-3">
          <p className="text-body text-ink-2">
            The permission is saved but not active yet. Sign it in your wallet to turn it on. Until then{" "}
            {agent.label} cannot spend anything.
          </p>
          <div>
            <Button size="sm" onClick={onEdit}>
              Sign permissions
            </Button>
          </div>
        </div>
      ) : permissions.isError ? (
        <ErrorState
          compact
          error={permissions.error}
          onRetry={() => void permissions.refetch()}
          retrying={permissions.isFetching}
          className="relative z-[2]"
        />
      ) : (
        <div className="relative z-[2] flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            {permissions.data === undefined ? (
              <Skeleton className="h-11 w-28" />
            ) : (
              <CountUp
                value={atomicToNumber(spent)}
                decimals={Math.min(3, amountDecimals(spent))}
                className={cn("serif-number text-[40px] leading-[44px]", dormant && "text-ink-3")}
              />
            )}
            <span className="serif-number text-[22px] leading-7 text-ink-3">/ {limitText}</span>
            <span className="font-mono text-[11px] uppercase leading-4 text-ink-3">
              QUSDC · {periodNoun(agent.grant.periodSeconds)}
            </span>
          </div>
          <SpendBar
            ratio={ratio}
            state={barState}
            label={`${agent.label} spent ${formatAmountShort(spent)} of ${limitText} QUSDC`}
          />
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-[12px] leading-4 text-ink-2">
            <span className="inline-flex items-center gap-1.5">
              <Timer aria-hidden="true" className="size-3.5" />
              {timeLabel}
            </span>
            <span>{formatAmountShort(agent.grant.perTxLimit)} / call</span>
          </div>
          {open > 0 ? (
            <p className="inline-flex w-fit items-center gap-1.5 rounded-pill border border-ink px-2.5 py-1 font-mono text-label leading-4 text-ink">
              <i aria-hidden="true" className="size-1 rounded-full bg-ink" />
              {open} {open === 1 ? "approval" : "approvals"} waiting
            </p>
          ) : null}
        </div>
      )}

      {unfinished ? (
        <Banner
          tone="warning"
          title="Key revoked."
          className="relative z-[2]"
          action={
            <Button size="sm" leading={<RotateCw aria-hidden="true" />} onClick={onRevoke}>
              Retry
            </Button>
          }
        >
          The on-chain permission is still active until you confirm.
        </Banner>
      ) : null}

      {pendingChain || permissions.isError ? null : (
        <div className="relative z-[2] mt-auto flex flex-col gap-4">
          <div>
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={expanded}
              aria-controls={panelId}
              disabled={permissions.data === undefined}
              trailing={
                <ChevronDown
                  aria-hidden="true"
                  className={cn("transition-transform duration-200 motion-reduce:transition-none", expanded && "rotate-180")}
                />
              }
              onClick={() => setExpanded((current) => !current)}
            >
              Permissions
            </Button>
          </div>
          {expanded && permissions.data ? (
            <PermissionsPanel
              id={panelId}
              agent={agent}
              owner={owner}
              permissions={permissions.data}
              nowMs={nowMs}
              onEdit={onEdit}
              onRevoke={onRevoke}
            />
          ) : null}
        </div>
      )}
    </motion.article>
  );
}

export function AddAgentCard({ index, onAdd }: { index: number; onAdd: () => void }) {
  return (
    <motion.button
      type="button"
      onClick={onAdd}
      initial={{ opacity: 0, y: 16, rotate: -1.4 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ duration: 0.5, ease: EASE, delay: Math.min(index, 5) * 0.08 }}
      className="group flex min-h-[200px] flex-col items-center justify-center gap-3 self-stretch rounded-card border border-dashed border-hairline-strong bg-transparent p-5 text-ink-2 transition-colors duration-200 hover:border-ink hover:text-ink"
    >
      <span
        aria-hidden="true"
        className="inline-flex size-10 items-center justify-center rounded-full border border-current transition-colors duration-200 group-hover:bg-ink group-hover:text-pill-ink"
      >
        <Plus className="size-4" />
      </span>
      <span className="font-mono text-[11px] uppercase leading-4">Add agent</span>
    </motion.button>
  );
}
