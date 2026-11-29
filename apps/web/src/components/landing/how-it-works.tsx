import type { ReactNode } from "react";
import { Deco, Tiny } from "./art";
import { LandingSection } from "./landing-section";
import { HowStory } from "./motion/how-story";
import { ConnectDemo, DesignDemo, ExecuteDemo, RulesDemo } from "./step-demos";

type Step = {
  label: string;
  title: string;
  body: string;
  mock: ReactNode;
};

const STEPS: readonly Step[] = [
  {
    label: "Connect",
    title: "Connect your platforms",
    body: "Bring wallets, DeFi protocols, and financial APIs into one workspace.",
    mock: <ConnectDemo />,
  },
  {
    label: "Build",
    title: "Build your actions",
    body: "Combine swaps, transfers, payments, and financial services into custom workflows.",
    mock: <DesignDemo />,
  },
  {
    label: "Permit",
    title: "Set your permissions",
    body: "Define spending limits, transaction caps, and access rules.",
    mock: <RulesDemo />,
  },
  {
    label: "Execute",
    title: "Let your agent execute",
    body: "Connect through MCP and let your agent perform approved actions, powered by QIE and x402.",
    mock: <ExecuteDemo />,
  },
];

export function HowItWorks() {
  return (
    <LandingSection
      id="how"
      className="ln-how"
      decor={
        <>
          <Deco art="build" speed={44} float={12} />
          <Tiny art="seal" width={96} rotate={-12} position={{ left: "5%", top: "15%" }} depth={18} speed={30} />
          <Tiny art="coin" width={104} rotate={10} position={{ right: "6%", bottom: "6%" }} depth={12} speed={-26} delay={-3} />
        </>
      }
      eyebrow="// FROM IDEA TO ACTION"
      title="From your idea to autonomous action."
      line="You design the rules. Your agent brings them to life."
    >
      <HowStory>
        <div className="ln-how-rail" aria-hidden="true">
          <div className="ln-how-line">
            <span className="ln-how-fill" />
            <span className="ln-how-coin" />
          </div>
          <ol className="ln-how-labels">
            {STEPS.map((step, index) => (
              <li key={step.title} className="ln-how-label">
                <span className="ln-how-dot" />
                <span className="ln-how-num">0{index + 1}</span>
                <span className="ln-how-name">{step.label}</span>
              </li>
            ))}
          </ol>
        </div>
        <ol className="ln-steps">
          {STEPS.map((step, index) => (
            <li key={step.title} className="ln-step" data-reveal-flow>
              <div className="ln-step-copy">
              <div className="ln-step-head">
                <span className="ln-step-num" aria-hidden="true">
                  0{index + 1}
                </span>
                <h3 className="ln-step-title">{step.title}</h3>
              </div>
              <p className="ln-step-body">{step.body}</p>
              </div>
              <div className="ln-step-mock">{step.mock}</div>
            </li>
          ))}
        </ol>
      </HowStory>
    </LandingSection>
  );
}
