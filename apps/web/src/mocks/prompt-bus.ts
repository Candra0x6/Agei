import { create } from "zustand";
import type { Address, TxSummary } from "@/lib/contracts";
import { getScenario } from "./store";

export type PromptKind = "connect" | "switch_chain" | "sign_message" | "sign_typed_data" | "send_transaction";

export type WalletPromptRequest = {
  id: number;
  kind: PromptKind;
  account: Address;
  chainId: number;
  summary: TxSummary;
  rawMessage?: string;
  resolve: (approved: boolean) => void;
};

type PromptState = {
  queue: WalletPromptRequest[];
  hosts: number;
  push: (request: WalletPromptRequest) => void;
  settle: (id: number, approved: boolean) => void;
  mountHost: () => () => void;
};

export const usePromptStore = create<PromptState>((set, get) => ({
  queue: [],
  hosts: 0,
  push: (request) => set((state) => ({ queue: [...state.queue, request] })),
  settle: (id, approved) => {
    const request = get().queue.find((candidate) => candidate.id === id);
    set((state) => ({ queue: state.queue.filter((candidate) => candidate.id !== id) }));
    request?.resolve(approved);
  },
  mountHost: () => {
    set((state) => ({ hosts: state.hosts + 1 }));
    return () => set((state) => ({ hosts: Math.max(0, state.hosts - 1) }));
  },
}));

let promptCounter = 0;

export type AskWalletArgs = Omit<WalletPromptRequest, "id" | "resolve">;

export function askWallet(args: AskWalletArgs): Promise<boolean> {
  const { hosts } = usePromptStore.getState();
  if (hosts === 0 || getScenario().walletPrompt === "auto") {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    promptCounter += 1;
    usePromptStore.getState().push({ ...args, id: promptCounter, resolve });
  });
}
