import {
  buildApprove,
  buildRevokeAll,
  buildRevokeGrant,
  buildSetAssetOut,
  buildSetGrant,
  buildTransfer,
  buildSetRecipient,
  createQiePublicClient,
  getBlockNumber,
  readAllowance,
  readBalances,
  readGrant,
  simulate,
  toGrantState,
  waitForReceipt,
  type QiePublicClient,
} from "@agei/chain";
import { type Address, type Agent, getProfile, isPortError, PortError, TOKENS, ZERO_ADDRESS } from "@/lib/contracts";
import type { ChainPort, GateDeployment } from "../types";

export type LiveChainDeps = {
  listAgents: () => Promise<Agent[]>;
};

function rpcFailure(error: unknown): PortError {
  if (isPortError(error)) {
    return error;
  }
  return new PortError("rpc_unavailable", "The QIE RPC did not answer.", {
    details: { cause: error instanceof Error ? error.name : "unknown" },
  });
}

function deployment(): GateDeployment {
  const profile = getProfile();
  return {
    chainId: profile.chainId,
    address: profile.gate ?? ZERO_ADDRESS,
    isDeployed: profile.isReady,
    mock: false,
  };
}

export function createLiveChain({ listAgents }: LiveChainDeps): ChainPort {
  let client: QiePublicClient | null = null;

  function publicClient(): QiePublicClient {
    client ??= createQiePublicClient();
    return client;
  }

  async function read<T>(task: (client: QiePublicClient) => Promise<T>): Promise<T> {
    try {
      return await task(publicClient());
    } catch (error) {
      throw rpcFailure(error);
    }
  }

  async function listsFor(agent: Address): Promise<{ recipients: Address[]; assetsOut: Address[] }> {
    const wanted = agent.toLowerCase();
    const agents = await listAgents();
    const found = agents.find((candidate) => candidate.delegateAddress.toLowerCase() === wanted);
    return { recipients: found?.grant.recipients ?? [], assetsOut: found?.grant.assetsOut ?? [] };
  }

  return {
    deployment: deployment(),
    getBlockNumber: () => read((rpc) => getBlockNumber(rpc)),
    readBalances: (address) => read((rpc) => readBalances(rpc, address)),
    readAllowance: (args) => read((rpc) => readAllowance(rpc, args)),
    async readGrant(args) {
      const token = args.token ?? TOKENS.QUSDC.address;
      const [snapshot, lists] = await Promise.all([
        read((rpc) => readGrant(rpc, { owner: args.owner, agent: args.agent, token })),
        listsFor(args.agent),
      ]);
      return toGrantState(snapshot, lists);
    },
    buildApprove: (args) => buildApprove(args),
    buildSetGrant: (args) => buildSetGrant(args),
    buildRevokeGrant: (args) => buildRevokeGrant(args),
    buildRevokeAll: (args) => buildRevokeAll(args),
    buildSetRecipient: (args) => buildSetRecipient(args),
    buildSetAssetOut: (args) => buildSetAssetOut(args),
    buildTransfer: (args) => buildTransfer(args),
    simulate: (request, from) => read((rpc) => simulate(rpc, request, from)),
    async waitForReceipt(hash) {
      const result = await read((rpc) => waitForReceipt(rpc, hash));
      if (result.status === "timeout") {
        throw new PortError("settlement_pending", "The transaction was sent but did not confirm in time.", {
          details: { hash },
        });
      }
      return { status: result.status, blockNumber: result.blockNumber };
    },
  };
}
