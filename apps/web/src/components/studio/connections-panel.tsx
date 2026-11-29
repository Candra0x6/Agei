"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { StatusPill } from "@/components/feedback/status-pill";
import { toast } from "@/components/feedback/toast";
import { ApproveAllowanceDialog } from "@/components/shared/approve-allowance-dialog";
import { IntegrationIcon } from "@/components/shared/integration-icon";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import {
  COMING_SOON,
  connectedIntegrationIds,
  describeError,
  formatQusdcCompact,
  INTEGRATIONS,
  type IntegrationId,
  type IntegrationView,
  missingRequirements,
  requirementHint,
  shortAddress,
} from "@/lib/contracts";
import { useSession, useWallet } from "@/lib/hooks";
import {
  useBalances,
  useConnectIntegration,
  useDisconnectIntegration,
  useIntegrations,
} from "@/lib/queries";
import { cn } from "@/lib/utils/cn";
import { CONNECTIONS_ANCHOR_ID } from "./studio-config";
import { useStudioStore } from "./studio-store";

const FALLBACK_VIEWS: readonly IntegrationView[] = INTEGRATIONS.map((descriptor) => ({
  ...descriptor,
  status: "not_connected",
}));

export function useIntegrationRows() {
  const session = useSession();
  const query = useIntegrations();
  const signedIn = session.status === "signed_in";
  const listing = signedIn ? query.data : undefined;
  const views = listing === undefined ? FALLBACK_VIEWS : listing.integrations;
  return {
    views,
    comingSoon: listing === undefined ? COMING_SOON : listing.comingSoon,
    signedIn,
    loading: session.status === "loading" || (signedIn && query.isPending),
    failed: signedIn && query.isError,
    retry: () => void query.refetch(),
  };
}

type RowAction = {
  label: string;
  onPress: () => void;
  disabledReason: string | null;
  variant: "primary" | "outline";
};

function ConnectionAction({ action, busy, rowName }: { action: RowAction; busy: boolean; rowName: string }) {
  const hintId = useId();
  const blocked = action.disabledReason !== null;
  const button = (
    <Button
      size="sm"
      variant={action.variant}
      loading={busy}
      loadingLabel={action.label}
      aria-disabled={blocked || undefined}
      aria-describedby={blocked ? hintId : undefined}
      aria-label={`${action.label} ${rowName}`}
      onClick={() => {
        if (!blocked) {
          action.onPress();
        }
      }}
    >
      {action.label}
    </Button>
  );
  if (!blocked) {
    return button;
  }
  return (
    <>
      <Tooltip content={action.disabledReason} side="right">
        {button}
      </Tooltip>
      <span id={hintId} className="sr-only">
        {action.disabledReason}
      </span>
    </>
  );
}

