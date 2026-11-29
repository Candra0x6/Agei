import { Check, LoaderCircle, X } from "lucide-react";
import { describeError } from "@/lib/contracts";
import { cn } from "@/lib/utils/cn";
import type { TxFlowState, TxStage, TxStepState } from "./use-tx-flow";

const STAGE_TEXT: Record<TxStage, string> = {
  checking: "Checking",
  wallet: "Confirm in wallet",
  chain: "Confirming on QIE",
};

export function StepDot({ state }: { state: TxStepState }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-200",
        state === "todo" && "border-hairline-strong text-ink-3",
        state === "active" && "border-[color:var(--paper-gold-deep,var(--ink))] text-ink",
        state === "done" && "border-[color:var(--paper-gold-deep,var(--ink))] bg-[color:var(--paper-gold-deep,var(--ink))] text-pill-ink",
        state === "failed" && "border-bad bg-bad text-pill-ink",
      )}
    >
      {state === "active" ? <LoaderCircle className="size-3 motion-safe:animate-spin-slow" /> : null}
      {state === "done" ? <Check className="size-3" strokeWidth={3} /> : null}
      {state === "failed" ? <X className="size-3" strokeWidth={3} /> : null}
    </span>
  );
}

export function TxProgress({ flow }: { flow: TxFlowState }) {
  if (flow.status === "idle") {
    return null;
  }
  const failure = flow.error ? describeError(flow.error) : null;
  return (
    <div className="flex flex-col gap-2" role="status" aria-live="polite">
      <ol className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {flow.steps.map((step) => (
          <li key={step.id} className="flex items-center gap-2">
            <StepDot state={step.state} />
            <span className={cn("font-mono text-[11px] uppercase leading-4", step.state === "todo" ? "text-ink-3" : "text-ink")}>
              {step.label}
            </span>
          </li>
        ))}
      </ol>
      {flow.status === "running" && flow.stage ? (
        <p className="font-mono text-[12px] leading-4 text-ink-2">{STAGE_TEXT[flow.stage]}</p>
      ) : null}
      {failure ? (
        <p className="text-control text-bad">
          <span className="font-semibold">{failure.title}.</span> {failure.message}
        </p>
      ) : null}
    </div>
  );
}
