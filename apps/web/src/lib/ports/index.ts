import { config } from "@/lib/config";
import { createMockPorts } from "../../mocks/create-mock-ports";
import { createLiveApi } from "./live/api";
import { createLiveChain } from "./live/chain";
import { createLiveMcp } from "./live/mcp";
import { createLiveWallet } from "./live/wallet";
import type { Ports } from "./types";

export { PortsProvider, usePorts } from "@/lib/hooks/ports-context";
export { ApiError } from "./live/api-error";
export type * from "./types";

function createLivePorts(): Ports {
  const api = createLiveApi();
  return {
    wallet: createLiveWallet(),
    chain: createLiveChain({ listAgents: () => api.agents.list() }),
    api,
    mcp: createLiveMcp(),
  };
}

export function createPorts(): Ports {
  return config.mode === "live" ? createLivePorts() : createMockPorts();
}
