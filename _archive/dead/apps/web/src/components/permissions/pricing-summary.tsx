import type { ReactNode } from "react";
import { formatQusdc } from "@/lib/contracts";
import { formatDuration, periodLabel } from "@/lib/permissions/format";
import type { GraphPricing } from "@/lib/permissions/pricing";
import { RECOMMENDED_ALLOWANCE, suggestedLimits } from "@/lib/permissions/policy-form";
import { Amount } from "@/components/feedback/amount";
import { AddressLink } from "@/components/feedback/explorer-link";

export type PaidPricing = Extract<GraphPricing, { kind: "paid" }>;

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-hairline py-2.5">
      <dt className="mono-label">{label}</dt>
      <dd className="m-0 min-w-0 text-right">{children}</dd>
    </div>
  );
}

export function PricingSummary({ pricing }: { pricing: PaidPricing }) {
  const suggested = suggestedLimits(pricing.amountAtomic);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-card border border-hairline bg-surface-raised p-5">
        <p className="mono-label">Price per call</p>
        <Amount atomic={pricing.amountAtomic} size="xl" />
        <p className="flex flex-wrap items-center gap-2 text-body text-ink-2">
          Paid to <AddressLink address={pricing.payTo} copy />
          {pricing.payToIsOwner ? <span className="text-control text-ink-3">(your wallet)</span> : null}
        </p>
        {pricing.description ? <p className="text-control text-ink-3">{pricing.description}</p> : null}
      </div>
      <div className="flex flex-col gap-1 rounded-card border border-hairline bg-surface-raised p-5">
        <h3 className="font-serif text-heading font-normal tracking-[-0.02em]">What a payer will be asked to authorize</h3>
        <p className="pb-2 text-body text-ink-2">
          These are starter numbers, small on purpose. The payer can change every one of them.
        </p>
        <dl className="flex flex-col">
          <Row label="Spending approval">
            <Amount atomic={RECOMMENDED_ALLOWANCE} size="sm" />
          </Row>
          <Row label="Most per call">
            <Amount atomic={suggested.perCall} size="sm" />
          </Row>
          <Row label="Most per day">
            <Amount atomic={suggested.perPeriod} size="sm" />
            <span className="ml-2 font-mono text-label text-ink-3">every {periodLabel(suggested.periodSeconds)}</span>
          </Row>
          <Row label="Permission lasts">
            <span className="font-mono text-[12.5px] tracking-normal">{formatDuration(suggested.expirySeconds)}</span>
          </Row>
          <Row label="Recipient allowlist">
            <AddressLink address={pricing.payTo} />
          </Row>
        </dl>
        <p className="pt-2 text-control text-ink-3">
          One call costs {formatQusdc(pricing.amountAtomic)} QUSDC, so the starter day limit fits three calls.
        </p>
      </div>
    </div>
  );
}
