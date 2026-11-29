import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { type ExecutionResult, type PortError, toPortError, type TraceEvent } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks/ports-context";
import type { RunTestArgs } from "@/lib/ports/types";
import { queryKeys } from "./keys";

export type RunStatus = "idle" | "running" | "done" | "error" | "aborted";

export type RunTestState = {
  events: TraceEvent[];
  status: RunStatus;
  result: ExecutionResult | null;
  error: PortError | null;
};

const IDLE: RunTestState = { events: [], status: "idle", result: null, error: null };

export function useRunTest(actionId: string) {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  const [state, setState] = useState<RunTestState>(IDLE);
  const controller = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      controller.current?.abort();
    },
    [],
  );

  const run = useCallback(
    async (args: RunTestArgs): Promise<ExecutionResult | null> => {
      controller.current?.abort();
      const next = new AbortController();
      controller.current = next;
      setState({ events: [], status: "running", result: null, error: null });
      let result: ExecutionResult | null = null;
      try {
        for await (const event of api.test(actionId, args, next.signal)) {
          if (next.signal.aborted) {
            return null;
          }
          if (event.type === "done") {
            result = event.result;
          }
          setState((current) => ({ ...current, events: [...current.events, event] }));
        }
        if (next.signal.aborted) {
          return null;
        }
        setState((current) => ({ ...current, status: "done", result }));
      } catch (error) {
        if (next.signal.aborted) {
          return null;
        }
        setState((current) => ({ ...current, status: "error", error: toPortError(error) }));
        return null;
      } finally {
        void queryClient.invalidateQueries({ queryKey: queryKeys.executionsRoot });
        void queryClient.invalidateQueries({ queryKey: queryKeys.actions });
        void queryClient.invalidateQueries({ queryKey: ["analytics"] });
        void queryClient.invalidateQueries({ queryKey: queryKeys.balancesRoot });
        void queryClient.invalidateQueries({ queryKey: queryKeys.agentPermissionsRoot });
        void queryClient.invalidateQueries({ queryKey: queryKeys.approvalsRoot });
      }
      return result;
    },
    [api, actionId, queryClient],
  );

  const abort = useCallback(() => {
    controller.current?.abort();
    setState((current) => (current.status === "running" ? { ...current, status: "aborted" } : current));
  }, []);

  const reset = useCallback(() => {
    controller.current?.abort();
    setState(IDLE);
  }, []);

  return { ...state, run, abort, reset };
}

export type UseRunTest = ReturnType<typeof useRunTest>;
