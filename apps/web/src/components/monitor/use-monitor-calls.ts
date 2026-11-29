"use client";

import { useQuery } from "@tanstack/react-query";
import { usePorts } from "@/lib/hooks/ports-context";
import { useMockReady } from "@/lib/hooks/ready";
import { queryKeys } from "@/lib/queries";

const CALL_LIMIT = 100;
const REFRESH_MS = 4000;

export function useMonitorCalls() {
  const { api } = usePorts();
  const ready = useMockReady();
  return useQuery({
    queryKey: [...queryKeys.executionsRoot, "monitor"] as const,
    queryFn: async () => (await api.executions.list({ limit: CALL_LIMIT })).items,
    enabled: ready,
    refetchInterval: REFRESH_MS,
    retry: false,
  });
}
