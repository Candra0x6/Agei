"use client";

import { useEffect, useRef, useState } from "react";
import { CHAIN, formatQusdc, NODE_TYPES, shortAddress, TOKENS, MOCK_GATE } from "@/lib/contracts";
import { ACCOUNT_A, ACCOUNT_B, accountTag } from "./accounts";
import { AgentPanel } from "./agent-panel";
import { keyStateOf } from "./agent-records";
import { clock } from "./clock";
import { getBalance, getAllowance } from "./gate-core";
import {
  advanceClock,
  clearForcedFailures,
  expireAgentNow,
  expireApprovalNow,
  expireSessionNow,
  patchScenario,
  resetClock,
  resetPreset,
  revokeAgentNow,
  setAccountAllowance,
  setAccountBalance,
  setAgentKeyState,
  setAgentLimits,
  setWalletNetwork,
  switchAccount,
} from "./panel-actions";
import { PanelButton, PanelGroup, PanelNumber, PanelSelect, Segmented } from "./panel-controls";
import {
  APPROVAL_FAULTS,
  NODE_FAULT_CODES,
  SWAP_FAULTS,
  X402_FAULTS,
  type ApprovalFault,
  type NodeFaultCode,
  type SwapFault,
  type X402Fault,
} from "./scenario";
import { PRESET_NAMES, type PresetName } from "./state";
import { useMockStore } from "./store";
import { useFocusTrap } from "./use-focus-trap";

function ClockLine() {
  const offset = useMockStore((state) => state.world.scenario.clockOffsetMs);
  const [now, setNow] = useState(() => clock.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(clock.now()), 1000);
    return () => clearInterval(timer);
  }, [offset]);
  const label = new Date(now).toISOString().replace("T", " ").slice(0, 19);
  return (
    <p className="font-mono text-[12px] leading-5 text-ink" aria-label="Mock clock">
      {label} UTC{offset === 0 ? "" : ` (${offset > 0 ? "+" : "-"}${Math.round(Math.abs(offset) / 3_600_000)} h)`}
    </p>
  );
}

function AgentKeyRows() {
  const agents = useMockStore((state) => state.world.agents);
  if (agents.length === 0) {
    return <p className="font-sans text-[13px] leading-5 text-ink-3">No agents yet. Create one in Monitor.</p>;
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {agents.map((agent) => (
        <li key={agent.id} className="rounded-field border border-hairline p-3">
          <p className="font-sans text-[13px] leading-5 text-ink">{agent.label}</p>
          <p className="mb-2 font-mono text-[11px] leading-4 text-ink-3">
            {agent.keyPrefix ?? "no key"} · {accountTag(agent.ownerAddress) ?? shortAddress(agent.ownerAddress)} · key{" "}
            {keyStateOf(agent, clock.now())}
          </p>
          <div className="flex flex-wrap gap-1.5">
            <PanelButton onClick={() => setAgentKeyState(agent.id, "active")}>Key active</PanelButton>
            <PanelButton onClick={() => setAgentKeyState(agent.id, "expired")}>Expire key</PanelButton>
            <PanelButton onClick={() => setAgentKeyState(agent.id, "revoked")}>Revoke key</PanelButton>
          </div>
        </li>
      ))}
    </ul>
  );
}

