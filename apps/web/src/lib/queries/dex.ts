import { useQuery } from "@tanstack/react-query";
import { DEFAULT_SLIPPAGE_BPS } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks/ports-context";
import { useMockReady } from "@/lib/hooks/ready";
import { queryKeys } from "./keys";

export function useSwapQuote(amountInAtomic: bigint | null, slippageBps: number = DEFAULT_SLIPPAGE_BPS) {
  const { api } = usePorts();
  const ready = useMockReady();
  return useQuery({
    queryKey: queryKeys.swapQuote(amountInAtomic?.toString() ?? "", slippageBps),
    queryFn: () => {
      if (amountInAtomic === null) {
        throw new Error("useSwapQuote needs an amount.");
      }
      return api.dex.quote({ amountInAtomic, slippageBps });
    },
    enabled: ready && amountInAtomic !== null && amountInAtomic > 0n,
    retry: false,
  });
}
