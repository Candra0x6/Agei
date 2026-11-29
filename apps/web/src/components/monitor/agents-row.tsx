"use client";

import { useState } from "react";
import type { ActionSummary, Address, Agent } from "@/lib/contracts";
import { AddAgentCard, AgentCard } from "./agent-card";
import { CreateAgentSheet } from "./create-agent-sheet";
import { PermissionsSheet } from "./permissions-sheet";
import { RevokeDialog } from "./revoke-dialog";
import { useTicker } from "./use-ticker";

export type AgentsRowProps = {
  owner: Address;
  agents: readonly Agent[];
  publishedActions: readonly ActionSummary[];
  allActions: readonly ActionSummary[];
};

export function AgentsRow({ owner, agents, publishedActions, allActions }: AgentsRowProps) {
  const nowMs = useTicker(15_000);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Agent | null>(null);
  const [revoking, setRevoking] = useState<Agent | null>(null);

  return (
    <section aria-labelledby="monitor-agents" className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="monitor-agents" className="eyebrow">
          Agents
        </h2>
        <span className="font-mono text-[11px] uppercase leading-4 text-ink-3">{agents.length}</span>
      </div>
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {agents.map((agent, index) => (
          <AgentCard
            key={agent.id}
            agent={agent}
            owner={owner}
            nowMs={nowMs}
            index={index}
            onEdit={() => setEditing(agent)}
            onRevoke={() => setRevoking(agent)}
          />
        ))}
        <AddAgentCard index={agents.length} onAdd={() => setCreating(true)} />
      </div>
      <CreateAgentSheet
        open={creating}
        onOpenChange={setCreating}
        owner={owner}
        agents={agents}
        actions={publishedActions}
      />
      <PermissionsSheet
        agent={editing}
        onOpenChange={(open) => (open ? undefined : setEditing(null))}
        owner={owner}
        agents={agents}
        actions={publishedActions}
        knownActions={allActions}
      />
      <RevokeDialog agent={revoking} onOpenChange={(open) => (open ? undefined : setRevoking(null))} />
    </section>
  );
}
