import { useCallback, useSyncExternalStore } from "react";
import { CHAIN } from "@/lib/contracts";
import type { WalletState } from "@/lib/ports/types";
import { usePorts } from "./ports-context";

const SERVER_WALLET_STATE: WalletState = { status: "disconnected", accounts: [] };

function getServerSnapshot(): WalletState {
  return SERVER_WALLET_STATE;
}

export function useWallet() {
  const { wallet } = usePorts();
  const state = useSyncExternalStore(wallet.subscribe, wallet.getState, getServerSnapshot);
  const wrongNetwork = state.status === "connected" && state.chainId !== CHAIN.id;
  const connect = useCallback(() => wallet.connect(), [wallet]);
  const switchChain = useCallback(() => wallet.switchChain(), [wallet]);
  const disconnect = useCallback(() => wallet.disconnect(), [wallet]);
  const selectProvider = useCallback((id: string) => wallet.selectProvider?.(id), [wallet]);
  const providers = state.providers ?? [];
  const needsPick = providers.length > 0 && state.providerId === undefined;
  return { state, wrongNetwork, connect, switchChain, disconnect, providers, providerId: state.providerId, needsPick, selectProvider };
}

export type UseWallet = ReturnType<typeof useWallet>;
