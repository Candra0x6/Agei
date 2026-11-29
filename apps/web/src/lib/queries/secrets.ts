import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { usePorts } from "@/lib/hooks/ports-context";
import { useMockReady } from "@/lib/hooks/ready";
import { queryKeys } from "./keys";

export function useSecrets() {
  const { api } = usePorts();
  const ready = useMockReady();
  return useQuery({ queryKey: queryKeys.secrets, queryFn: () => api.secrets.list(), enabled: ready });
}

export function usePutSecret() {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: { name: string; value: string }) => api.secrets.put(args.name, args.value),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.secrets }),
  });
}

export function useDeleteSecret() {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api.secrets.delete(name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.secrets }),
  });
}
