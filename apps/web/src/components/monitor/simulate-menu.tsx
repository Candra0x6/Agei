"use client";

import { useState } from "react";
import { Ban, Check, Gauge, Globe, type LucideIcon, RotateCcw, Zap } from "lucide-react";
import { type Address, describeError, ERROR_COPY } from "@/lib/contracts";
import { toast } from "@/components/feedback/toast";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { resetMonitorDemo, runSimulation, type SimulationKind, type SimulationOutcome } from "./monitor-harness";

export type SimulateMenuProps = {
  owner: Address;
  agentId: string | null;
};

const ITEMS: readonly { kind: SimulationKind; label: string; hint: string; icon: LucideIcon }[] = [
  { kind: "pays_invoice", label: "Agent pays an invoice", hint: "0.03", icon: Check },
  { kind: "swaps", label: "Agent swaps", hint: "0.05", icon: Zap },
  { kind: "exceeds_cap", label: "Agent exceeds cap", hint: "0.20", icon: Gauge },
  { kind: "after_revoke", label: "Agent after revoke", hint: "unauthorized", icon: Ban },
  { kind: "x402_external", label: "External agent pays", hint: "x402", icon: Globe },
];

const NEEDS_COPY = {
  transfer: "Publish an action with a QUSDC Transfer node in Studio, and allow it for this agent.",
  swap: "Publish an action with a QIEDEX Swap node in Studio, and allow it for this agent.",
  paid: "Publish a paid action in Studio first. The busy demo preset has one.",
} as const;

function announce(outcome: SimulationOutcome): void {
  if (outcome.kind === "no_agent") {
    toast.error("No active agent", { description: "Add an agent and sign its permission first." });
    return;
  }
  if (outcome.kind === "no_action") {
    toast.error("No matching action", { description: NEEDS_COPY[outcome.needs] });
    return;
  }
  switch (outcome.result) {
    case "executed":
    case "settled":
      toast.success(`${outcome.agent}: done`, { description: outcome.message });
      return;
    case "pending_approval":
      toast.info("Waiting for your approval", { description: outcome.message });
      return;
    case "rejected":
    case "failed":
      toast.error(outcome.code === null ? `${outcome.agent}: refused` : ERROR_COPY[outcome.code].title, {
        description: outcome.message,
      });
      return;
  }
}

export function SimulateMenu({ owner, agentId }: SimulateMenuProps) {
  const [busy, setBusy] = useState(false);

  async function simulate(kind: SimulationKind) {
    setBusy(true);
    try {
      announce(await runSimulation(kind, { owner, agentId }));
    } catch (error) {
      const failure = describeError(error);
      toast.error(failure.title, { description: failure.message });
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    resetMonitorDemo();
    toast.success("Demo reset");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" loading={busy} loadingLabel="Calling" leading={<Zap aria-hidden="true" />}>
          Simulate
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72">
        {ITEMS.map((item) => (
          <DropdownMenuItem key={item.kind} disabled={busy} onSelect={() => void simulate(item.kind)}>
            <item.icon aria-hidden="true" />
            <span className="flex-1">{item.label}</span>
            <span className="font-mono text-[11px] text-ink-3">{item.hint}</span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={busy} onSelect={reset}>
          <RotateCcw aria-hidden="true" />
          Reset demo
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
