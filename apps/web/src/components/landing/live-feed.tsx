import { CHAIN } from "@/lib/contracts";
import { Check, Clock, X } from "lucide-react";
import { Deco, Tiny } from "./art";
import { LandingSection } from "./landing-section";
import { FeedMotion } from "./motion/feed-motion";

type FeedState = "ok" | "settling" | "pending" | "failed";

type FeedCall = {
  time: string;
  agent: string;
  tool: string;
  amount: string;
  state: FeedState;
  code?: string;
  tx: string;
};

const CALLS: readonly FeedCall[] = [
  { time: "09:42:18", agent: "Treasury bot", tool: "pay_invoice", amount: "0.03", state: "ok", tx: "0x8F29…A01C" },
  { time: "09:42:11", agent: "Treasury bot", tool: "swap_to_qie", amount: "0.05", state: "ok", tx: "0x4B1C…07E2" },
  { time: "09:41:57", agent: "Treasury bot", tool: "pay_invoice", amount: "0.20", state: "pending", tx: "no tx yet" },
  { time: "09:41:40", agent: "Research bot", tool: "swap_to_qie", amount: "0.05", state: "ok", tx: "0xA91F…82C7" },
  { time: "09:41:22", agent: "Ops agent", tool: "pay_invoice", amount: "0.03", state: "settling", tx: "0x00A9…1F82" },
  { time: "09:41:05", agent: "Scout-2", tool: "pay_invoice", amount: "0.00", state: "failed", code: "policy_revoked", tx: "no tx" },
  { time: "09:40:49", agent: "Treasury bot", tool: "pay_invoice", amount: "0.03", state: "ok", tx: "0x91AF…3C0D" },
  { time: "09:40:31", agent: "Research bot", tool: "swap_to_qie", amount: "0.00", state: "failed", code: "slippage_too_high", tx: "no tx" },
];

function StatusChip({ call }: { call: FeedCall }) {
  if (call.state === "ok") {
    return (
      <span className="ln-chip ln-chip-ok">
        <Check aria-hidden="true" strokeWidth={3} />
        Ok
      </span>
    );
  }
  if (call.state === "pending") {
    return (
      <span className="ln-chip ln-chip-line">
        <Clock aria-hidden="true" />
        Pending approval
      </span>
    );
  }
  if (call.state === "settling") {
    return (
      <span className="ln-chip ln-chip-line">
        <Clock aria-hidden="true" />
        Settling
      </span>
    );
  }
  return (
    <span className="ln-chip ln-chip-bad">
      <X aria-hidden="true" strokeWidth={3} />
      {call.code}
    </span>
  );
}

function FeedRows({ hidden }: { hidden?: boolean }) {
  return (
    <ul className="ln-feed-list" aria-hidden={hidden ? true : undefined}>
      {CALLS.map((call) => (
        <li key={call.time} className="ln-feed-row" data-state={call.state}>
          <span className="ln-mono ln-feed-time">{call.time}</span>
          <span className="ln-feed-agent">{call.agent}</span>
          <span className="ln-mono ln-feed-tool">{call.tool}</span>
          <span className="ln-chip ln-chip-amount ln-feed-amount">{call.amount} QUSDC</span>
          <span className="ln-feed-status">
            <StatusChip call={call} />
          </span>
          <span className="ln-mono ln-feed-tx">{call.tx}</span>
        </li>
      ))}
    </ul>
  );
}

export function LiveFeed() {
  return (
    <LandingSection
      id="live"
      decor={
        <>
          <Deco art="live" speed={46} float={12} delay={-6} />
          <Tiny art="coin" width={92} rotate={-14} position={{ left: "3%", top: "78px" }} depth={16} speed={28} delay={-1} />
        </>
      }
      eyebrow="// LIVE FEED"
      title="Every call, on the record."
      line="Executed, pending and refused calls land in the Monitor as they happen."
    >
      <FeedMotion>
        <div className="ln-feed-bar">
          <span className="ln-live">
            <i />
            Live
          </span>
          <span className="ln-mono">{CHAIN.caip2}</span>
        </div>
        <div className="ln-feed-viewport">
          <div className="ln-feed-track">
            <FeedRows />
            <FeedRows hidden />
          </div>
        </div>
      </FeedMotion>
    </LandingSection>
  );
}
