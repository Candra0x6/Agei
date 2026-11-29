"use client";

import { type ReactNode, useState } from "react";
import { Plug } from "lucide-react";
import { type Address, CHAIN, describeError, MOCK_GATE, type PolicyView, PortError, TOKENS } from "@/lib/contracts";
import { useWallet, usePorts } from "@/lib/hooks";
import { useBalances, useExposure, usePolicies } from "@/lib/queries";
import type { PayerPrefill } from "@/lib/permissions/payer-link";
import { Banner } from "@/components/feedback/banner";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { AddressLink } from "@/components/feedback/explorer-link";
import { Skeleton, SkeletonRegion } from "@/components/feedback/skeleton";
import { PageContainer } from "@/components/shell/page-container";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { AgentsSection } from "./agents-section";
import { AllowanceSection } from "./allowance-section";
import { ApproveDialog } from "./approve-dialog";
import { CreateAgentDialog } from "./create-agent-dialog";
import { EditAgentDialog } from "./edit-agent-dialog";
import { ExposurePanel } from "./exposure-panel";
import { RemoveAllowanceDialog } from "./remove-allowance-dialog";
import { RevokeAgentDialog } from "./revoke-agent-dialog";
import { RevokeAllDialog } from "./revoke-all-dialog";

export type PayerPermissionsProps = {
  prefill: PayerPrefill | null;
  prefillProblem: string | null;
};

type DialogState =
  | { kind: "none" }
  | { kind: "approve" }
  | { kind: "remove" }
  | { kind: "create" }
  | { kind: "edit"; policy: PolicyView }
  | { kind: "revoke"; policy: PolicyView }
  | { kind: "revokeAll"; policies: readonly PolicyView[] };

const WRONG_NETWORK_REASON = "Your wallet is on the wrong network. Switch to QIE to use wallet actions.";

function Frame({ children }: { children: ReactNode }) {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="/studio/permissions"
        title="Permissions"
        description="Decide how much an AI agent may spend from your wallet. You approve a cap, then give each agent its own smaller limits. Nothing is spent until an agent calls a paid action."
      />
      {children}
    </PageContainer>
  );
}

