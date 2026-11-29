import { type Address, describeError, PortError, shortAddress } from "@/lib/contracts";
import { formatDuration, formatUtc, periodLabel, secondsUntil } from "@/lib/permissions/format";
import type { ValidPolicyForm } from "@/lib/permissions/policy-form";
import { Amount } from "@/components/feedback/amount";
import { Banner } from "@/components/feedback/banner";
import { AddressLink } from "@/components/feedback/explorer-link";
import type { ReactNode } from "react";

export type PolicyReviewProps = {
  agentAddress: Address;
  value: ValidPolicyForm;
  allowance: bigint;
  nowMs: number;
  transactionCount: number;
};

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-hairline py-2.5">
      <dt className="mono-label">{label}</dt>
      <dd className="m-0 min-w-0 text-right text-body">{children}</dd>
    </div>
  );
}

export function PolicyReview({ agentAddress, value, allowance, nowMs, transactionCount }: PolicyReviewProps) {
  const noAllowance = describeError(new PortError("no_allowance", ""));
  const expiresIn = formatDuration(secondsUntil(value.policy.expiresAt, nowMs));
  return (
    <div className="flex flex-col gap-4">
      <dl className="flex flex-col rounded-card border border-hairline-strong bg-surface px-4 py-1">
        <Row label="Agent name">{value.label}</Row>
        <Row label="Agent address">
          <AddressLink address={agentAddress} label={shortAddress(agentAddress)} copy />
        </Row>
        <Row label="Most per call">
          <Amount atomic={value.perCall} size="sm" />
        </Row>
        <Row label="Most per period">
          <Amount atomic={value.perPeriod} size="sm" />
          <span className="ml-2 font-mono text-label text-ink-3">every {periodLabel(value.policy.periodSeconds)}</span>
        </Row>
        <Row label="Expires">
          <span className="font-mono text-[12.5px] tracking-normal">{formatUtc(value.policy.expiresAt)}</span>
          <span className="ml-2 text-control text-ink-3">in {expiresIn}</span>
        </Row>
        <Row label="Recipients allowed">
          {value.payees.length === 0 ? (
            <span>Any recipient</span>
          ) : (
            <span className="flex flex-col items-end gap-1">
              {value.payees.map((payee) => (
                <AddressLink key={payee} address={payee} />
              ))}
            </span>
          )}
        </Row>
        <Row label="Your approval now">
          <Amount atomic={allowance} size="sm" />
        </Row>
        <Row label="Wallet confirmations">
          <span className="font-mono text-[12.5px] tracking-normal">{transactionCount}</span>
        </Row>
      </dl>
      {allowance === 0n ? (
        <Banner tone="warning" title={noAllowance.title}>
          {noAllowance.message} You can still create this permission, but the agent cannot pay until you approve
          spending.
        </Banner>
      ) : allowance < value.perPeriod ? (
        <Banner tone="info" title="Your approval is the lower ceiling">
          Your approval is lower than this period limit, so the agent is held to your approval until you raise it.
        </Banner>
      ) : null}
      {value.payees.length === 0 ? (
        <Banner tone="warning" title="No recipient allowlist">
          Without an allowlist this agent may pay any recipient, up to the limits above.
        </Banner>
      ) : null}
    </div>
  );
}
