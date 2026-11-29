"use client";

import { createContext, type ReactNode, useContext, useMemo } from "react";
import {
  connectedIntegrationIds,
  type GraphProblem,
  type ProblemCode,
  validateGraph,
} from "@/lib/contracts";
import { useIntegrations } from "@/lib/queries";
import { useBuilderStore } from "@/stores/builder";
import { useStudioStore } from "./studio-store";

export type NodeProblem = { code: ProblemCode | "server"; message: string };

export type StudioValidation = {
  ok: boolean;
  problems: readonly GraphProblem[];
  problemByNode: ReadonlyMap<string, NodeProblem>;
};

const FUNDS_PROBLEMS: readonly ProblemCode[] = [
  "integration_not_connected",
  "write_node_limit",
  "work_after_write",
  "payment_with_write",
];

const ValidationContext = createContext<StudioValidation | null>(null);

export function StudioValidationProvider({ children }: { children: ReactNode }) {
  const graph = useBuilderStore((state) => state.graph);
  const serverProblems = useStudioStore((state) => state.serverProblems);
  const integrations = useIntegrations();
  const listing = integrations.data;

  const value = useMemo<StudioValidation>(() => {
    const connected = listing === undefined ? undefined : connectedIntegrationIds(listing.integrations);
    const result = validateGraph(graph, connected === undefined ? {} : { connectedIntegrations: connected });
    const problemByNode = new Map<string, NodeProblem>();
    for (const problem of result.problems) {
      if (problem.nodeId === undefined) {
        continue;
      }
      const current = problemByNode.get(problem.nodeId);
      const replaces =
        current === undefined ||
        (current.code !== "server" &&
          !FUNDS_PROBLEMS.includes(current.code) &&
          FUNDS_PROBLEMS.includes(problem.code));
      if (replaces) {
        problemByNode.set(problem.nodeId, { code: problem.code, message: problem.message });
      }
    }
    for (const [nodeId, message] of Object.entries(serverProblems)) {
      if (!problemByNode.has(nodeId)) {
        problemByNode.set(nodeId, { code: "server", message });
      }
    }
    return { ok: result.ok, problems: result.problems, problemByNode };
  }, [graph, serverProblems, listing]);

  return <ValidationContext.Provider value={value}>{children}</ValidationContext.Provider>;
}

export function useStudioValidation(): StudioValidation {
  const value = useContext(ValidationContext);
  if (value === null) {
    throw new Error("useStudioValidation must be used inside <StudioValidationProvider>.");
  }
  return value;
}