function AgentControls() {
  const agents = useMockStore((state) => state.world.agents).filter((agent) => agent.ownerAddress === ACCOUNT_A);
  const [selected, setSelected] = useState("");
  const [perTx, setPerTx] = useState("0.05");
  const [period, setPeriod] = useState("0.10");
  const [message, setMessage] = useState("");
  const current = agents.find((agent) => agent.id === selected) ?? agents[0];
  if (!current) {
    return <p className="font-sans text-[13px] leading-5 text-ink-3">A has no agent yet. Create one in Monitor.</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      <PanelSelect
        label="Agent of A"
        value={current.id}
        choices={agents.map((agent) => ({ value: agent.id, label: `${agent.label} ${shortAddress(agent.delegateAddress)}` }))}
        onChange={setSelected}
      />
      <div className="flex flex-wrap gap-1.5">
        <PanelButton onClick={() => revokeAgentNow(current.id)}>Revoke now</PanelButton>
        <PanelButton onClick={() => expireAgentNow(current.id)}>Expire now</PanelButton>
      </div>
      <p className="font-mono text-[11px] leading-4 text-ink-3">forces unauthorized, policy_revoked, policy_expired</p>
      <div className="flex flex-wrap gap-3">
        <PanelNumber label="Per call" value={perTx} onChange={setPerTx} suffix="QUSDC" />
        <PanelNumber label="Per period" value={period} onChange={setPeriod} suffix="QUSDC" />
      </div>
      <div className="flex items-center gap-3">
        <PanelButton onClick={() => setMessage(setAgentLimits(current.id, perTx, period) ? "Limits set." : "Use numbers with up to 6 decimals.")}>
          Set limits
        </PanelButton>
        <p role="status" className="font-sans text-[12px] text-ink-3">
          {message}
        </p>
      </div>
      <p className="font-mono text-[11px] leading-4 text-ink-3">naturally causes pending_approval, over_limit_per_tx, over_limit_period</p>
    </div>
  );
}

function ApprovalControls() {
  const approvals = useMockStore((state) => state.world.approvals).filter((approval) => approval.status === "pending");
  const scenario = useMockStore((state) => state.world.scenario);
  return (
    <>
      <Segmented<ApprovalFault>
        label="Approval signature"
        code="signature_rejected: wallet_rejected on the typed-data prompt · intent_expired: once, then back to ok"
        value={scenario.approval}
        choices={APPROVAL_FAULTS.map((fault) => ({ value: fault, label: fault.replace("_", " ") }))}
        onChange={(approval) => patchScenario({ approval })}
      />
      <div className="flex flex-col gap-2">
        <p className="font-sans text-[13px] leading-5 text-ink">Open approvals: {approvals.length}</p>
        <div className="flex flex-wrap gap-1.5">
          {approvals.map((approval) => (
            <PanelButton key={approval.id} onClick={() => expireApprovalNow(approval.id)}>
              Expire {approval.id.slice(-4)}
            </PanelButton>
          ))}
        </div>
        <p className="font-mono text-[11px] leading-4 text-ink-3">expires the request now: approval_expired</p>
      </div>
    </>
  );
}

function BalanceControls() {
  const world = useMockStore((state) => state.world);
  const account = world.wallet.activeAccount;
  const [balance, setBalance] = useState("2.00");
  const [allowance, setAllowance] = useState("0.50");
  const [message, setMessage] = useState("");
  const currentBalance = formatQusdc(getBalance(world, account, "QUSDC"));
  const currentAllowance = formatQusdc(getAllowance(world, account, TOKENS.QUSDC.address, MOCK_GATE.address));
  const tag = accountTag(account) ?? shortAddress(account);
  return (
    <>
      <div className="flex flex-col gap-2">
        <PanelNumber label={`${tag} QUSDC balance`} code="0 causes insufficient_balance" value={balance} onChange={setBalance} suffix={`now ${currentBalance}`} />
        <div className="flex flex-wrap gap-1.5">
          {["2.00", "0.005", "0"].map((preset) => (
            <PanelButton
              key={preset}
              onClick={() => {
                setBalance(preset);
                setAccountBalance(account, preset);
              }}
            >
              {preset}
            </PanelButton>
          ))}
          <PanelButton tone="solid" onClick={() => setMessage(setAccountBalance(account, balance) ? "Balance set." : "Use up to 6 decimals.")}>
            Apply
          </PanelButton>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <PanelNumber label={`${tag} allowance to the Gate`} code="0 causes no_allowance and QUSDC needs action" value={allowance} onChange={setAllowance} suffix={`now ${currentAllowance}`} />
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: "none", value: "0" },
            { label: "low 0.005", value: "0.005" },
            { label: "0.50", value: "0.50" },
          ].map((preset) => (
            <PanelButton
              key={preset.label}
              onClick={() => {
                setAllowance(preset.value);
                setAccountAllowance(account, preset.value);
              }}
            >
              {preset.label}
            </PanelButton>
          ))}
          <PanelButton tone="solid" onClick={() => setMessage(setAccountAllowance(account, allowance) ? "Allowance set." : "Use up to 6 decimals.")}>
            Apply
          </PanelButton>
        </div>
      </div>
      <p role="status" className="font-sans text-[12px] text-ink-3">
        {message}
      </p>
    </>
  );
}

