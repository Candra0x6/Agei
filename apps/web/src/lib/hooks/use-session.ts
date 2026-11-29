import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { create } from "zustand";
import { CHAIN, PortError, toPortError } from "@/lib/contracts";
import { queryKeys } from "@/lib/queries/keys";
import { usePorts } from "./ports-context";
import { useMockReady } from "./ready";
import { useSessionNotice } from "./session-notice";

export type SignInStep = "idle" | "connecting" | "switching" | "requesting_nonce" | "signing" | "verifying";

type SignInProgressState = {
  step: SignInStep;
  message: string | null;
  error: PortError | null;
  update: (patch: Partial<Pick<SignInProgressState, "step" | "message" | "error">>) => void;
  reset: () => void;
};

export const useSignInProgress = create<SignInProgressState>((set) => ({
  step: "idle",
  message: null,
  error: null,
  update: (patch) => set(patch),
  reset: () => set({ step: "idle", message: null, error: null }),
}));

export function dropOwnerCaches(queryClient: QueryClient): void {
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "session" });
}

export function useSession() {
  const { wallet, api } = usePorts();
  const queryClient = useQueryClient();
  const ready = useMockReady();
  const reason = useSessionNotice((state) => state.reason);
  const progress = useSignInProgress();

  const query = useQuery({
    queryKey: queryKeys.session,
    queryFn: () => api.auth.session(),
    enabled: ready,
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const signInMutation = useMutation({
    mutationFn: async () => {
      const { update } = useSignInProgress.getState();
      update({ step: "idle", message: null, error: null });
      try {
        let state = wallet.getState();
        if (state.status === "no_provider") {
          throw new PortError("wallet_missing", "No QIE Wallet was found in this browser.");
        }
        if (state.status !== "connected") {
          update({ step: "connecting" });
          await wallet.connect();
          state = wallet.getState();
        }
        if (state.chainId !== CHAIN.id) {
          update({ step: "switching" });
          await wallet.switchChain();
          state = wallet.getState();
        }
        const address = state.address;
        if (address === undefined) {
          throw new PortError("wallet_missing", "The wallet did not share an account.");
        }
        update({ step: "requesting_nonce" });
        const challenge = await api.auth.nonce(address);
        update({ step: "signing", message: challenge.message });
        const signature = await wallet.signMessage(challenge.message);
        update({ step: "verifying" });
        await api.auth.verify({ address, message: challenge.message, signature });
        dropOwnerCaches(queryClient);
        queryClient.setQueryData(queryKeys.session, { address });
        useSessionNotice.getState().setReason(null);
        useSessionNotice.getState().setIntentionalSignOut(false);
        update({ step: "idle", message: null, error: null });
      } catch (error) {
        update({ step: "idle", error: toPortError(error) });
        throw error;
      }
    },
  });

  const signOutMutation = useMutation({
    mutationFn: async () => {
      useSessionNotice.getState().setIntentionalSignOut(true);
      await api.auth.logout();
      dropOwnerCaches(queryClient);
      queryClient.setQueryData(queryKeys.session, null);
      useSessionNotice.getState().setReason(null);
    },
  });

  const status: "loading" | "signed_out" | "signed_in" =
    !ready || query.isPending ? "loading" : query.data ? "signed_in" : "signed_out";

  const previousStatus = useRef(status);
  useEffect(() => {
    if (previousStatus.current === "signed_in" && status === "signed_out") {
      const notice = useSessionNotice.getState();
      if (notice.reason === null && !notice.intentionalSignOut) {
        notice.setReason("expired");
      }
    }
    previousStatus.current = status;
  }, [status]);

  const signIn = useCallback(() => signInMutation.mutateAsync(), [signInMutation]);
  const signOut = useCallback(() => signOutMutation.mutateAsync(), [signOutMutation]);

  return {
    status,
    address: query.data?.address,
    signedOutReason: status === "signed_out" ? reason : null,
    signIn,
    signOut,
    signInProgress: {
      step: progress.step,
      message: progress.message,
      error: progress.error,
      busy: signInMutation.isPending,
      reset: progress.reset,
    },
  };
}

export type UseSession = ReturnType<typeof useSession>;
