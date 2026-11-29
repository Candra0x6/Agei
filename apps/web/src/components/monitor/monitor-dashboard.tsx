"use client";

import { motion } from "motion/react";
import { type ReactNode, useMemo, useState } from "react";
import type { ActionSummary, Address, Agent } from "@/lib/contracts";
import { isMockMode } from "@/lib/config";
import { usePorts } from "@/lib/hooks/ports-context";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton } from "@/components/feedback/skeleton";
import { AgentsRow } from "./agents-row";
import { ApprovalQueue } from "./approval-queue";
import { CallFeed } from "./call-feed";
import { McpStatus } from "./mcp-status";
import {
  computeStats,
  liveCalls,
  publishedFreeActions,
  sortAgents,
  toCallRow,
  toolNameMap,
} from "./monitor-model";
import { NetworkBanner } from "./network-banner";
import { SimulateMenu } from "./simulate-menu";
import { StatFigures } from "./stat-figures";
import { useMonitorCalls } from "./use-monitor-calls";

const EASE = [0.2, 0.7, 0.2, 1] as const;

function Reveal({ index, children }: { index: number; children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: EASE, delay: index * 0.07 }}
    >
      {children}
    </motion.div>
  );
}

export type MonitorDashboardProps = {
  address: Address;
  agents: readonly Agent[];
  actions: readonly ActionSummary[];
};

export function MonitorDashboard({ address, agents, actions }: MonitorDashboardProps) {
  const { api } = usePorts();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const calls = useMonitorCalls();

  const sorted = useMemo(() => sortAgents(agents), [agents]);
  const selected =
    sorted.find((agent) => agent.id === selectedId) ??
    sorted.find((agent) => agent.status === "active" && agent.delegateMode === "managed") ??
    sorted[0] ??
    null;
  const published = useMemo(() => publishedFreeActions(actions), [actions]);
  const tools = useMemo(() => toolNameMap(actions), [actions]);

  const executions = calls.data;
  const statsAt = calls.dataUpdatedAt;
  const stats = useMemo(() => (executions ? computeStats(executions, statsAt) : null), [executions, statsAt]);
  const rows = useMemo(
    () => (executions ? liveCalls(executions).map((execution) => toCallRow(execution, tools)) : undefined),
    [executions, tools],
  );

  const callsFailure = calls.isError ? (
    <ErrorState
      compact
      error={calls.error}
      onRetry={() => void calls.refetch()}
      retrying={calls.isFetching}
    />
  ) : null;

  return (
    <div className="flex flex-col gap-8">
      <NetworkBanner />
      <Reveal index={0}>
        <McpStatus
          owner={address}
          agents={sorted}
          selected={selected}
          onSelect={setSelectedId}
          probe={api.agents.tools}
        />
      </Reveal>
      <Reveal index={1}>
        <ApprovalQueue />
      </Reveal>
      {calls.isError ? null : (
        <Reveal index={2}>{stats ? <StatFigures stats={stats} /> : <Skeleton className="paper-card h-60" />}</Reveal>
      )}
      <Reveal index={3}>
        <AgentsRow owner={address} agents={sorted} publishedActions={published} allActions={actions} />
      </Reveal>
      <Reveal index={4}>
        <CallFeed
          rows={rows}
          failure={callsFailure}
          actions={isMockMode ? <SimulateMenu owner={address} agentId={selected?.id ?? null} /> : null}
        />
      </Reveal>
    </div>
  );
}
