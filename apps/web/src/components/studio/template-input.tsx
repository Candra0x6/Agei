"use client";

import { Braces } from "lucide-react";
import {
  type ChangeEvent,
  type KeyboardEvent,
  type SyntheticEvent,
  useId,
  useRef,
  useState,
} from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  applySuggestion,
  filterTokens,
  findTemplateTrigger,
  insertOpening,
} from "@/lib/builder/template-autocomplete";
import type { TemplateToken } from "@/lib/contracts";
import { cn } from "@/lib/utils/cn";

export type TemplateInputProps = {
  value: string;
  onChange: (value: string) => void;
  tokens: readonly TemplateToken[];
  multiline?: boolean;
  placeholder?: string;
  disabled?: boolean;
  "aria-label"?: string;
};

type Editable = HTMLInputElement | HTMLTextAreaElement;

export function TemplateInput({
  value,
  onChange,
  tokens,
  multiline = false,
  placeholder,
  disabled = false,
  "aria-label": ariaLabel,
}: TemplateInputProps) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const trigger = open ? findTemplateTrigger(value, caret) : null;
  const suggestions = trigger ? filterTokens(tokens, trigger.query) : [];
  const expanded = trigger !== null && suggestions.length > 0;
  const activeIndex = Math.min(active, Math.max(suggestions.length - 1, 0));

  function element(): Editable | null {
    return multiline ? areaRef.current : inputRef.current;
  }

  function restoreCaret(position: number) {
    window.requestAnimationFrame(() => {
      const target = element();
      if (target) {
        target.focus();
        target.setSelectionRange(position, position);
      }
    });
  }

  function accept(token: TemplateToken) {
    if (trigger === null) {
      return;
    }
    const result = applySuggestion(value, caret, trigger, token.token);
    onChange(result.value);
    setCaret(result.caret);
    setOpen(false);
    restoreCaret(result.caret);
  }

  function handleChange(event: ChangeEvent<Editable>) {
    const next = event.target.value;
    onChange(next);
    setCaret(event.target.selectionStart ?? next.length);
    setOpen(true);
    setActive(0);
  }

  function handleKeyDown(event: KeyboardEvent<Editable>) {
    if (!expanded) {
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((activeIndex + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((activeIndex - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === "Enter" || event.key === "Tab") {
      const choice = suggestions[activeIndex];
      if (choice) {
        event.preventDefault();
        accept(choice);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  }

  function openSuggestions() {
    const target = element();
    const position = target?.selectionStart ?? value.length;
    const result = insertOpening(value, position);
    onChange(result.value);
    setCaret(result.caret);
    setOpen(true);
    setActive(0);
    restoreCaret(result.caret);
  }

  const shared = {
    value,
    disabled,
    placeholder,
    "aria-label": ariaLabel,
    role: "combobox" as const,
    "aria-expanded": expanded,
    "aria-controls": listId,
    "aria-autocomplete": "list" as const,
    "aria-activedescendant": expanded ? `${listId}-${activeIndex}` : undefined,
    onChange: handleChange,
    onKeyDown: handleKeyDown,
    onSelect: (event: SyntheticEvent<Editable>) => {
      setCaret(event.currentTarget.selectionStart ?? 0);
    },
    onBlur: () => setOpen(false),
    autoComplete: "off",
    spellCheck: false,
  };

  return (
    <div className="relative">
      {multiline ? (
        <Textarea ref={areaRef} mono rows={3} className="pr-10" {...shared} />
      ) : (
        <Input ref={inputRef} mono className="pr-10" {...shared} />
      )}
      <button
        type="button"
        disabled={disabled}
        aria-label="Insert a value from an earlier step"
        title="Insert a value from an earlier step"
        onMouseDown={(event) => event.preventDefault()}
        onClick={openSuggestions}
        className="absolute right-0 top-0 inline-flex size-9 items-center justify-center rounded-field text-ink-3 transition-colors duration-200 hover:text-ink disabled:cursor-not-allowed disabled:opacity-45 pointer-coarse:size-11"
      >
        <Braces aria-hidden="true" className="size-4" />
      </button>
      {expanded ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Values from earlier steps"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-auto rounded-card border border-hairline-strong bg-surface-raised p-1.5"
        >
          {suggestions.map((token, index) => (
            <li
              key={token.token}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => accept(token)}
              className={cn(
                "flex min-h-9 cursor-pointer flex-col justify-center rounded-[8px] px-2.5 py-1",
                index === activeIndex && "bg-hairline",
              )}
            >
              <span className="font-mono text-[12px] leading-4 tracking-normal">{token.label}</span>
              <span className="text-control text-ink-3">{token.group}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
