"use client";

import { describeError, type PolicyView, PortError } from "@/lib/contracts";
import { Banner } from "@/components/feedback/banner";
import { EmptyState } from "@/components/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { AgentCard } from "./agent-card";

export type AgentsSectionProps = {
  policies: readonly PolicyView[];
  allowance: bigint;
  qusdcBalance: bigint;
  blockedReason: string | null;
  onCreate: () => void;
  onEdit: (policy: PolicyView) => void;
  onRevoke: (policy: PolicyView) => void;
  onRevokeAll: (active: readonly PolicyView[]) => void;
  onApprove: () => void;
};

const STATUS_ORDER: Record<PolicyView["status"], number> = { active: 0, expired: 1, revoked: 2 };

export function AgentsSection({
  policies,
  allowance,
  qusdcBalance,
  blockedReason,
  onCreate,
  onEdit,
  onRevoke,
  onRevokeAll,
  onApprove,
}: AgentsSectionProps) {
  const sorted = [...policies].sort((left, right) => STATUS_ORDER[left.status] - STATUS_ORDER[right.status]);
  const active = sorted.filter((policy) => policy.status === "active");
  const noAllowance = describeError(new PortError("no_allowance", ""));
  const noBalance = describeError(new PortError("insufficient_balance", ""));

  return (
    <section aria-labelledby="agents-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="agents-heading" className="font-serif text-heading font-normal tracking-[-0.02em]">
            Agents
          </h2>
          <p className="max-w-[560px] text-body text-ink-2">
            Each agent has its own key and its own limits. An agent can never spend more than you approved above.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {active.length > 0 ? (
            <Button variant="destructive" onClick={() => onRevokeAll(active)} disabled={blockedReason !== null}>
              Revoke all
            </Button>
          ) : null}
          <Button onClick={onCreate} disabled={blockedReason !== null}>
            Create agent permission
          </Button>
        </div>
      </div>

      {active.length > 0 && allowance === 0n ? (
        <Banner
          tone="warning"
          title={noAllowance.title}
          action={
            <Button size="sm" onClick={onApprove} disabled={blockedReason !== null}>
              Approve spending
            </Button>
          }
        >
          {noAllowance.message} Your active agents will be refused until you approve spending.
        </Banner>
      ) : null}
      {active.length > 0 && qusdcBalance === 0n ? (
        <Banner tone="warning" title={noBalance.title}>
          {noBalance.message} Active agents will be refused until the wallet holds QUSDC.
        </Banner>
      ) : null}

      {sorted.length === 0 ? (
        <EmptyState
          headingLevel={3}
          title="No agents yet"
          description="Create an agent permission to let an AI agent pay for actions from your wallet, within limits you choose. Nothing is spent until an agent actually calls a paid action."
          action={
            <Button onClick={onCreate} disabled={blockedReason !== null}>
              Create agent permission
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {sorted.map((policy) => (
            <li key={`${policy.delegate}-${policy.token}`} className="min-w-0">
              <AgentCard policy={policy} blockedReason={blockedReason} onEdit={onEdit} onRevoke={onRevoke} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
