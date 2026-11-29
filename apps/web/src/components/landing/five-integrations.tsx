import type { LucideIcon } from "lucide-react";
import { ArrowLeftRight, CircleDollarSign, Globe, IdCard, Wallet } from "lucide-react";
import { Deco, Tiny } from "./art";
import { LandingSection } from "./landing-section";
import { NodesStory } from "./motion/nodes-story";

type IntegrationCard = {
  title: string;
  chip: string;
  Icon: LucideIcon;
};

const INTEGRATIONS: readonly IntegrationCard[] = [
  { title: "QIE Wallet", chip: "balances", Icon: Wallet },
  { title: "QUSDC", chip: "transfer", Icon: CircleDollarSign },
  { title: "QIEDEX", chip: "swap", Icon: ArrowLeftRight },
  { title: "QIE ID", chip: ".qie names", Icon: IdCard },
  { title: "HTTP and x402", chip: "paid APIs", Icon: Globe },
];

const COMING_SOON: readonly string[] = ["QIELend", "QIE Oracle", "QIE Bridge", "QIEDEX Staking", "Payment APIs", "Banking APIs"];

export function FiveIntegrations() {
  return (
    <LandingSection
      id="integrations"
      className="ln-nodes-sec"
      decor={
        <>
          <Deco art="nodes" speed={36} float={10} delay={-2} />
          <Tiny art="coin" width={96} rotate={-8} position={{ right: "5%", top: "74px" }} depth={16} speed={22} />
        </>
      }
      eyebrow="// FIVE INTEGRATIONS"
      title="Five integrations, native to QIE."
      line="Connect once. Build with all of them."
    >
      <NodesStory>
        <div className="ln-nodes-track">
          <ul className="ln-nodes">
            {INTEGRATIONS.map(({ title, chip, Icon }) => (
              <li key={title} className="ln-node-card" data-reveal-flow>
                <span className="ln-node-icon" aria-hidden="true">
                  <span className="ln-node-ring" />
                  <Icon strokeWidth={1.5} />
                </span>
                <h3 className="ln-node-title">{title}</h3>
                <span className="ln-chip ln-chip-line">{chip}</span>
              </li>
            ))}
          </ul>
          <svg className="ln-nodes-wires" aria-hidden="true" focusable="false">
            <path className="ln-wire-base" />
            <path className="ln-wire-ink" pathLength={1} />
          </svg>
          <span className="ln-nodes-coin" aria-hidden="true" />
        </div>
      </NodesStory>
      <div className="ln-soon" data-reveal-flow>
        <p className="ln-soon-label">{"// COMING SOON"}</p>
        <ul className="ln-soon-list" aria-label="Not available yet">
          {COMING_SOON.map((name) => (
            <li key={name} className="ln-soon-chip">
              {name}
            </li>
          ))}
        </ul>
      </div>
    </LandingSection>
  );
}
