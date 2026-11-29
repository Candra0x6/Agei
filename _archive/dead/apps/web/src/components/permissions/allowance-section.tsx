import { formatQusdc } from "@/lib/contracts";
import { Amount } from "@/components/feedback/amount";
import { Button } from "@/components/ui/button";
import { RECOMMENDED_ALLOWANCE } from "@/lib/permissions/policy-form";

export type AllowanceSectionProps = {
  allowance: bigint;
  blockedReason: string | null;
  onApprove: () => void;
  onRemove: () => void;
};

export function AllowanceSection({ allowance, blockedReason, onApprove, onRemove }: AllowanceSectionProps) {
  const approved = allowance > 0n;
  return (
    <section
      aria-labelledby="allowance-heading"
      className="flex flex-col gap-4 rounded-card border border-hairline bg-surface-raised p-5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 flex-col gap-2">
        <h2 id="allowance-heading" className="font-serif text-heading font-normal tracking-[-0.02em]">
          Spending approval
        </h2>
        <p className="max-w-[560px] text-body text-ink-2">
          {approved
            ? "The QIE Agent Gate may move up to this much QUSDC from your wallet. Each agent below is held to its own, smaller limits."
            : "Nothing is approved yet. Agents cannot pay until you approve a cap. A cap of 0.50 QUSDC is recommended to start, and there is no unlimited option."}
        </p>
        {blockedReason ? <p className="text-control font-semibold text-ink-2">{blockedReason}</p> : null}
      </div>
      <div className="flex shrink-0 flex-col items-start gap-3 sm:items-end">
        <Amount atomic={allowance} size="lg" />
        <div className="flex flex-wrap gap-2">
          <Button onClick={onApprove} disabled={blockedReason !== null}>
            {approved ? "Change approval" : "Approve spending"}
          </Button>
          {approved ? (
            <Button variant="destructive" onClick={onRemove} disabled={blockedReason !== null}>
              Remove allowance
            </Button>
          ) : null}
        </div>
        {!approved ? (
          <p className="font-mono text-label tracking-normal text-ink-3">
            recommended cap {formatQusdc(RECOMMENDED_ALLOWANCE)} QUSDC
          </p>
        ) : null}
      </div>
    </section>
  );
}
