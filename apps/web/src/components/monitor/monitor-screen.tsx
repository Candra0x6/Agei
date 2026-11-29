"use client";

import { MotionConfig } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";
import { isMockMode } from "@/lib/config";
import type { Address } from "@/lib/contracts";
import { useMockReady, useSession } from "@/lib/hooks";
import { useActions, useAgents } from "@/lib/queries";
import { ErrorState } from "@/components/feedback/error-state";
import { ConnectGate } from "./connect-gate";
import { LiveStatusBanner } from "./live-status-banner";
import { EmptyMonitor } from "./empty-monitor";
import { MockPanelGate } from "./mock-panel-gate";
import { MonitorDashboard } from "./monitor-dashboard";
import { bootstrapMonitorMock } from "./monitor-harness";
import { publishedFreeActions } from "./monitor-model";
import { MonitorSkeleton } from "./monitor-skeleton";
import { MonitorTopBar } from "./topbar";
import { WalletModal } from "./wallet-modal";

function SignedInMonitor({ address }: { address: Address }) {
  const agents = useAgents();
  const actions = useActions();

  if (agents.isError) {
    return (
      <ErrorState error={agents.error} onRetry={() => void agents.refetch()} retrying={agents.isFetching} />
    );
  }
  if (actions.isError) {
    return (
      <ErrorState error={actions.error} onRetry={() => void actions.refetch()} retrying={actions.isFetching} />
    );
  }
  if (agents.data === undefined || actions.data === undefined) {
    return <MonitorSkeleton />;
  }
  if (agents.data.length === 0 && publishedFreeActions(actions.data).length === 0) {
    return <EmptyMonitor />;
  }
  return <MonitorDashboard address={address} agents={agents.data} actions={actions.data} />;
}

export type MonitorScreenProps = {
  showMockPanel: boolean;
};

export function MonitorScreen({ showMockPanel }: MonitorScreenProps) {
  const ready = useMockReady();
  const session = useSession();
  const [walletOpen, setWalletOpen] = useState(false);

  useEffect(() => {
    if (ready && isMockMode) {
      bootstrapMonitorMock();
    }
  }, [ready]);

  const openWallet = () => setWalletOpen(true);
  const { address } = session;

  let body: ReactNode;
  if (!ready || session.status === "loading") {
    body = <MonitorSkeleton />;
  } else if (session.status === "signed_out" || address === undefined) {
    body = <ConnectGate onConnect={openWallet} reason={session.signedOutReason} />;
  } else {
    body = <SignedInMonitor address={address} />;
  }

  return (
    <MotionConfig reducedMotion="user">
      <div data-paper-theme className="flex min-h-dvh flex-col overflow-x-clip bg-bg">
        <MonitorTopBar session={session} onConnect={openWallet} />
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-8 px-4 py-6 outline-none sm:px-6 sm:py-8"
        >
          <h1 className="sr-only">Monitor</h1>
          <LiveStatusBanner session={session} onSignIn={openWallet} />
          {body}
        </main>
        <WalletModal open={walletOpen} onOpenChange={setWalletOpen} session={session} />
        {isMockMode ? <MockPanelGate show={showMockPanel} /> : null}
      </div>
    </MotionConfig>
  );
}
