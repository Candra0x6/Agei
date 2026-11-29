import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { Hex } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks/ports-context";
import { useMockReady } from "@/lib/hooks/ready";
import { queryKeys } from "./keys";

function refreshApprovalCaches(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: queryKeys.approvalsRoot });
  void queryClient.invalidateQueries({ queryKey: queryKeys.executionsRoot });
  void queryClient.invalidateQueries({ queryKey: queryKeys.agentPermissionsRoot });
  void queryClient.invalidateQueries({ queryKey: queryKeys.balancesRoot });
  void queryClient.invalidateQueries({ queryKey: queryKeys.allowanceRoot });
  void queryClient.invalidateQueries({ queryKey: queryKeys.integrations });
  void queryClient.invalidateQueries({ queryKey: ["analytics"] });
}

export function useApprovals(status: "pending" | "all" = "pending") {
  const { api } = usePorts();
  const ready = useMockReady();
  return useQuery({
    queryKey: queryKeys.approvals(status),
    queryFn: () => api.approvals.list(status),
    enabled: ready,
    refetchInterval: 5000,
  });
}

export function usePendingApprovalCount(): number {
  const query = useApprovals("pending");
  return query.data?.length ?? 0;
}

export function usePrepareApproval() {
  const { api } = usePorts();
  return useMutation({ mutationFn: (id: string) => api.approvals.prepare(id) });
}

export function useApproveApproval() {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: string; signature: Hex }) => api.approvals.approve(args.id, { signature: args.signature }),
    onSettled: () => refreshApprovalCaches(queryClient),
  });
}

export function useRejectApproval() {
  const { api } = usePorts();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.approvals.reject(id),
    onSettled: () => refreshApprovalCaches(queryClient),
  });
}
