import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { Action } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks/ports-context";
import { useMockReady } from "@/lib/hooks/ready";
import { queryKeys } from "./keys";

function refreshAfterLifecycle(queryClient: QueryClient, id: string, action?: Action): void {
  if (action) {
    queryClient.setQueryData(queryKeys.action(id), action);
  } else {
    void queryClient.invalidateQueries({ queryKey: queryKeys.action(id) });
  }
  void queryClient.invalidateQueries({ queryKey: queryKeys.actions });
  void queryClient.invalidateQueries({ queryKey: queryKeys.versions(id) });
}

export function usePublish(id: string) {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.publish.publish(id),
    onSuccess: () => refreshAfterLifecycle(queryClient, id),
  });
}

export function usePause(id: string) {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.publish.pause(id),
    onSuccess: (action) => refreshAfterLifecycle(queryClient, id, action),
  });
}

export function useResume(id: string) {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.publish.resume(id),
    onSuccess: (action) => refreshAfterLifecycle(queryClient, id, action),
  });
}

export function useUnpublish(id: string) {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.publish.unpublish(id),
    onSuccess: (action) => refreshAfterLifecycle(queryClient, id, action),
  });
}

export function useVersions(id: string | undefined) {
  const { api } = usePorts();
  const ready = useMockReady();
  return useQuery({
    queryKey: queryKeys.versions(id ?? ""),
    queryFn: () => api.publish.versions(id ?? ""),
    enabled: ready && id !== undefined,
  });
}
