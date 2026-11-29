"use client";

import { useEffect, useRef } from "react";
import { CHAIN, shortAddress } from "@/lib/contracts";
import { accountTag } from "./accounts";
import { PanelButton } from "./panel-controls";
import { type PromptKind, usePromptStore, type WalletPromptRequest } from "./prompt-bus";

const APPROVE_LABEL: Record<PromptKind, string> = {
  connect: "Connect",
  switch_chain: "Switch network",
  sign_message: "Sign",
  sign_typed_data: "Sign payment",
  send_transaction: "Confirm",
};

const KIND_LABEL: Record<PromptKind, string> = {
  connect: "Connection request",
  switch_chain: "Network request",
  sign_message: "Signature request",
  sign_typed_data: "Signature request",
  send_transaction: "Transaction request",
};

function PromptDialog({ request }: { request: WalletPromptRequest }) {
  const ref = useRef<HTMLDialogElement>(null);
  const settle = usePromptStore((state) => state.settle);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  const onQie = request.chainId === CHAIN.id;
  const tag = accountTag(request.account);

  return (
    <dialog
      ref={ref}
      aria-labelledby={`wallet-prompt-title-${request.id}`}
      onCancel={(event) => {
        event.preventDefault();
        settle(request.id, false);
      }}
      className="m-auto w-[min(420px,calc(100vw-2rem))] rounded-card border border-hairline-strong bg-surface-raised p-0 text-ink backdrop:bg-scrim"
    >
      <header className="flex items-center justify-between gap-3 border-b border-hairline px-5 py-3">
        <p className="font-sans text-[14px] font-semibold leading-5 text-ink">QIE Wallet (mock)</p>
        <p className="rounded-pill border border-hairline-strong px-2.5 py-0.5 font-mono text-[11px] leading-4 text-ink-2">
          {onQie ? `QIE ${CHAIN.id}` : `chain ${request.chainId}, not QIE`}
        </p>
      </header>
      <div className="flex flex-col gap-4 px-5 py-5">
        <div>
          <p className="font-mono text-[11px] leading-4 text-ink-3">{KIND_LABEL[request.kind]}</p>
          <h2 id={`wallet-prompt-title-${request.id}`} className="font-serif text-[26px] leading-8 text-ink">
            {request.summary.title}
          </h2>
          <p className="mt-1 font-mono text-[12px] leading-5 text-ink-2">
            {tag ? `${tag} ` : ""}
            {shortAddress(request.account)}
          </p>
        </div>
        {request.rawMessage ? (
          <pre
            tabIndex={0}
            aria-label="Message to sign"
            className="m-0 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-field border border-hairline bg-surface p-3 font-mono text-[12px] leading-5 text-ink"
          >
            {request.rawMessage}
          </pre>
        ) : null}
        {request.summary.lines.length > 0 ? (
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            {request.summary.lines.map((line) => (
              <div key={`${line.label}-${line.value}`} className="contents">
                <dt className="font-sans text-[13px] leading-5 text-ink-3">{line.label}</dt>
                <dd className="m-0 min-w-0 break-words text-right font-mono text-[12px] leading-5 text-ink">{line.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <p className="font-sans text-[12px] leading-5 text-ink-3">
          This is a stand-in for the wallet pop-up. Nothing leaves your browser.
        </p>
      </div>
      <footer className="flex justify-end gap-2 border-t border-hairline px-5 py-3">
        <PanelButton onClick={() => settle(request.id, false)}>Reject</PanelButton>
        <PanelButton tone="solid" onClick={() => settle(request.id, true)}>
          {APPROVE_LABEL[request.kind]}
        </PanelButton>
      </footer>
    </dialog>
  );
}

export function WalletPrompt() {
  const first = usePromptStore((state) => state.queue[0]);
  const mountHost = usePromptStore((state) => state.mountHost);
  useEffect(() => mountHost(), [mountHost]);
  return first ? <PromptDialog key={first.id} request={first} /> : null;
}