function ConnectionRow({
  view,
  busy,
  action,
  detail,
}: {
  view: IntegrationView;
  busy: boolean;
  action: RowAction | null;
  detail: string | null;
}) {
  return (
    <li className="qas-connections-row" data-connection={view.status}>
      <div className="flex items-center gap-2">
        <span className="qas-node-icon" data-node-type="qie_wallet">
          <IntegrationIcon integration={view.id} className="size-4" />
        </span>
        <span className="min-w-0 flex-1 font-serif text-[16px] leading-5 tracking-[-0.02em]">{view.name}</span>
      </div>
      <p className="text-control text-ink-2">{view.tagline}</p>
      {detail !== null ? <p className="font-mono text-label leading-4 text-ink-3">{detail}</p> : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusPill status={view.status} />
        {action !== null ? <ConnectionAction action={action} busy={busy} rowName={view.name} /> : null}
      </div>
    </li>
  );
}

function detailOf(view: IntegrationView): string | null {
  if (view.status === "connected" && view.detail?.address !== undefined) {
    return `as ${shortAddress(view.detail.address)}`;
  }
  if (view.id === "qusdc" && view.detail?.allowanceAtomic !== undefined && view.status === "connected") {
    return `${formatQusdcCompact(view.detail.allowanceAtomic)} QUSDC allowance`;
  }
  if (view.status !== "connected" && view.reason !== undefined) {
    return view.reason;
  }
  return null;
}

export function ConnectionsCard() {
  const { views, comingSoon, loading, failed, retry } = useIntegrationRows();
  const wallet = useWallet();
  const openConnect = useStudioStore((state) => state.openConnect);
  const connect = useConnectIntegration();
  const disconnect = useDisconnectIntegration();
  const balances = useBalances(wallet.state.address);
  const [busyId, setBusyId] = useState<IntegrationId | null>(null);
  const [allowance, setAllowance] = useState<{ open: boolean; mode: "approve" | "remove" }>({
    open: false,
    mode: "approve",
  });
  const focus = useStudioStore((state) => state.connectionsFocus);
  const [collapsedAt, setCollapsedAt] = useState<number | null>(null);
  const open = collapsedAt !== focus;
  const bodyId = useId();

  const connected = connectedIntegrationIds(views);
  const connectedCount = connected.length;
  const qusdcView = views.find((view) => view.id === "qusdc");
  const allowanceAtomic =
    qusdcView?.detail?.allowanceAtomic === undefined ? undefined : BigInt(qusdcView.detail.allowanceAtomic);

  async function toggle(id: IntegrationId, kind: "connect" | "disconnect") {
    setBusyId(id);
    try {
      await (kind === "connect" ? connect : disconnect).mutateAsync(id);
    } catch (error) {
      const described = describeError(error);
      toast.error(described.title, { description: described.hint ?? described.message });
    } finally {
      setBusyId(null);
    }
  }

  function switchNetwork() {
    wallet.switchChain().catch((error: unknown) => {
      const described = describeError(error);
      toast.error(described.title, { description: described.hint ?? described.message });
    });
  }

  function actionFor(view: IntegrationView): RowAction | null {
    const missing = missingRequirements(view.id, connected)[0];
    const hint = missing === undefined ? null : requirementHint(missing);
    const isConnected = view.status === "connected";
    switch (view.connect.kind) {
      case "wallet":
        if (isConnected) {
          return null;
        }
        return wallet.wrongNetwork
          ? { label: "Switch network", onPress: switchNetwork, disabledReason: null, variant: "primary" }
          : { label: "Connect", onPress: () => openConnect(null), disabledReason: null, variant: "primary" };
      case "allowance":
        return isConnected
          ? { label: "Disconnect", onPress: () => setAllowance({ open: true, mode: "remove" }), disabledReason: null, variant: "outline" }
          : { label: "Connect", onPress: () => setAllowance({ open: true, mode: "approve" }), disabledReason: hint, variant: "primary" };
      case "toggle":
        return isConnected
          ? { label: "Disconnect", onPress: () => void toggle(view.id, "disconnect"), disabledReason: null, variant: "outline" }
          : { label: "Connect", onPress: () => void toggle(view.id, "connect"), disabledReason: hint, variant: "primary" };
    }
  }

  return (
    <section
      id={CONNECTIONS_ANCHOR_ID}
      aria-labelledby={`${bodyId}-title`}
      tabIndex={-1}
      className="flex flex-col gap-2 outline-offset-4"
    >
      <div className="flex items-center justify-between gap-2 pl-1.5">
        <h2 id={`${bodyId}-title`} className="font-serif text-[19px] font-normal leading-6 tracking-[-0.02em]">
          Connections
        </h2>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={open}
          aria-controls={bodyId}
          aria-label={`${connectedCount} of ${views.length} connected`}
          trailing={
            <ChevronDown
              aria-hidden="true"
              className={cn("transition-transform duration-200 motion-reduce:transition-none", !open && "-rotate-90")}
            />
          }
          onClick={() => setCollapsedAt(open ? focus : null)}
        >
          <span className="font-mono tabular">{connectedCount} of {views.length}</span>
        </Button>
      </div>
      <div id={bodyId} hidden={!open} className="flex flex-col gap-2">
        {failed ? (
          <div role="alert" className="flex flex-col items-start gap-2 px-1.5 text-control text-ink-2">
            <p>Connections could not be read. Nothing was changed.</p>
            <Button size="sm" variant="outline" onClick={retry}>
              Retry
            </Button>
          </div>
        ) : null}
        {loading ? (
          <p role="status" className="px-1.5 font-mono text-label text-ink-3">
            Reading your connections
          </p>
        ) : failed ? null : (
          <ul className="flex flex-col gap-2">
            {views.map((view) => (
              <ConnectionRow
                key={view.id}
                view={view}
                busy={busyId === view.id}
                action={actionFor(view)}
                detail={detailOf(view)}
              />
            ))}
          </ul>
        )}
        <details className="group rounded-[14px] border border-dashed border-hairline-strong px-3 py-2">
          <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 text-control font-semibold text-ink-2 pointer-coarse:min-h-11">
            More platforms, coming soon
            <ChevronDown aria-hidden="true" className="size-4 text-ink-3 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180" />
          </summary>
          <ul aria-label="Not available yet" className="flex flex-wrap gap-1.5 pb-1 pt-2">
            {comingSoon.map((platform) => (
              <li key={platform.id} className="qas-coming-chip">
                {platform.name}
              </li>
            ))}
          </ul>
        </details>
      </div>
      <ApproveAllowanceDialog
        open={allowance.open}
        onOpenChange={(next) => setAllowance((current) => ({ ...current, open: next }))}
        mode={allowance.mode}
        currentAllowanceAtomic={allowanceAtomic}
        balanceAtomic={balances.data?.QUSDC}
      />
    </section>
  );
}

export function ConnectionsRail({ onExpand }: { onExpand: () => void }) {
  const { views } = useIntegrationRows();
  return (
    <ul aria-label="Connections" className="flex flex-col items-center">
      {views.map((view) => (
        <li key={view.id}>
          <Tooltip content={`${view.name}: ${view.status.replace("_", " ")}`} side="right">
            <button
              type="button"
              aria-label={`${view.name}: ${view.status.replace("_", " ")}. Open Connections`}
              data-connection={view.status}
              className="qas-rail-dot"
              onClick={onExpand}
            />
          </Tooltip>
        </li>
      ))}
    </ul>
  );
}