function PanelBody({ onOpenAgent }: { onOpenAgent: () => void }) {
  const scenario = useMockStore((state) => state.world.scenario);
  const wallet = useMockStore((state) => state.world.wallet);
  const preset = useMockStore((state) => state.world.preset);
  const [pendingPreset, setPendingPreset] = useState<PresetName>(preset);
  return (
    <>
      <PanelGroup title="World">
        <Segmented
          label="Active account"
          code={`${accountTag(wallet.activeAccount) ?? ""} ${shortAddress(wallet.activeAccount)}`}
          value={wallet.activeAccount === ACCOUNT_B ? "B" : "A"}
          choices={[
            { value: "A", label: "A publisher" },
            { value: "B", label: "B payer" },
          ]}
          onChange={(next) => switchAccount(next === "A" ? ACCOUNT_A : ACCOUNT_B)}
        />
        <div className="flex flex-col gap-2">
          <p className="font-sans text-[13px] leading-5 text-ink">Mock clock</p>
          <ClockLine />
          <div className="flex flex-wrap gap-1.5">
            <PanelButton onClick={() => advanceClock(3_600_000)}>+1 h</PanelButton>
            <PanelButton onClick={() => advanceClock(86_400_000)}>+1 d</PanelButton>
            <PanelButton onClick={resetClock}>Reset clock</PanelButton>
          </div>
        </div>
        <PanelSelect
          label="Preset"
          value={pendingPreset}
          choices={PRESET_NAMES.map((name) => ({ value: name, label: name }))}
          onChange={setPendingPreset}
        />
        <div className="flex flex-wrap gap-1.5">
          <PanelButton tone="solid" onClick={() => resetPreset(pendingPreset)}>
            Reset mock data
          </PanelButton>
          <PanelButton onClick={clearForcedFailures}>Clear all forced failures</PanelButton>
        </div>
      </PanelGroup>

      <PanelGroup title="Wallet">
        <Segmented
          label="Wallet provider"
          code="missing: no_provider"
          value={scenario.walletProvider}
          choices={[
            { value: "present", label: "present" },
            { value: "missing", label: "missing" },
          ]}
          onChange={(walletProvider) => patchScenario({ walletProvider })}
        />
        <Segmented
          label="Connect"
          code="reject: wallet_rejected"
          value={scenario.walletConnect}
          choices={[
            { value: "approve", label: "approve" },
            { value: "reject", label: "reject" },
          ]}
          onChange={(walletConnect) => patchScenario({ walletConnect })}
        />
        <Segmented
          label="Network"
          code={`wrong: wallet reports chain 1 instead of ${CHAIN.id}`}
          value={wallet.chainId === CHAIN.id ? "qie" : "wrong"}
          choices={[
            { value: "qie", label: `QIE ${CHAIN.id}` },
            { value: "wrong", label: "wrong network" },
          ]}
          onChange={setWalletNetwork}
        />
        <Segmented
          label="Switch chain"
          code="rejected: wallet_rejected"
          value={scenario.walletSwitchChain}
          choices={[
            { value: "works", label: "works" },
            { value: "rejected", label: "rejected" },
          ]}
          onChange={(walletSwitchChain) => patchScenario({ walletSwitchChain })}
        />
        <Segmented
          label="Message and typed-data signing"
          code="reject: wallet_rejected"
          value={scenario.walletSigning}
          choices={[
            { value: "approve", label: "approve" },
            { value: "reject", label: "reject" },
          ]}
          onChange={(walletSigning) => patchScenario({ walletSigning })}
        />
        <Segmented
          label="Transactions"
          code="reject: wallet_rejected · revert: tx_reverted · slow: about 20 s"
          value={scenario.walletTransactions}
          choices={[
            { value: "confirm", label: "confirm" },
            { value: "reject", label: "reject" },
            { value: "revert", label: "revert" },
            { value: "slow", label: "slow" },
          ]}
          onChange={(walletTransactions) => patchScenario({ walletTransactions })}
        />
        <Segmented
          label="Wallet prompt"
          code="auto: approves every prompt without asking"
          value={scenario.walletPrompt}
          choices={[
            { value: "ask", label: "ask me" },
            { value: "auto", label: "auto-approve" },
          ]}
          onChange={(walletPrompt) => patchScenario({ walletPrompt })}
        />
      </PanelGroup>

      <PanelGroup title="Chain">
        <Segmented
          label="RPC"
          code="down: rpc_unavailable"
          value={scenario.rpc}
          choices={[
            { value: "up", label: "up" },
            { value: "down", label: "down" },
          ]}
          onChange={(rpc) => patchScenario({ rpc })}
        />
        <BalanceControls />
        <AgentControls />
      </PanelGroup>

      <PanelGroup title="Approvals">
        <ApprovalControls />
      </PanelGroup>

      <PanelGroup title="Swap">
        <Segmented<SwapFault>
          label="QIEDEX swap outcome"
          code="slippage_too_high · no_liquidity (also affects the quote)"
          value={scenario.swap}
          choices={SWAP_FAULTS.map((fault) => ({ value: fault, label: fault.replaceAll("_", " ") }))}
          onChange={(swap) => patchScenario({ swap })}
        />
      </PanelGroup>

      <PanelGroup title="Session">
        <div className="flex flex-col gap-2">
          <p className="font-mono text-[11px] leading-4 text-ink-3">next API call returns unauthorized</p>
          <div>
            <PanelButton onClick={expireSessionNow}>Expire session now</PanelButton>
          </div>
        </div>
      </PanelGroup>

      <PanelGroup title="API">
        <Segmented
          label="Latency"
          code="slow: 1.5 to 3 s per call"
          value={scenario.apiLatency}
          choices={[
            { value: "instant", label: "instant" },
            { value: "normal", label: "normal" },
            { value: "slow", label: "slow" },
          ]}
          onChange={(apiLatency) => patchScenario({ apiLatency })}
        />
        <div className="flex flex-col gap-2">
          <p className="font-sans text-[13px] leading-5 text-ink">Fail the next request</p>
          <p className="font-mono text-[11px] leading-4 text-ink-3">one-shot internal_error on the next read</p>
          <div className="flex items-center gap-3">
            <PanelButton onClick={() => patchScenario({ failNextRequest: true })}>Arm</PanelButton>
            <span className="font-mono text-[11px] text-ink-3">{scenario.failNextRequest ? "armed" : "not armed"}</span>
          </div>
        </div>
        <Segmented
          label="History list"
          code="fails: internal_error"
          value={scenario.historyList}
          choices={[
            { value: "ok", label: "ok" },
            { value: "fails", label: "fails" },
          ]}
          onChange={(historyList) => patchScenario({ historyList })}
        />
        <Segmented
          label="Draft save"
          code="conflict: validation_failed 409, once"
          value={scenario.draftSave}
          choices={[
            { value: "ok", label: "ok" },
            { value: "conflict", label: "conflict on next save" },
          ]}
          onChange={(draftSave) => patchScenario({ draftSave })}
        />
        <Segmented
          label="Publish"
          code="fails: internal_error · graph invalid: graph_invalid"
          value={scenario.publish}
          choices={[
            { value: "ok", label: "ok" },
            { value: "fails", label: "fails" },
            { value: "graph_invalid", label: "graph invalid" },
          ]}
          onChange={(publish) => patchScenario({ publish })}
        />
        <Segmented
          label="Test run"
          code="rate limited: rate_limited"
          value={scenario.testRun}
          choices={[
            { value: "ok", label: "ok" },
            { value: "rate_limited", label: "rate limited" },
          ]}
          onChange={(testRun) => patchScenario({ testRun })}
        />
      </PanelGroup>

      <PanelGroup title="Engine">
        <PanelSelect<NodeFaultCode | "none">
          label="Force a node fault"
          code="the first node of the chosen type fails in test runs and agent calls"
          value={scenario.engineFault.code}
          choices={[{ value: "none", label: "none" }, ...NODE_FAULT_CODES.map((code) => ({ value: code, label: code }))]}
          onChange={(code) => patchScenario({ engineFault: { ...scenario.engineFault, code } })}
        />
        <PanelSelect
          label="At node type"
          value={scenario.engineFault.nodeType}
          choices={[{ value: "any" as const, label: "first working node" }, ...NODE_TYPES.map((type) => ({ value: type, label: type }))]}
          onChange={(nodeType) => patchScenario({ engineFault: { ...scenario.engineFault, nodeType } })}
        />
      </PanelGroup>

      <PanelGroup title="x402 payment">
        <PanelSelect<X402Fault | "none">
          label="Fault on the next paid call"
          code="consumed by the next paid attempt · settlement_pending succeeds on the retry"
          value={scenario.x402Fault}
          choices={[{ value: "none", label: "none" }, ...X402_FAULTS.map((fault) => ({ value: fault, label: fault }))]}
          onChange={(x402Fault) => patchScenario({ x402Fault })}
        />
      </PanelGroup>

      <PanelGroup title="Agent keys">
        <AgentKeyRows />
      </PanelGroup>

      <PanelGroup title="Mock agent">
        <p className="font-sans text-[13px] leading-5 text-ink-3">
          Stands in for an external agent that pays a paid action over x402: it gets the 402, signs the payment and retries.
        </p>
        <div>
          <PanelButton tone="solid" onClick={onOpenAgent}>
            Open the agent simulator
          </PanelButton>
        </div>
      </PanelGroup>
    </>
  );
}

