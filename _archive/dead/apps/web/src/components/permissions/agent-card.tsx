"use client";

import type { ReactNode } from "react";
import { type PolicyView, shortAddress } from "@/lib/contracts";
import { formatDuration, formatUtc, perPeriodLabel, secondsUntil } from "@/lib/permissions/format";
import { Amount } from "@/components/feedback/amount";
import { AddressLink } from "@/components/feedback/explorer-link";
import { StatusPill } from "@/components/feedback/status-pill";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useNow } from "./use-now";

export type AgentCardProps = {
  policy: PolicyView;
  blockedReason: string | null;
  onEdit: (policy: PolicyView) => void;
  onRevoke: (policy: PolicyView) => void;
};

function percentOf(part: bigint, whole: bigint): number {
  if (whole <= 0n) {
    return 0;
  }
  const clamped = part > whole ? whole : part;
  return Number((clamped * 10_000n) / whole) / 100;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="mono-label">{label}</dt>
      <dd className="m-0 min-w-0">{children}</dd>
    </div>
  );
}

export function AgentCard({ policy, blockedReason, onEdit, onRevoke }: AgentCardProps) {
  const now = useNow(1000);
  const nowSeconds = Math.floor(now / 1000);
  const active = policy.status === "active";
  const limit = BigInt(policy.policy.periodLimit);
  const remaining = BigInt(policy.remainingInWindow);
  const windowOpen = policy.windowEndsAt > nowSeconds;
  const headingId = `agent-${policy.delegate}`;

  const expiry =
    policy.policy.expiresAt === 0
      ? "Never expires"
      : policy.status === "expired"
        ? `Expired ${formatUtc(policy.policy.expiresAt)}`
        : `Expires in ${formatDuration(secondsUntil(policy.policy.expiresAt, now))}`;

  return (
    <article
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-card border border-hairline bg-surface-raised p-5"
    >
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 id={headingId} className="break-anywhere font-serif text-heading font-normal tracking-[-0.02em]">
            {policy.label}
          </h3>
          <AddressLink address={policy.delegate} label={shortAddress(policy.delegate)} copy />
        </div>
        <StatusPill status={policy.status} />
      </header>

      <dl className="grid gap-4 sm:grid-cols-3">
        <Fact label="Most per call">
          <Amount atomic={policy.policy.perTxLimit} size="sm" />
        </Fact>
        <Fact label="Most per period">
          <span className="flex flex-col gap-1">
            <Amount atomic={policy.policy.periodLimit} size="sm" />
            <span className="font-mono text-label tracking-normal text-ink-3">
              {perPeriodLabel(policy.policy.periodSeconds)}
            </span>
          </span>
        </Fact>
        <Fact label="Expiry">
          <span className="font-mono text-[12.5px] tracking-normal">{expiry}</span>
          {policy.policy.expiresAt !== 0 && active ? (
            <span className="mt-1 block font-mono text-label tracking-normal text-ink-3">
              {formatUtc(policy.policy.expiresAt)}
            </span>
          ) : null}
        </Fact>
      </dl>

      {active ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="mono-label">Budget left in this period</p>
            <p className="inline-flex items-baseline gap-2">
              <Amount atomic={remaining} size="sm" />
              <span className="font-mono text-label tracking-normal text-ink-3">of</span>
              <Amount atomic={limit} size="xs" muted />
            </p>
          </div>
          <Progress value={percentOf(remaining, limit)} label={`${policy.label} budget left in this period`} />
          <p className="font-mono text-label tracking-normal text-ink-3">
            {windowOpen
              ? `Period resets in ${formatDuration(secondsUntil(policy.windowEndsAt, now))}`
              : "No period running yet. The full budget is available."}
          </p>
        </div>
      ) : (
        <p className="text-control text-ink-2">
          {policy.status === "revoked"
            ? "This permission was revoked, so the agent cannot spend. Create a new permission to let an agent spend again."
            : "This permission expired, so the agent cannot spend. Edit it with a new expiry to bring it back."}
        </p>
      )}

      <div className="flex flex-col gap-1">
        <p className="mono-label">Recipients allowed</p>
        {policy.payees.length === 0 ? (
          <p className="text-control text-ink-2">
            {policy.policy.payeeAllowlistOn ? "Nobody yet. The agent cannot pay anyone." : "Any recipient"}
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {policy.payees.map((payee) => (
              <li key={payee}>
                <AddressLink address={payee} copy />
              </li>
            ))}
          </ul>
        )}
      </div>

      {policy.status !== "revoked" ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
          <Button variant="outline" onClick={() => onEdit(policy)} disabled={blockedReason !== null}>
            Edit limits
          </Button>
          {active ? (
            <Button variant="destructive" onClick={() => onRevoke(policy)} disabled={blockedReason !== null}>
              Revoke
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
