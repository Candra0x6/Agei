"use client";

import { useId, useState } from "react";
import { CircleAlert, Plus, X } from "lucide-react";
import { type Address, shortAddress } from "@/lib/contracts";
import { addAddresses, MAX_LIST_ENTRIES, removeAddress } from "@/lib/permissions/grant-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type RecipientEditorProps = {
  recipients: readonly Address[];
  onChange: (next: Address[]) => void;
  error?: string;
  disabled?: boolean;
};

export function RecipientEditor({ recipients, onChange, error, disabled = false }: RecipientEditorProps) {
  const inputId = useId();
  const messageId = useId();
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const shown = problem ?? error ?? null;

  function add() {
    const result = addAddresses(recipients, draft);
    if (!result.ok) {
      setProblem(result.error);
      return;
    }
    setProblem(null);
    setDraft("");
    onChange(result.addresses);
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} className="text-control font-semibold text-ink">
        Recipients
      </label>
      <p className="text-control text-ink-3">
        The only addresses this agent may send QUSDC to. Up to {MAX_LIST_ENTRIES}.
      </p>
      <div className="flex items-start gap-2">
        <Input
          id={inputId}
          mono
          autoComplete="off"
          spellCheck={false}
          placeholder="0x…"
          value={draft}
          disabled={disabled}
          aria-invalid={shown === null ? undefined : true}
          aria-describedby={shown === null ? undefined : messageId}
          onChange={(event) => {
            setDraft(event.target.value);
            setProblem(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
        />
        <Button
          variant="outline"
          disabled={disabled || draft.trim() === ""}
          leading={<Plus aria-hidden="true" />}
          onClick={add}
        >
          Add
        </Button>
      </div>
      {shown === null ? null : (
        <p id={messageId} aria-live="polite" className="flex items-start gap-1.5 text-control font-medium text-bad">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>{shown}</span>
        </p>
      )}
      {recipients.length === 0 ? (
        <p className="text-control text-ink-2">
          No recipients yet. Without any, the agent can pay any address, up to its caps.
        </p>
      ) : (
        <ul aria-label="Allowed recipients" className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {recipients.map((recipient) => (
            <li
              key={recipient}
              className="inline-flex items-center gap-1 rounded-pill border border-hairline-strong py-0.5 pl-3 pr-0.5"
            >
              <span title={recipient} className="font-mono text-[12px] leading-4 tracking-normal text-ink">
                {shortAddress(recipient)}
              </span>
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                disabled={disabled}
                aria-label={`Remove ${shortAddress(recipient)}`}
                onClick={() => onChange(removeAddress(recipients, recipient))}
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
