import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { AnalyticsRange, ListExecutionsFilters } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks/ports-context";
import { useMockReady } from "@/lib/hooks/ready";
import { queryKeys } from "./keys";

export function useExecutions(filters: Omit<ListExecutionsFilters, "cursor"> = {}) {
  const { api } = usePorts();
  const ready = useMockReady();
  return useInfiniteQuery({
    queryKey: queryKeys.executions(filters),
    queryFn: ({ pageParam }) => api.executions.list({ ...filters, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: ready,
  });
}

export function useExecution(id: string | undefined) {
  const { api } = usePorts();
  const ready = useMockReady();
  return useQuery({
    queryKey: queryKeys.execution(id ?? ""),
    queryFn: () => api.executions.get(id ?? ""),
    enabled: ready && id !== undefined,
  });
}

export function useAnalytics(args: { actionId?: string; range: AnalyticsRange }) {
  const { api } = usePorts();
  const ready = useMockReady();
  return useQuery({
    queryKey: queryKeys.analytics(args),
    queryFn: () => api.analytics(args),
    enabled: ready,
  });
}
