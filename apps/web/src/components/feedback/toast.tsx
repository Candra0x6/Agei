"use client";

import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { ArrowUpRight, CircleCheck, Info, OctagonAlert, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import "@/styles/paper-bridge.css";

export type ToastTone = "info" | "success" | "error";

export type ToastAction = { label: string; href: string };

export type ToastItem = {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
  action?: ToastAction;
  durationMs: number;
};

export type ToastInput = { description?: string; action?: ToastAction; durationMs?: number };

type ToastStore = {
  items: ToastItem[];
  push: (tone: ToastTone, title: string, input?: ToastInput) => string;
  dismiss: (id: string) => void;
  clear: () => void;
};

const MAX_VISIBLE = 4;
let counter = 0;

export const useToastStore = create<ToastStore>((set) => ({
  items: [],
  push: (tone, title, input = {}) => {
    counter += 1;
    const id = `toast-${counter}`;
    const durationMs = input.durationMs ?? (tone === "error" ? 9000 : 5000);
    set((state) => ({
      items: [
        ...state.items,
        { id, tone, title, description: input.description, action: input.action, durationMs },
      ].slice(-MAX_VISIBLE),
    }));
    return id;
  },
  dismiss: (id) => set((state) => ({ items: state.items.filter((item) => item.id !== id) })),
  clear: () => set({ items: [] }),
}));

export const toast = {
  info: (title: string, input?: ToastInput) => useToastStore.getState().push("info", title, input),
  success: (title: string, input?: ToastInput) =>
    useToastStore.getState().push("success", title, input),
  error: (title: string, input?: ToastInput) =>
    useToastStore.getState().push("error", title, input),
  dismiss: (id: string) => useToastStore.getState().dismiss(id),
};

const ICONS = {
  info: <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />,
  success: <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ok" />,
  error: <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-bad" />,
} as const;

function ToastCard({ item }: { item: ToastItem }) {
  const dismiss = useToastStore((state) => state.dismiss);
  const [paused, setPaused] = useState(false);
  const remaining = useRef(item.durationMs);
  const startedAt = useRef(0);

  useEffect(() => {
    if (paused) return;
    startedAt.current = performance.now();
    const timer = setTimeout(() => dismiss(item.id), remaining.current);
    const startedFor = startedAt.current;
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(1200, remaining.current - (performance.now() - startedFor));
    };
  }, [paused, dismiss, item.id]);

  return (
    <li
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      data-tone={item.tone}
      className={cn(
        "paper-sheet pointer-events-auto flex items-start gap-3 rounded-card border bg-surface-raised px-4 py-3 text-ink motion-safe:animate-toast-in",
        item.tone === "error" ? "border-bad/50" : "border-hairline-strong",
      )}
    >
      {ICONS[item.tone]}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body font-semibold">{item.title}</p>
        {item.description ? <p className="text-control text-ink-2">{item.description}</p> : null}
        {item.action ? (
          <a
            href={item.action.href}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex min-h-9 w-fit items-center gap-1 text-control font-semibold text-ink underline underline-offset-4 transition-colors duration-200 hover:text-ink-2 pointer-coarse:min-h-11"
          >
            {item.action.label}
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </a>
        ) : null}
      </div>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => dismiss(item.id)}
        className="-mr-1 -mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-pill text-ink-2 transition-colors duration-200 hover:bg-hairline hover:text-ink pointer-coarse:size-11"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </li>
  );
}

export function ToastHost() {
  const items = useToastStore((state) => state.items);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex justify-center px-4 pb-4 sm:inset-x-auto sm:right-4 sm:justify-end sm:px-0">
      <ul
        role="region"
        aria-label="Notifications"
        aria-live="polite"
        className="flex w-full max-w-[380px] flex-col gap-2"
      >
        {items.map((item) => (
          <ToastCard key={item.id} item={item} />
        ))}
      </ul>
    </div>
  );
}
