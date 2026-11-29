"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, ExternalLink, RotateCw, TriangleAlert } from "lucide-react";
import { Banner } from "@/components/feedback/banner";
import { CodeBlock } from "@/components/feedback/code-block";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton, SkeletonRegion } from "@/components/feedback/skeleton";
import { Button } from "@/components/ui/button";
import { Stepper } from "@/components/ui/stepper";
import { isMockMode } from "@/lib/config";
import { CHAIN, ERROR_COPY, shortAddress } from "@/lib/contracts";
import { useSession, useSessionNotice, useWallet, type SignedOutReason } from "@/lib/hooks";
import {
  PHASE_ANNOUNCEMENT,
  QIE_SITE_URL,
  STAGE_NOTE,
  NOTICE_COPY,
  buildSteps,
  derivePhase,
  type LocalBusy,
  type SigninPhase,
  type SigninStage,
} from "./signin-state";

type Failure = { stage: SigninStage; error: unknown };

export type SigninScreenProps = {
  reason: SignedOutReason | null;
};

export function SigninScreen({ reason }: SigninScreenProps) {
  const router = useRouter();
  const session = useSession();
  const wallet = useWallet();
  const noticeAddress = useSessionNotice((state) => state.accountAddress);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [localBusy, setLocalBusy] = useState<LocalBusy>(null);
  const [switched, setSwitched] = useState(false);

  const { signInProgress } = session;
  const phase = derivePhase({
    sessionStatus: session.status,
    walletStatus: wallet.state.status,
    wrongNetwork: wallet.wrongNetwork,
    localBusy,
    signBusy: signInProgress.busy,
    signStep: signInProgress.step,
  });

  useEffect(() => {
    if (phase === "success") {
      router.replace("/studio");
    }
  }, [phase, router]);

  const noticeReason = session.signedOutReason ?? reason;
  const connectedAddress = wallet.state.status === "connected" ? wallet.state.address : undefined;
  const busy =
    phase === "connecting" ||
    phase === "switching" ||
    phase === "preparing" ||
    phase === "signing" ||
    phase === "verifying";

  async function runConnect() {
    setFailure(null);
    setSwitched(false);
    setLocalBusy("connect");
    try {
      await wallet.connect();
    } catch (error) {
      setFailure({ stage: "connect", error });
    } finally {
      setLocalBusy(null);
    }
  }

  async function runSwitch() {
    setFailure(null);
    setLocalBusy("switch");
    try {
      await wallet.switchChain();
      setSwitched(true);
    } catch (error) {
      setFailure({ stage: "switch", error });
    } finally {
      setLocalBusy(null);
    }
  }

  async function runSign() {
    setFailure(null);
    try {
      await session.signIn();
    } catch (error) {
      setFailure({ stage: "sign", error });
    }
  }

  function switchAccount() {
    setFailure(null);
    setSwitched(false);
    wallet.disconnect();
  }

  const retry =
    failure?.stage === "connect" ? runConnect : failure?.stage === "switch" ? runSwitch : runSign;

  return (
    <section
      aria-labelledby="signin-title"
      className="flex w-full max-w-[480px] flex-col gap-6 rounded-card border border-hairline-strong bg-surface-raised p-6 sm:p-8"
    >
      <p role="status" aria-live="polite" className="sr-only">
        {PHASE_ANNOUNCEMENT[phase]}
      </p>
      <header className="flex flex-col gap-2">
        <p className="eyebrow">Sign in</p>
        <h1
          id="signin-title"
          className="font-serif text-title font-normal tracking-[-0.03em] text-ink sm:text-[34px] sm:leading-10"
        >
          Sign in with your wallet
        </h1>
        <p className="text-body text-ink-2">
          There is no password. You prove you own an account by signing a short message. Signing is
          free and moves no funds.
        </p>
      </header>

      {phase === "loading" ? <SigninSkeleton /> : null}

      {phase !== "loading" && phase !== "success" && noticeReason ? (
        <Banner tone="warning" title={NOTICE_COPY[noticeReason].title}>
          {NOTICE_COPY[noticeReason].body}
          {noticeReason === "account_changed" && noticeAddress ? (
            <span className="mt-1 block font-mono text-[12.5px] tracking-normal text-ink">
              Your wallet now shows {shortAddress(noticeAddress)}.
            </span>
          ) : null}
        </Banner>
      ) : null}

      {phase === "no_provider" ? <NoProvider /> : null}

      {phase === "success" ? <SignedIn address={session.address} /> : null}

      {phase !== "loading" && phase !== "no_provider" && phase !== "success" ? (
        <>
          {connectedAddress ? (
            <AccountPanel
              address={connectedAddress}
              chainId={wallet.state.chainId}
              wrongNetwork={wallet.wrongNetwork}
              disabled={busy}
              onUseDifferent={switchAccount}
            />
          ) : null}

          <Stepper steps={buildSteps(phase)} aria-label="Sign-in steps" />

          {phase === "wrong_network" && !failure ? (
            <Banner tone="info" title="Your wallet is on another network">
              {wallet.state.chainId ? `It is on chain ${wallet.state.chainId}. ` : ""}
              Agei works on {CHAIN.name} (chain {CHAIN.id}). Switching changes only the network
              your wallet uses.
            </Banner>
          ) : null}

          {switched && phase === "ready_to_sign" && !failure ? (
            <Banner tone="info" title={`Network switched to QIE ${CHAIN.id}`}>
              One step left: sign the message.
            </Banner>
          ) : null}

          {(phase === "signing" || phase === "verifying") && signInProgress.message ? (
            <div className="flex flex-col gap-2">
              <CodeBlock
                code={signInProgress.message}
                label="The exact message you are signing"
                copyable={false}
                wrap
                maxHeight={220}
              />
              <p className="text-control text-ink-3">
                Check that the account matches, then approve in your wallet.
              </p>
            </div>
          ) : null}

          {failure ? (
            <ErrorState
              compact
              error={failure.error}
              note={STAGE_NOTE[failure.stage]}
              onRetry={retry}
            />
          ) : (
            <PrimaryAction
              phase={phase}
              onConnect={runConnect}
              onSwitch={runSwitch}
              onSign={runSign}
            />
          )}

          {isMockMode ? (
            <p className="text-control text-ink-3">
              Mock mode: switch between the two demo accounts, or force a failure, from the MOCK
              panel at the bottom left.
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function PrimaryAction({
  phase,
  onConnect,
  onSwitch,
  onSign,
}: {
  phase: SigninPhase;
  onConnect: () => void;
  onSwitch: () => void;
  onSign: () => void;
}) {
  const fill = "w-full sm:w-auto";
  switch (phase) {
    case "disconnected":
      return (
        <Button size="lg" dot className={fill} onClick={onConnect}>
          Connect wallet
        </Button>
      );
    case "connecting":
      return (
        <Button size="lg" className={fill} loading loadingLabel="Waiting for your wallet">
          Connect wallet
        </Button>
      );
    case "wrong_network":
      return (
        <Button size="lg" dot className={fill} onClick={onSwitch}>
          Switch network
        </Button>
      );
    case "switching":
      return (
        <Button size="lg" className={fill} loading loadingLabel="Switching network">
          Switch network
        </Button>
      );
    case "ready_to_sign":
      return (
        <Button size="lg" dot className={fill} onClick={onSign}>
          Sign message
        </Button>
      );
    case "preparing":
      return (
        <Button size="lg" className={fill} loading loadingLabel="Preparing the message">
          Sign message
        </Button>
      );
    case "signing":
      return (
        <Button size="lg" className={fill} loading loadingLabel="Waiting for your signature">
          Sign message
        </Button>
      );
    case "verifying":
      return (
        <Button size="lg" className={fill} loading loadingLabel="Verifying signature">
          Sign message
        </Button>
      );
    default:
      return null;
  }
}

function AccountPanel({
  address,
  chainId,
  wrongNetwork,
  disabled,
  onUseDifferent,
}: {
  address: string;
  chainId: number | undefined;
  wrongNetwork: boolean;
  disabled: boolean;
  onUseDifferent: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-card border border-hairline bg-surface px-4 py-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="mono-label">Connected account</p>
          <p className="break-anywhere font-mono text-[13px] tracking-normal text-ink">{address}</p>
        </div>
        {wrongNetwork ? (
          <span className="inline-flex h-7 w-fit shrink-0 items-center gap-1.5 rounded-pill border border-dashed border-ink px-2.5 font-mono text-label uppercase leading-none tracking-[0.04em] text-ink">
            <TriangleAlert aria-hidden="true" className="size-3" />
            Chain {chainId ?? "unknown"}
          </span>
        ) : (
          <span className="inline-flex h-7 w-fit shrink-0 items-center gap-1.5 rounded-pill border border-hairline-strong px-2.5 font-mono text-label uppercase leading-none tracking-[0.04em] text-ink-2">
            <i aria-hidden="true" className="size-1 rounded-full bg-ink" />
            {CHAIN.name} {CHAIN.id}
          </span>
        )}
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="self-start"
        disabled={disabled}
        onClick={onUseDifferent}
      >
        Use a different account
      </Button>
    </div>
  );
}

function NoProvider() {
  const copy = ERROR_COPY.wallet_missing;
  return (
    <div className="flex flex-col gap-4">
      <Banner tone="warning" title="Install the QIE Wallet">
        {copy.message} {copy.hint}
      </Banner>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button asChild size="lg" dot className="w-full sm:w-auto">
          <a href={QIE_SITE_URL} target="_blank" rel="noopener noreferrer">
            Find the QIE Wallet
            <ExternalLink aria-hidden="true" />
          </a>
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="w-full sm:w-auto"
          onClick={() => window.location.reload()}
        >
          <RotateCw aria-hidden="true" />
          Check again
        </Button>
      </div>
      {isMockMode ? (
        <p className="text-control text-ink-3">
          Mock mode: set the wallet provider back to present in the MOCK panel at the bottom left.
        </p>
      ) : null}
    </div>
  );
}

function SignedIn({ address }: { address: string | undefined }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-pill-ink">
          <Check aria-hidden="true" className="size-4" strokeWidth={3} />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-body font-semibold text-ink">You are signed in</p>
          {address ? (
            <p className="break-anywhere font-mono text-[13px] tracking-normal text-ink-2">
              {address}
            </p>
          ) : null}
          <p className="text-control text-ink-3">Opening the studio.</p>
        </div>
      </div>
      <Button asChild size="lg" dot className="w-full sm:w-auto">
        <Link href="/studio">Open the studio now</Link>
      </Button>
    </div>
  );
}

function SigninSkeleton() {
  return (
    <SkeletonRegion label="Loading the sign-in page" className="flex flex-col gap-4">
      <Skeleton className="h-16 w-full rounded-card" />
      <Skeleton className="h-28 w-full rounded-card" />
      <Skeleton className="h-[41px] w-40 rounded-pill" />
    </SkeletonRegion>
  );
}
