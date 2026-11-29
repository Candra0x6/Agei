"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { config } from "@/lib/config";
import { isPortError } from "@/lib/contracts";
import { PortsProvider, useAccountSessionSync } from "@/lib/hooks";
import { createPorts } from "@/lib/ports";
import { queryKeys } from "@/lib/queries/keys";
import { hydrateMock } from "@/mocks/store";
import { MockHost } from "@/mocks/mock-host";

function createQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        if (isPortError(error) && error.code === "unauthorized") {
          void client.invalidateQueries({ queryKey: queryKeys.session });
        }
      },
    }),
    mutationCache: new MutationCache({
      onError: (error) => {
        if (isPortError(error) && error.code === "unauthorized") {
          void client.invalidateQueries({ queryKey: queryKeys.session });
        }
      },
    }),
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
        staleTime: 0,
      },
    },
  });
  return client;
}

function SessionEffects() {
  useAccountSessionSync();
  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);
  const [ports] = useState(createPorts);

  useEffect(() => {
    if (config.mode === "mock") {
      void hydrateMock();
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <PortsProvider ports={ports}>
        {children}
        <SessionEffects />
        {config.mode === "mock" ? <MockHost /> : null}
      </PortsProvider>
    </QueryClientProvider>
  );
}
