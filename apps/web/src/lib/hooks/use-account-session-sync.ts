import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { WalletState } from "@/lib/ports/types";
import { queryKeys } from "@/lib/queries/keys";
import { usePorts } from "./ports-context";
import { useSessionNotice } from "./session-notice";
import { dropOwnerCaches } from "./use-session";

export function useAccountSessionSync(): void {
  const { wallet, api } = usePorts();
  const queryClient = useQueryClient();
  const previous = useRef<WalletState | null>(null);

  useEffect(() => {
    previous.current = wallet.getState();
    return wallet.subscribe((next) => {
      const before = previous.current;
      previous.current = next;
      if (before === null || before.status !== "connected" || before.address === undefined) {
        return;
      }
      const changedAccount = next.status === "connected" && next.address !== before.address;
      const lostAccount = next.status !== "connected" || next.accounts.length === 0;
      if (!changedAccount && !lostAccount) {
        return;
      }
      const session = queryClient.getQueryData<{ address: string } | null>(queryKeys.session);
      if (!session) {
        return;
      }
      useSessionNotice
        .getState()
        .setReason(changedAccount ? "account_changed" : "wallet_disconnected", next.address ?? null);
      void api.auth.logout().finally(() => {
        dropOwnerCaches(queryClient);
        queryClient.setQueryData(queryKeys.session, null);
      });
    });
  }, [wallet, api, queryClient]);
}
