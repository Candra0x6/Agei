import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { IntegrationId, IntegrationView } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks/ports-context";
import { useMockReady } from "@/lib/hooks/ready";
import { queryKeys } from "./keys";

function refreshIntegrationCaches(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: queryKeys.integrations });
  void queryClient.invalidateQueries({ queryKey: queryKeys.components });
}

export function useIntegrations() {
  const { api } = usePorts();
  const ready = useMockReady();
  return useQuery({
    queryKey: queryKeys.integrations,
    queryFn: () => api.integrations.list(),
    enabled: ready,
  });
}

export function useConnectIntegration() {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation<IntegrationView, Error, IntegrationId>({
    mutationFn: (id) => api.integrations.connect(id),
    onSuccess: () => refreshIntegrationCaches(queryClient),
  });
}

export function useDisconnectIntegration() {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation<IntegrationView, Error, IntegrationId>({
    mutationFn: (id) => api.integrations.disconnect(id),
    onSuccess: () => refreshIntegrationCaches(queryClient),
  });
}

export function useRefreshIntegration() {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation<IntegrationView, Error, IntegrationId>({
    mutationFn: (id) => api.integrations.refresh(id),
    onSuccess: () => refreshIntegrationCaches(queryClient),
  });
}
