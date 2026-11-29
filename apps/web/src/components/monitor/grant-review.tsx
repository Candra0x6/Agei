"use client";

import { ShieldCheck } from "lucide-react";
import type { DescribedError, TxSummary } from "@/lib/contracts";
import type { GrantFormValues } from "@/lib/permissions/grant-form";
import { Banner } from "@/components/feedback/banner";
import { WalletActionSummary } from "@/components/permissions/wallet-action";
import { AllowanceNote, type AllowanceView } from "./grant-fields";

export type GrantReviewProps = {
  summary: TxSummary;
  values: GrantFormValues;
  allowance: AllowanceView;
  extraTransactions: number;
  failure: DescribedError | null;
};

export function GrantReview({ summary, values, allowance, extraTransactions, failure }: GrantReviewProps) {
  return (
    <div className="flex flex-col gap-4">
      <WalletActionSummary summary={summary} eyebrow="Review before you sign" />
      <p className="flex items-start gap-2 text-control text-ink-2">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>
          Next your wallet asks you to confirm one transaction that sets these limits on the Gate. Your QUSDC stays in
          your wallet. The Gate can move it only inside these limits, and you can revoke them at any time.
        </span>
      </p>
      {extraTransactions > 0 ? (
        <Banner tone="info" title="Removals need their own confirmations">
          Taking a recipient or an output asset away is a separate transaction each, so you will confirm{" "}
          {extraTransactions + 1} in total.
        </Banner>
      ) : null}
      {values.templates.includes("transfer") && values.recipients.length === 0 ? (
        <Banner tone="warning" title="No recipient allowlist">
          With no recipients listed, this agent could pay any address, up to its caps. Go back and add the addresses it
          should be limited to.
        </Banner>
      ) : null}
      <AllowanceNote values={values} allowance={allowance} />
      {failure ? (
        <Banner tone="error" title={failure.title}>
          <p>{failure.message}</p>
          {failure.hint ? <p>{failure.hint}</p> : null}
        </Banner>
      ) : null}
    </div>
  );
}
