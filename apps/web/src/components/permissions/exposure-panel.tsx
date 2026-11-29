import type { ReactNode } from "react";
import { Amount } from "@/components/feedback/amount";

export type ExposurePanelProps = {
  qusdcBalance: bigint;
  qieBalance: bigint;
  allowance: bigint;
  agentsCanSpend: bigint;
  gateNote: string;
};

function Tile({ label, hint, children }: { label: string; hint: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-card border border-hairline bg-surface-raised p-4">
      <p className="mono-label">{label}</p>
      {children}
      <p className="text-control text-ink-3">{hint}</p>
    </div>
  );
}

export function ExposurePanel({ qusdcBalance, qieBalance, allowance, agentsCanSpend, gateNote }: ExposurePanelProps) {
  return (
    <section aria-labelledby="exposure-heading" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="exposure-heading" className="font-serif text-heading font-normal tracking-[-0.02em]">
          Your exposure
        </h2>
        <p className="text-body text-ink-2">
          The most that can leave your wallet through agents, read from the chain a moment ago.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="QUSDC in your wallet" hint="What you hold right now.">
          <Amount atomic={qusdcBalance} size="lg" />
        </Tile>
        <Tile label="Approved for the Gate" hint={gateNote}>
          <Amount atomic={allowance} size="lg" />
        </Tile>
        <Tile
          label="Agents can still spend"
          hint="The lowest of your approval, your balance and the budgets left in each active agent."
        >
          <Amount atomic={agentsCanSpend} size="lg" />
        </Tile>
        <Tile label="QIE for network fees" hint="Every confirmation in your wallet costs a small fee in QIE.">
          <Amount atomic={qieBalance} unit="QIE" size="lg" />
        </Tile>
      </div>
    </section>
  );
}