function ConnectWalletPrompt({ connect }: { connect: () => Promise<{ address: Address }> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function onConnect() {
    setBusy(true);
    setError(null);
    try {
      await connect();
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <EmptyState
        icon={<Plug aria-hidden="true" className="size-5" />}
        title="Connect your wallet"
        description="Permissions are read from, and written to, the wallet that pays. Connect it to see what is approved and which agents may spend."
        action={
          <Button loading={busy} loadingLabel="Connecting" onClick={onConnect}>
            Connect wallet
          </Button>
        }
      />
      {error ? <ErrorState compact error={error} onRetry={onConnect} /> : null}
    </div>
  );
}

function WalletHeader({
  owner,
  wrongNetwork,
  switchChain,
}: {
  owner: Address;
  wrongNetwork: boolean;
  switchChain: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function onSwitch() {
    setBusy(true);
    setError(null);
    try {
      await switchChain();
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Connected wallet"
      className="flex flex-col gap-3 rounded-card border border-hairline bg-surface-raised p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="mono-label">Paying wallet</p>
          <AddressLink address={owner} full copy className="max-w-full" />
        </div>
        {wrongNetwork ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-6 items-center rounded-pill border border-dashed border-line px-2.5 font-mono text-label uppercase tracking-[0.04em]">
              Wrong network
            </span>
            <Button size="sm" loading={busy} loadingLabel="Switching" onClick={onSwitch}>
              Switch network
            </Button>
          </div>
        ) : (
          <span className="inline-flex h-6 items-center rounded-pill border border-ink px-2.5 font-mono text-label uppercase tracking-[0.04em]">
            {CHAIN.name} {CHAIN.id}
          </span>
        )}
      </div>
      {error ? <ErrorState compact error={error} onRetry={onSwitch} /> : null}
    </section>
  );
}

function minOf(values: readonly bigint[]): bigint {
  return values.reduce((lowest, value) => (value < lowest ? value : lowest));
}

type BodyProps = PayerPermissionsProps & {
  owner: Address;
  wrongNetwork: boolean;
  switchChain: () => Promise<void>;
};

function PayerBody({ owner, wrongNetwork, switchChain, prefill, prefillProblem }: BodyProps) {
  const { chain } = usePorts();
  const balances = useBalances(owner);
  const exposure = useExposure({ owner, delegate: owner, token: TOKENS.QUSDC.address });
  const policies = usePolicies(owner);
  const [dialog, setDialog] = useState<DialogState>({ kind: "none" });

  const blockedReason = wrongNetwork ? WRONG_NETWORK_REASON : null;
  const queries = [balances, exposure, policies];
  const failed = queries.find((query) => query.isError);

  function closeDialog(open: boolean) {
    if (!open) {
      setDialog({ kind: "none" });
    }
  }

  const allowance = exposure.data?.allowance ?? 0n;
  const qusdcBalance = balances.data?.QUSDC ?? 0n;

  let content: ReactNode;
  if (failed) {
    const retryAll = () => {
      for (const query of queries) {
        void query.refetch();
      }
    };
    content = (
      <ErrorState
        error={failed.error}
        onRetry={retryAll}
        retrying={queries.some((query) => query.isFetching)}
        note="No numbers are shown rather than old ones. Nothing was changed or charged."
      />
    );
  } else if (!balances.data || !exposure.data || !policies.data) {
    content = (
      <SkeletonRegion label="Loading your permissions" className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-32 rounded-card" />
          ))}
        </div>
        <Skeleton className="h-28 rounded-card" />
        <Skeleton className="h-64 rounded-card" />
      </SkeletonRegion>
    );
  } else {
    const qusdcPolicies = policies.data.filter((policy) => policy.token === TOKENS.QUSDC.address);
    const budgetLeft = qusdcPolicies
      .filter((policy) => policy.status === "active")
      .reduce((total, policy) => total + BigInt(policy.remainingInWindow), 0n);
    const agentsCanSpend = minOf([allowance, qusdcBalance, budgetLeft]);
    const gateNote = chain.deployment.isDeployed
      ? "Spender: the QIE Agent Gate."
      : `Spender: the QIE Agent Gate, ${MOCK_GATE.label}.`;

    content = (
      <>
        <ExposurePanel
          qusdcBalance={qusdcBalance}
          qieBalance={balances.data.QIE}
          allowance={allowance}
          agentsCanSpend={agentsCanSpend}
          gateNote={gateNote}
        />
        <AllowanceSection
          allowance={allowance}
          blockedReason={blockedReason}
          onApprove={() => setDialog({ kind: "approve" })}
          onRemove={() => setDialog({ kind: "remove" })}
        />
        <AgentsSection
          policies={qusdcPolicies}
          allowance={allowance}
          qusdcBalance={qusdcBalance}
          blockedReason={blockedReason}
          onCreate={() => setDialog({ kind: "create" })}
          onEdit={(policy) => setDialog({ kind: "edit", policy })}
          onRevoke={(policy) => setDialog({ kind: "revoke", policy })}
          onRevokeAll={(active) => setDialog({ kind: "revokeAll", policies: active })}
          onApprove={() => setDialog({ kind: "approve" })}
        />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <WalletHeader owner={owner} wrongNetwork={wrongNetwork} switchChain={switchChain} />
      {prefillProblem ? (
        <Banner tone="warning" title="This payer link could not be used">
          {prefillProblem}
        </Banner>
      ) : null}
      {prefill ? (
        <Banner
          tone="info"
          title="You opened a payer link"
          action={
            <Button
              size="sm"
              disabled={blockedReason !== null || failed !== undefined}
              onClick={() => setDialog({ kind: "create" })}
            >
              Set up an agent for it
            </Button>
          }
        >
          The publisher asks agents to pay {prefill.actionSlug}. The agent form will be prefilled with the
          publisher&apos;s address and starter limits. Approve spending first if you have not yet.
        </Banner>
      ) : null}
      {wrongNetwork ? (
        <Banner tone="warning" title="Wallet actions are paused">
          {WRONG_NETWORK_REASON} You can still read the numbers below.
        </Banner>
      ) : null}
      {content}
      {dialog.kind === "approve" ? (
        <ApproveDialog
          open
          onOpenChange={closeDialog}
          allowance={allowance}
          balance={qusdcBalance}
          blockedReason={blockedReason}
        />
      ) : null}
      {dialog.kind === "remove" ? (
        <RemoveAllowanceDialog open onOpenChange={closeDialog} blockedReason={blockedReason} />
      ) : null}
      {dialog.kind === "create" ? (
        <CreateAgentDialog
          open
          onOpenChange={closeDialog}
          owner={owner}
          prefill={prefill}
          allowance={allowance}
          blockedReason={blockedReason}
        />
      ) : null}
      {dialog.kind === "edit" ? (
        <EditAgentDialog
          open
          onOpenChange={closeDialog}
          policy={dialog.policy}
          allowance={allowance}
          blockedReason={blockedReason}
        />
      ) : null}
      {dialog.kind === "revoke" ? (
        <RevokeAgentDialog open onOpenChange={closeDialog} policy={dialog.policy} blockedReason={blockedReason} />
      ) : null}
      {dialog.kind === "revokeAll" ? (
        <RevokeAllDialog open onOpenChange={closeDialog} policies={dialog.policies} blockedReason={blockedReason} />
      ) : null}
    </div>
  );
}

export function PayerPermissions({ prefill, prefillProblem }: PayerPermissionsProps) {
  const { state, wrongNetwork, connect, switchChain } = useWallet();

  if (state.status === "no_provider") {
    const missing = describeError(new PortError("wallet_missing", ""));
    return (
      <Frame>
        <EmptyState
          title="Install QIE Wallet"
          description={`${missing.message} ${missing.hint ?? ""}`}
          action={<Button onClick={() => window.location.reload()}>Reload the page</Button>}
        />
      </Frame>
    );
  }

  if (state.status !== "connected" || state.address === undefined) {
    return (
      <Frame>
        <ConnectWalletPrompt connect={connect} />
      </Frame>
    );
  }

  return (
    <Frame>
      <PayerBody
        owner={state.address}
        wrongNetwork={wrongNetwork}
        switchChain={switchChain}
        prefill={prefill}
        prefillProblem={prefillProblem}
      />
    </Frame>
  );
}
