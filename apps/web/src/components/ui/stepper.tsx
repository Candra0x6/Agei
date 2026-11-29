import type { ReactNode } from "react";
import { Check, Lock } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export type StepState = "todo" | "current" | "done" | "blocked";

export type StepItem = {
  id: string;
  label: ReactNode;
  description?: ReactNode;
  state: StepState;
};

const STATE_TEXT: Record<StepState, string> = {
  todo: "Not started",
  current: "Current",
  done: "Done",
  blocked: "Blocked",
};

export type StepperProps = {
  steps: readonly StepItem[];
  orientation?: "vertical" | "horizontal";
  onSelect?: (id: string) => void;
  className?: string;
  "aria-label"?: string;
};

export function Stepper({
  steps,
  orientation = "vertical",
  onSelect,
  className,
  "aria-label": ariaLabel = "Progress",
}: StepperProps) {
  return (
    <ol
      aria-label={ariaLabel}
      className={cn(
        "flex gap-0",
        orientation === "vertical" ? "flex-col" : "flex-col md:flex-row md:gap-2",
        className,
      )}
    >
      {steps.map((step, index) => {
        const interactive = Boolean(onSelect) && step.state !== "blocked";
        const body = (
          <>
            <StepMarker index={index + 1} state={step.state} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span
                  className={cn(
                    "text-body font-semibold",
                    step.state === "todo" && "text-ink-2",
                    step.state === "blocked" && "text-ink-3",
                  )}
                >
                  {step.label}
                </span>
                <span className="mono-label">{STATE_TEXT[step.state]}</span>
              </span>
              {step.description ? (
                <span className="text-control text-ink-3">{step.description}</span>
              ) : null}
            </span>
          </>
        );
        return (
          <li
            key={step.id}
            aria-current={step.state === "current" ? "step" : undefined}
            className={cn(
              "relative",
              orientation === "horizontal" && "md:flex-1",
              orientation === "vertical" &&
                index < steps.length - 1 &&
                "before:absolute before:left-[13px] before:top-9 before:h-[calc(100%-20px)] before:w-px before:bg-hairline-strong before:content-['']",
            )}
          >
            {interactive ? (
              <button
                type="button"
                onClick={() => onSelect?.(step.id)}
                className="flex min-h-11 w-full items-start gap-3 rounded-card px-1 py-2 text-left transition-colors duration-200 hover:bg-hairline"
              >
                {body}
              </button>
            ) : (
              <div className="flex min-h-11 w-full items-start gap-3 px-1 py-2">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function StepMarker({ index, state }: { index: number; state: StepState }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "mt-px inline-flex size-[26px] shrink-0 items-center justify-center rounded-full border font-mono text-label",
        state === "done" && "border-ink bg-ink text-pill-ink",
        state === "current" &&
          "border-ink bg-surface-raised text-ink outline outline-2 outline-offset-2 outline-ink",
        state === "todo" && "border-line text-ink-3",
        state === "blocked" && "border-dashed border-line text-ink-3",
      )}
    >
      {state === "done" ? (
        <Check className="size-3.5" strokeWidth={3} />
      ) : state === "blocked" ? (
        <Lock className="size-3" />
      ) : (
        index
      )}
    </span>
  );
}
