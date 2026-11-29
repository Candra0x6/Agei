"use client";

import { OctagonAlert, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { describeError } from "@/lib/contracts";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/button";

export type ErrorStateProps = {
  error: unknown;
  onRetry?: () => void;
  retrying?: boolean;
  retryLabel?: string;
  note?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
};

export function ErrorState({
  error,
  onRetry,
  retrying = false,
  retryLabel = "Try again",
  note,
  action,
  compact = false,
  className,
}: ErrorStateProps) {
  const described = describeError(error);
  const showCode = described.code !== "unknown";
  return (
    <section
      role="alert"
      className={cn(
        "flex w-full flex-col items-start gap-3 rounded-card border border-bad/45 bg-bad-wash text-ink",
        compact ? "px-4 py-3" : "px-6 py-8 sm:items-center sm:text-center",
        className,
      )}
    >
      <span className="inline-flex items-center gap-2">
        <OctagonAlert aria-hidden="true" className="size-5 text-bad" />
        {showCode ? (
          <code className="rounded-pill border border-bad/40 px-2 py-0.5 font-mono text-label tracking-normal text-bad">
            {described.code}
          </code>
        ) : null}
      </span>
      <div className="flex max-w-[520px] flex-col gap-1">
        <h2 className="font-serif text-heading font-normal tracking-[-0.02em]">
          {described.title}
        </h2>
        <p className="text-body text-ink-2">{described.message}</p>
        {described.hint ? <p className="text-body text-ink-2">{described.hint}</p> : null}
        {note ? <p className="text-body font-semibold">{note}</p> : null}
      </div>
      {onRetry || action ? (
        <div className="flex flex-wrap items-center gap-2">
          {onRetry ? (
            <Button variant="outline" onClick={onRetry} loading={retrying} loadingLabel="Retrying">
              <RefreshCw aria-hidden="true" />
              {retryLabel}
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </section>
  );
}
