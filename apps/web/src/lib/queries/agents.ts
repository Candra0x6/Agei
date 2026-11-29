import { useEffect, useRef } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import type { AgentSecret, CreateAgentArgs } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks/ports-context";
import { useMockReady } from "@/lib/hooks/ready";
import type { PatchAgentArgs } from "@/lib/ports/types";
import { queryKeys } from "./keys";

function refreshAgentCaches(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: queryKeys.agents });
  void queryClient.invalidateQueries({ queryKey: queryKeys.agentPermissionsRoot });
  void queryClient.invalidateQueries({ queryKey: queryKeys.grantRoot });
}

export function useAgents() {
  const { api } = usePorts();
  const ready = useMockReady();
  return useQuery({ queryKey: queryKeys.agents, queryFn: () => api.agents.list(), enabled: ready });
}

export function useAgentPermissions(id: string | undefined) {
  const { api } = usePorts();
  const ready = useMockReady();
  return useQuery({
    queryKey: queryKeys.agentPermissions(id ?? ""),
    queryFn: () => api.agents.permissions(id ?? ""),
    enabled: ready && id !== undefined,
    refetchInterval: 5000,
  });
}

function useSecretMutation<TVariables>(
  mutationFn: (variables: TVariables) => Promise<AgentSecret>,
): UseMutationResult<AgentSecret, Error, TVariables> {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn,
    gcTime: 0,
    onSuccess: () => refreshAgentCaches(queryClient),
    onSettled: () => {
      timer.current = setTimeout(() => {
        if (latest.current.status === "success") latest.current.reset();
      }, 0);
    },
  });
  const latest = useRef(mutation);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    latest.current = mutation;
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  return mutation;
}

export function useCreateAgent() {
  const { api } = usePorts();
  return useSecretMutation((args: CreateAgentArgs) => api.agents.create(args));
}

export function usePatchAgent() {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: string } & PatchAgentArgs) => {
      const { id, ...patch } = args;
      return api.agents.patch(id, patch);
    },
    onSuccess: () => refreshAgentCaches(queryClient),
  });
}

export function useSyncAgent() {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.agents.sync(id),
    onSuccess: () => refreshAgentCaches(queryClient),
  });
}

export function useRevokeAgent() {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.agents.revoke(id),
    onSuccess: () => refreshAgentCaches(queryClient),
  });
}

export function useRegenerateAgentKey() {
  const { api } = usePorts();
  return useSecretMutation((id: string) => api.agents.regenerateKey(id));
}
