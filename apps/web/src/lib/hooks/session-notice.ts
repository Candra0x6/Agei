import { create } from "zustand";

export type SignedOutReason = "expired" | "account_changed" | "wallet_disconnected";

type SessionNoticeState = {
  reason: SignedOutReason | null;
  accountAddress: string | null;
  intentionalSignOut: boolean;
  setReason: (reason: SignedOutReason | null, accountAddress?: string | null) => void;
  setIntentionalSignOut: (value: boolean) => void;
};

export const useSessionNotice = create<SessionNoticeState>((set) => ({
  reason: null,
  accountAddress: null,
  intentionalSignOut: false,
  setReason: (reason, accountAddress = null) => set({ reason, accountAddress }),
  setIntentionalSignOut: (value) => set({ intentionalSignOut: value }),
}));
