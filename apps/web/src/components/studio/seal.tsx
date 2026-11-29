import { cn } from "@/lib/utils/cn";

export type SealState = "idle" | "pressing" | "stamped";

export function Seal({ state, className }: { state: SealState; className?: string }) {
  return <span aria-hidden="true" data-state={state} className={cn("qas-seal", className)} />;
}
