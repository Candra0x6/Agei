import type { Ports } from "@/lib/ports/types";
import { createMockApi } from "./api";
import { createMockChain } from "./chain";
import { createMockMcp } from "./mcp";
import { createMockWallet } from "./wallet";

export function createMockPorts(): Ports {
  return {
    wallet: createMockWallet(),
    chain: createMockChain(),
    api: createMockApi(),
    mcp: createMockMcp(),
  };
}
