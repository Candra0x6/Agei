import type { LucideIcon } from "lucide-react";
import { ArrowLeftRight, CircleDollarSign, IdCard, Network, Receipt, Wallet } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export type Mark = {
  label: string;
  Icon: LucideIcon;
  tone: "sans" | "mono" | "serif";
};

export const MARKS: readonly Mark[] = [
  { label: "QIE Wallet", Icon: Wallet, tone: "sans" },
  { label: "QIEDEX", Icon: ArrowLeftRight, tone: "mono" },
  { label: "QIE ID", Icon: IdCard, tone: "serif" },
  { label: "MCP", Icon: Network, tone: "mono" },
  { label: "x402", Icon: Receipt, tone: "sans" },
  { label: "QUSDC", Icon: CircleDollarSign, tone: "serif" },
];

const PERIODS = [0, 1, 2, 3] as const;

export function PoweredMarquee() {
  return (
    <>
      <p className="ln-abs ln-powered">Powered by</p>
      <div className="ln-abs ln-marquee">
        <div className="ln-track">
          {PERIODS.map((period) => (
            <ul
              key={period}
              className="ln-period"
              aria-hidden={period === 0 ? undefined : true}
              aria-label={period === 0 ? "Powered by" : undefined}
            >
              {MARKS.map(({ label, Icon, tone }) => (
                <li key={label} className={cn("ln-mark", `ln-mark-${tone}`)}>
                  <Icon aria-hidden="true" strokeWidth={1.6} />
                  <span>{label}</span>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </>
  );
}
