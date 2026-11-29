import type { CSSProperties } from "react";
import { Check, MousePointer2, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Deco, Tiny } from "./art";
import { LandingSection } from "./landing-section";
import { GuardStory } from "./motion/guard-story";

type FillStyle = CSSProperties & Record<"--fill", number>;

type Limit = {
  label: string;
  spent: string;
  limit: string;
  fill: number;
};

const ACTIVE_LIMITS: readonly Limit[] = [
  { label: "Per call", spent: "0.03", limit: "0.05", fill: 0.6 },
  { label: "Per day", spent: "0.10", limit: "0.10", fill: 1 },
];

const REVOKED_LIMITS: readonly Limit[] = [
  { label: "Per call", spent: "0.00", limit: "0.05", fill: 0 },
  { label: "Per day", spent: "0.00", limit: "0.10", fill: 0 },
];

function LimitRow({ limit, dormant, counted }: { limit: Limit; dormant: boolean; counted?: boolean }) {
  const style: FillStyle = { "--fill": limit.fill };
  return (
    <div className="ln-limit">
      <div className="ln-limit-top">
        <span className="ln-mono ln-limit-label">{limit.label}</span>
        <span className={cn("ln-serif-num", dormant && "ln-dim")}>
          {counted ? (
            <span data-count={limit.spent} data-decimals="2">
              {limit.spent}
            </span>
          ) : (
            limit.spent
          )}
          <small>/ {limit.limit}</small>
        </span>
      </div>
      <div className="ln-bar">
        <span className="ln-bar-fill" style={style}>
          {limit.fill === 1 ? <i className="ln-bar-over" data-full="true" /> : null}
        </span>
      </div>
    </div>
  );
}

export function Guardrails() {
  return (
    <LandingSection
      id="guardrails"
      className="ln-guard-sec"
      decor={
        <>
          <Deco art="guard" speed={40} float={13} delay={-4} />
          <Tiny art="scroll" width={150} rotate={-8} position={{ left: "4%", bottom: "7%" }} depth={20} speed={-24} delay={-2} />
        </>
      }
      eyebrow="// GUARDRAILS"
      title="You hold the limits."
      line="Per call, per day, revoke any time. Above the cap, your agent asks."
    >
      <p className="sr-only">
        Example: an agent limited to 0.05 QUSDC per call and 0.10 QUSDC per day. Once the daily limit is reached,
        further calls are refused. A request above the cap waits as a pending approval: a payment of 0.20 QUSDC to
        0x91AF…3C0D stays pending until you approve or reject it. The owner can revoke the agent at any time.
      </p>
      <GuardStory>
        <article className="ln-guard ln-guard-live" data-guard="live">
          <span className="ln-guard-frame ln-guard-frame-solid" />
          <span className="ln-guard-frame ln-guard-frame-dashed" />
          <header className="ln-guard-head">
            <span className="ln-avatar">TB</span>
            <div className="ln-guard-who">
              <h3>Treasury bot</h3>
              <span className="ln-mono">0x4B1C…07E2</span>
            </div>
            <span className="ln-revoke-slot">
              <span className="ln-revoke">
                Revoke
                <span className="ln-revoke-on">Revoke</span>
              </span>
              <span className="ln-chip ln-chip-line ln-revoked-chip">Revoked</span>
              <span className="ln-seal" />
              <MousePointer2 className="ln-guard-cursor" aria-hidden="true" strokeWidth={1.6} />
            </span>
          </header>
          {ACTIVE_LIMITS.map((limit) => (
            <LimitRow key={limit.label} limit={limit} dormant={false} counted />
          ))}
          <footer className="ln-guard-foot">
            <span className="ln-chip ln-chip-ok ln-chip-active">
              <Check aria-hidden="true" strokeWidth={3} />
              Active
            </span>
            <span className="ln-chip-stack">
              <span className="ln-chip ln-chip-bad ln-chip-limit">
                <X aria-hidden="true" strokeWidth={3} />
                over_limit_period
              </span>
              <span className="ln-chip ln-chip-bad ln-chip-code">
                <X aria-hidden="true" strokeWidth={3} />
                policy_revoked
              </span>
            </span>
          </footer>
        </article>

        <article className="ln-guard ln-guard-dormant" data-reveal-flow>
          <header className="ln-guard-head">
            <span className="ln-avatar ln-avatar-dim">S2</span>
            <div className="ln-guard-who">
              <h3>Scout-2</h3>
              <span className="ln-mono">0x7D03…E4B9</span>
            </div>
            <span className="ln-chip ln-chip-line">Revoked</span>
          </header>
          {REVOKED_LIMITS.map((limit) => (
            <LimitRow key={limit.label} limit={limit} dormant />
          ))}
          <footer className="ln-guard-foot">
            <span className="ln-chip ln-chip-bad">
              <X aria-hidden="true" strokeWidth={3} />
              policy_revoked
            </span>
          </footer>
        </article>

        <article className="ln-guard ln-approval" data-reveal-flow>
          <div className="ln-approval-copy">
            <h3>Pay 0.20 QUSDC to 0x91AF…3C0D</h3>
            <p>Treasury bot asked for more than the 0.05 per-call cap, so it waits for you.</p>
          </div>
          <div className="ln-approval-actions">
            <span className="ln-chip ln-chip-line ln-approval-chip">
              <i className="ln-approval-dot" />
              pending_approval
            </span>
            <span className="ln-approval-pill">Reject</span>
            <span className="ln-approval-pill ln-approval-pill-dark">Approve</span>
          </div>
        </article>
      </GuardStory>
    </LandingSection>
  );
}
