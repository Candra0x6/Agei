import { type Address, PortError } from "@agei/shared";
import { createExecutorPort } from "../executor";
import { createFacilitator } from "../x402/facilitator";
import { type ChainReader, getChainReader } from "./chain";
import { onChain } from "./chain-guard";
import type { Ports } from "./types";

export type PortsScope = { ownerAddress: Address; executionId?: string };

const NOT_ENABLED = "This capability is not enabled on this deployment yet.";

function chainOrThrow(): ChainReader {
  const reader = getChainReader();
  if (reader === null) {
    throw new PortError("rpc_unavailable", "Chain access is not configured on this server yet, so the chain could not be read.");
  }
  return reader;
}

function notEnabled(message: string = NOT_ENABLED): never {
  throw new PortError("validation_failed", message);
}

export function getPorts(scope: PortsScope): Ports {
  return {
    rpc: {
      getBalance: (address) => onChain(() => chainOrThrow().readNativeBalance(address)),
      erc20Balance: (token, address) => onChain(() => chainOrThrow().readErc20Balance(token, address)),
      call: (request) => onChain(() => chainOrThrow().call(request)),
    },
    http: {
      fetch: () => notEnabled("Outbound HTTP calls are not enabled on this deployment yet."),
      resolve: () => notEnabled("Outbound HTTP calls are not enabled on this deployment yet."),
    },
    dex: {
      quote: (request) => onChain(() => chainOrThrow().quoteSwap(request)),
    },
    qieId: {
      resolve: () => notEnabled("QIE ID lookups are not enabled on this deployment yet."),
    },
    executor: createExecutorPort(),
    x402Client: {
      pay: () => notEnabled("Paying other APIs is not enabled on this deployment yet."),
    },
    facilitator: createFacilitator(scope),
    clock: { now: () => Date.now() },
    secrets: { get: async () => undefined },
  };
}
