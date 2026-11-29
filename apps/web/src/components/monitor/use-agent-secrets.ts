"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import type { AgentSecret, CreateAgentArgs } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks/ports-context";
import { queryKeys } from "@/lib/queries";

export function useAgentSecrets() {
  const { api } = usePorts();
  const queryClient = useQueryClient();

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.agents });
    void queryClient.invalidateQueries({ queryKey: queryKeys.agentPermissionsRoot });
    void queryClient.invalidateQueries({ queryKey: queryKeys.grantRoot });
  }, [queryClient]);

  const create = useCallback(
    async (args: CreateAgentArgs): Promise<AgentSecret> => {
      const result = await api.agents.create(args);
      refresh();
      return result;
    },
    [api, refresh],
  );

  const regenerate = useCallback(
    async (id: string): Promise<AgentSecret> => {
      const result = await api.agents.regenerateKey(id);
      refresh();
      return result;
    },
    [api, refresh],
  );

  const sync = useCallback(
    async (id: string) => {
      const agent = await api.agents.sync(id);
      refresh();
      return agent;
    },
    [api, refresh],
  );

  return { create, regenerate, sync, refresh };
}
