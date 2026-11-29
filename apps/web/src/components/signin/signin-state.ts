import { CHAIN } from "@/lib/contracts";
import type { StepItem } from "@/components/ui/stepper";
import type { SignedOutReason, SignInStep } from "@/lib/hooks";
import type { WalletStatus } from "@/lib/ports";

export const QIE_SITE_URL = "https://qie.digital";

export type SigninStage = "connect" | "switch" | "sign";
export type LocalBusy = "connect" | "switch" | null;

export type SigninPhase =
  | "loading"
  | "no_provider"
  | "disconnected"
  | "connecting"
  | "wrong_network"
  | "switching"
  | "ready_to_sign"
  | "preparing"
  | "signing"
  | "verifying"
  | "success";

export type SigninPhaseInput = {
  sessionStatus: "loading" | "signed_out" | "signed_in";
  walletStatus: WalletStatus;
  wrongNetwork: boolean;
  localBusy: LocalBusy;
  signBusy: boolean;
  signStep: SignInStep;
};

const SIGN_STEP_PHASE: Record<SignInStep, SigninPhase> = {
  idle: "preparing",
  connecting: "connecting",
  switching: "switching",
  requesting_nonce: "preparing",
  signing: "signing",
  verifying: "verifying",
};

export function derivePhase(input: SigninPhaseInput): SigninPhase {
  if (input.sessionStatus === "loading") return "loading";
  if (input.sessionStatus === "signed_in") return "success";
  if (input.signBusy) return SIGN_STEP_PHASE[input.signStep];
  if (input.localBusy === "connect") return "connecting";
  if (input.localBusy === "switch") return "switching";
  if (input.walletStatus === "no_provider") return "no_provider";
  if (input.walletStatus === "connecting") return "connecting";
  if (input.walletStatus === "disconnected") return "disconnected";
  return input.wrongNetwork ? "wrong_network" : "ready_to_sign";
}

export const PHASE_ANNOUNCEMENT: Record<SigninPhase, string> = {
  loading: "Loading the sign-in page.",
  no_provider: "No QIE Wallet was found in this browser.",
  disconnected: "Connect your wallet to continue.",
  connecting: "Waiting for your wallet to share an account.",
  wrong_network: "Your wallet is on another network. Switch to QIE to continue.",
  switching: "Waiting for your wallet to switch networks.",
  ready_to_sign: "Your wallet is ready. Sign the message to continue.",
  preparing: "Preparing the message to sign.",
  signing: "Waiting for your signature in the wallet.",
  verifying: "Verifying your signature.",
  success: "Signed in. Opening the studio.",
};

const CONNECTED_PHASES: readonly SigninPhase[] = [
  "wrong_network",
  "switching",
  "ready_to_sign",
  "preparing",
  "signing",
  "verifying",
  "success",
];
const NETWORK_DONE_PHASES: readonly SigninPhase[] = [
  "ready_to_sign",
  "preparing",
  "signing",
  "verifying",
  "success",
];
const SIGN_CURRENT_PHASES: readonly SigninPhase[] = [
  "ready_to_sign",
  "preparing",
  "signing",
  "verifying",
];

export function buildSteps(phase: SigninPhase): StepItem[] {
  const blocked = phase === "no_provider";
  const connectState: StepItem["state"] = CONNECTED_PHASES.includes(phase)
    ? "done"
    : blocked
      ? "blocked"
      : "current";
  const networkState: StepItem["state"] = NETWORK_DONE_PHASES.includes(phase)
    ? "done"
    : phase === "wrong_network" || phase === "switching"
      ? "current"
      : blocked
        ? "blocked"
        : "todo";
  const signState: StepItem["state"] =
    phase === "success"
      ? "done"
      : SIGN_CURRENT_PHASES.includes(phase)
        ? "current"
        : blocked
          ? "blocked"
          : "todo";
  return [
    {
      id: "connect",
      label: "Connect your wallet",
      description: "Share your address with this page. No funds move.",
      state: connectState,
    },
    {
      id: "network",
      label: "Use the QIE network",
      description: `Agei works on ${CHAIN.name}, chain ${CHAIN.id}.`,
      state: networkState,
    },
    {
      id: "sign",
      label: "Sign a message",
      description: "Prove you own the account. Signing is free and moves no funds.",
      state: signState,
    },
  ];
}

export const NOTICE_COPY: Record<SignedOutReason, { title: string; body: string }> = {
  expired: {
    title: "Your session expired",
    body: "For your safety the studio signs you out after a while. Nothing was lost or charged. Sign in again to continue.",
  },
  account_changed: {
    title: "Your wallet account changed",
    body: "The account in your wallet is not the one you signed in with, so the session was closed. Sign in with the account you want to use now.",
  },
  wallet_disconnected: {
    title: "Your wallet disconnected",
    body: "The wallet stopped sharing an account with this page, so the session was closed. Connect it again and sign in.",
  },
};

export const STAGE_NOTE: Record<SigninStage, string> = {
  connect: "No account was shared and nothing was stored.",
  switch: "Your wallet stays on its current network.",
  sign: "Nothing was stored and you are not signed in.",
};

export function parseReason(value: string | string[] | undefined): SignedOutReason | null {
  const single = Array.isArray(value) ? value[0] : value;
  if (single === "expired" || single === "account_changed" || single === "wallet_disconnected") {
    return single;
  }
  return null;
}
