import { create } from "zustand";
import { CHAIN, PortError } from "@/lib/contracts";

const CHAIN_LINE = /^Chain:\s*(.+?)\s+(\d+)\s*$/m;

type ServerNetworkState = {
  chainId: number | null;
  name: string | null;
  record: (chainId: number, name: string) => void;
};

export const useServerNetwork = create<ServerNetworkState>((set) => ({
  chainId: null,
  name: null,
  record: (chainId, name) => set({ chainId, name }),
}));

export function assertServerNetwork(message: string): void {
  const match = CHAIN_LINE.exec(message);
  if (match === null) {
    return;
  }
  const name = match[1] ?? "";
  const chainId = Number(match[2]);
  useServerNetwork.getState().record(chainId, name);
  if (chainId !== CHAIN.id) {
    throw new PortError(
      "wrong_network",
      `The Agei server runs on ${name} (chain ${chainId}), but this app is set to ${CHAIN.name} (chain ${CHAIN.id}). Set NEXT_PUBLIC_QIE_NETWORK and QIE_NETWORK to the same network.`,
      { details: { serverChainId: chainId, clientChainId: CHAIN.id } },
    );
  }
}
