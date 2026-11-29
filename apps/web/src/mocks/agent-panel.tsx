"use client";

import { useEffect, useId, useRef, useState } from "react";
import { isAddress, shortAddress } from "@/lib/contracts";
import { ACCOUNT_A, accountTag } from "./accounts";
import { type AgentLine, type AgentPayer, runAgent } from "./agent";
import { PanelButton, PanelSelect, Segmented } from "./panel-controls";
import { bumpEpoch, getWorld, useMockStore } from "./store";

const SAMPLE_INPUT = '{\n  "address": "0x00000000000000000000000000000000000000a1"\n}';

function parsePayer(value: string): AgentPayer | null {
  const [kind, owner, delegate] = value.split(":");
  if (kind === "d" && isAddress(owner) && isAddress(delegate)) {
    return { kind: "delegate", owner, delegate };
  }
  if (kind === "s" && isAddress(owner)) {
    return { kind: "self", owner };
  }
  return null;
}

function AgentForm() {
  const actions = useMockStore((state) => state.world.actions);
  const grants = useMockStore((state) => state.world.grants);
  const balances = useMockStore((state) => state.world.balances);
  const accounts = Object.keys(balances);
  const paidActions = actions.filter((candidate) => candidate.status === "published" && candidate.pricing !== null);
  const [actionId, setActionId] = useState(() => paidActions[0]?.id ?? "");
  const [payerValue, setPayerValue] = useState(() => {
    const first = getWorld().grants.find((record) => record.owner !== ACCOUNT_A);
    return first ? `d:${first.owner}:${first.agent}` : "";
  });
  const [input, setInput] = useState(SAMPLE_INPUT);
  const [repeat, setRepeat] = useState<"1" | "3">("1");
  const [lines, setLines] = useState<AgentLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const controller = useRef<AbortController | null>(null);
  const inputId = useId();

  useEffect(() => () => controller.current?.abort(), []);

  const action = paidActions.find((candidate) => candidate.id === actionId);
  const payerChoices = [
    ...grants.map((record) => ({
      value: `d:${record.owner}:${record.agent}`,
      label: `Key ${shortAddress(record.agent)} paying for ${accountTag(record.owner) ?? shortAddress(record.owner)}`,
    })),
    ...accounts.map((address) => ({
      value: `s:${address}`,
      label: `Owner self-pay, ${accountTag(address) ?? shortAddress(address)}`,
    })),
  ];

  async function run() {
    setProblem("");
    const payer = parsePayer(payerValue);
    if (!action || !payer) {
      setProblem("Pick a paid action and a payer first.");
      return;
    }
    let parsedInput: unknown;
    try {
      parsedInput = JSON.parse(input);
    } catch {
      setProblem("The input is not valid JSON.");
      return;
    }
    controller.current?.abort();
    const next = new AbortController();
    controller.current = next;
    setLines([]);
    setBusy(true);
    try {
      await runAgent({
        actionId: action.id,
        payer,
        input: parsedInput,
        repeat: repeat === "3" ? 3 : 1,
        signal: next.signal,
        onLine: (line) => setLines((current) => [...current, line]),
      });
    } finally {
      setBusy(false);
      bumpEpoch();
    }
  }

  return (
    <div className="flex max-h-[min(86vh,820px)] flex-col">
      <header className="flex items-start justify-between gap-3 px-5 py-4">
        <div>
          <h2 className="font-serif text-[24px] leading-8 text-ink">Mock agent</h2>
          <p className="font-sans text-[13px] leading-5 text-ink-3">
            Calls a paid published action over x402 the way an external agent would. Every call is written to the feed and moves the fake chain.
          </p>
        </div>
        <form method="dialog">
          <PanelButton type="submit" aria-label="Close the agent simulator">
            Close
          </PanelButton>
        </form>
      </header>
      <div className="flex flex-col gap-4 overflow-y-auto border-t border-hairline px-5 py-4">
        {paidActions.length === 0 ? (
          <p className="font-sans text-[14px] leading-6 text-ink">
            There is no paid published action to call yet. Switch the preset to busy, or publish an action with an x402 Payment node.
          </p>
        ) : (
          <>
            <PanelSelect
              label="Paid action"
              code="called through the REST twin, no key needed"
              value={actionId}
              choices={paidActions.map((candidate) => ({ value: candidate.id, label: `${candidate.name} · ${candidate.slug}` }))}
              onChange={setActionId}
            />
            <PanelSelect label="Who pays" value={payerValue} choices={payerChoices} onChange={setPayerValue} />
            <div>
              <label htmlFor={inputId} className="mb-1 block font-sans text-[13px] leading-5 text-ink">
                Input (JSON)
              </label>
              <textarea
                id={inputId}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                rows={4}
                spellCheck={false}
                className="w-full rounded-field border border-hairline-strong bg-surface-raised p-2.5 font-mono text-[12px] leading-5 text-ink"
              />
            </div>
            <Segmented
              label="Repeat"
              code="sequential calls, each with its own price and signature"
              value={repeat}
              choices={[
                { value: "1", label: "once" },
                { value: "3", label: "three times" },
              ]}
              onChange={setRepeat}
            />
            <div className="flex items-center gap-2">
              <PanelButton tone="solid" disabled={busy} onClick={() => void run()}>
                {busy ? "Running" : "Run"}
              </PanelButton>
              {busy ? <PanelButton onClick={() => controller.current?.abort()}>Stop</PanelButton> : null}
              <p role="alert" className="font-sans text-[13px] text-bad">
                {problem}
              </p>
            </div>
          </>
        )}
        <div
          role="log"
          aria-live="polite"
          aria-label="Agent log"
          className="min-h-24 rounded-field border border-hairline bg-surface p-3"
        >
          {lines.length === 0 ? (
            <p className="font-mono text-[12px] leading-5 text-ink-3">The log shows each step of the call.</p>
          ) : (
            <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
              {lines.map((line, index) => (
                <li key={index} className="flex gap-2 font-mono text-[12px] leading-5 text-ink">
                  <span
                    className={`w-12 shrink-0 ${line.kind === "ok" ? "text-ok" : line.kind === "error" ? "text-bad" : "text-ink-3"}`}
                  >
                    {line.kind === "ok" ? "OK" : line.kind === "error" ? "ERROR" : "STEP"}
                  </span>
                  <span className="min-w-0 break-words">{line.text}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}

export function AgentPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label="Mock agent simulator"
      onClose={onClose}
      className="m-auto w-[min(560px,calc(100vw-2rem))] rounded-card border border-hairline-strong bg-surface-raised p-0 text-ink backdrop:bg-scrim"
    >
      {open ? <AgentForm /> : null}
    </dialog>
  );
}
