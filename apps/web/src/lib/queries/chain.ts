import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { type Address, CHAIN, TOKENS } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks/ports-context";
import { useMockReady } from "@/lib/hooks/ready";
import { queryKeys } from "./keys";

export type GrantArgs = { owner: Address; agent: Address; token?: Address };

export function useAllowance(owner: Address | undefined, token: Address = TOKENS.QUSDC.address) {
  const { chain } = usePorts();
  const ready = useMockReady();
  return useQuery({
    queryKey: queryKeys.allowance(owner ?? "", token),
    queryFn: () => {
      if (owner === undefined) {
        throw new Error("useAllowance needs an owner.");
      }
      return chain.readAllowance({ owner, token });
    },
    enabled: ready && owner !== undefined,
    refetchInterval: 5000,
    retry: false,
  });
}

export function useGrant(args: GrantArgs | null) {
  const { chain } = usePorts();
  const ready = useMockReady();
  const token = args?.token ?? TOKENS.QUSDC.address;
  return useQuery({
    queryKey: queryKeys.grant({ owner: args?.owner ?? "", agent: args?.agent ?? "", token }),
    queryFn: () => {
      if (args === null) {
        throw new Error("useGrant needs arguments.");
      }
      return chain.readGrant({ ...args, token });
    },
    enabled: ready && args !== null,
    refetchInterval: 5000,
    retry: false,
  });
}

export function useBalances(address: Address | undefined) {
  const { chain } = usePorts();
  const ready = useMockReady();
  return useQuery({
    queryKey: queryKeys.balances(address ?? ""),
    queryFn: () => {
      if (address === undefined) {
        throw new Error("useBalances needs an address.");
      }
      return chain.readBalances(address);
    },
    enabled: ready && address !== undefined,
    refetchInterval: 5000,
    retry: false,
  });
}

export function useBlockNumber() {
  const { chain } = usePorts();
  const ready = useMockReady();
  return useQuery({
    queryKey: queryKeys.blockNumber,
    queryFn: () => chain.getBlockNumber(),
    enabled: ready,
    refetchInterval: CHAIN.blockTimeMs,
    retry: false,
  });
}

export function useInvalidateChain() {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.allowanceRoot }),
      queryClient.invalidateQueries({ queryKey: queryKeys.grantRoot }),
      queryClient.invalidateQueries({ queryKey: queryKeys.balancesRoot }),
      queryClient.invalidateQueries({ queryKey: queryKeys.agentPermissionsRoot }),
      queryClient.invalidateQueries({ queryKey: queryKeys.integrations }),
      queryClient.invalidateQueries({ queryKey: queryKeys.blockNumber }),
    ]);
  }, [queryClient]);
}
