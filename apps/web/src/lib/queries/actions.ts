import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Action, ActionGraph, ActionSummary } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks/ports-context";
import { useMockReady } from "@/lib/hooks/ready";
import { queryKeys } from "./keys";

export function useComponents() {
  const { api } = usePorts();
  const ready = useMockReady();
  return useQuery({
    queryKey: queryKeys.components,
    queryFn: () => api.components(),
    enabled: ready,
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useActions() {
  const { api } = usePorts();
  const ready = useMockReady();
  return useQuery({ queryKey: queryKeys.actions, queryFn: () => api.actions.list(), enabled: ready });
}

export function useAction(id: string | undefined) {
  const { api } = usePorts();
  const ready = useMockReady();
  return useQuery({
    queryKey: queryKeys.action(id ?? ""),
    queryFn: () => api.actions.get(id ?? ""),
    enabled: ready && id !== undefined,
  });
}

export function useCreateAction() {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: { name: string; description: string }) => api.actions.create(args),
    onSuccess: (action) => {
      queryClient.setQueryData(queryKeys.action(action.id), action);
      void queryClient.invalidateQueries({ queryKey: queryKeys.actions });
    },
  });
}

export function useSaveDraft(id: string) {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: { graph: ActionGraph; baseRevision: number }) => api.actions.saveDraft(id, args),
    onSuccess: ({ revision }, variables) => {
      queryClient.setQueryData<Action>(queryKeys.action(id), (current) =>
        current ? { ...current, draftGraph: variables.graph, revision } : current,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.actions });
    },
  });
}

export function usePatchAction(id: string) {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: { name?: string; description?: string }) => api.actions.patch(id, args),
    onSuccess: (action) => {
      queryClient.setQueryData(queryKeys.action(id), action);
      void queryClient.invalidateQueries({ queryKey: queryKeys.actions });
    },
  });
}

export function useDuplicateAction() {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.actions.duplicate(id),
    onSuccess: (action) => {
      queryClient.setQueryData(queryKeys.action(action.id), action);
      void queryClient.invalidateQueries({ queryKey: queryKeys.actions });
    },
  });
}

export function useDeleteAction() {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.actions.remove(id),
    onSuccess: (_result, id) => {
      queryClient.removeQueries({ queryKey: queryKeys.action(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.actions });
    },
  });
}

export function actionSummaryOf(action: Action): ActionSummary {
  return {
    id: action.id,
    slug: action.slug,
    name: action.name,
    status: action.status,
    executionCount: action.executionCount,
    revenueAtomic24h: action.revenueAtomic24h,
    pricing: action.pricing,
    updatedAt: action.updatedAt,
  };
}