export function ControlPanel() {
  const [open, setOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLButtonElement>(null);
  useFocusTrap(panelRef, open && !agentOpen, { onEscape: () => setOpen(false), restoreTo: pillRef });

  return (
    <>
      <button
        ref={pillRef}
        type="button"
        aria-expanded={open}
        aria-controls="mock-control-panel"
        onClick={() => setOpen((value) => !value)}
        className="fixed bottom-4 left-4 z-[60] inline-flex h-9 items-center gap-2 rounded-pill bg-ink px-4 font-mono text-[11px] uppercase leading-none text-pill-ink transition-colors duration-200 hover:bg-cta-hover pointer-coarse:h-11"
      >
        <span aria-hidden="true" className="size-1.5 rounded-full bg-pill-ink" />
        Mock
      </button>
      {open ? (
        <div
          ref={panelRef}
          id="mock-control-panel"
          role="dialog"
          aria-modal="false"
          aria-label="Mock controls"
          className="fixed bottom-16 left-4 z-[60] flex max-h-[min(78vh,760px)] w-[min(440px,calc(100vw-2rem))] flex-col overflow-hidden rounded-card border border-hairline-strong bg-surface-raised text-ink"
        >
          <header className="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <h2 className="font-serif text-[22px] leading-7 text-ink">Mock controls</h2>
              <p className="font-mono text-[11px] leading-4 text-ink-3">browser-only world · agei.mock.v1</p>
            </div>
            <PanelButton onClick={() => setOpen(false)} aria-label="Close mock controls">
              Close
            </PanelButton>
          </header>
          <div className="overflow-y-auto overscroll-contain">
            <PanelBody onOpenAgent={() => setAgentOpen(true)} />
          </div>
        </div>
      ) : null}
      <AgentPanel open={agentOpen} onClose={() => setAgentOpen(false)} />
    </>
  );
}
