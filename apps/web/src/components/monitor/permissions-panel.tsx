"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";
import { Pencil } from "lucide-react";
import {
  type Address,
  type Agent,
  type AgentPermissions,
  formatQusdcCompact,
  shortAddress,
  TOKENS,
} from "@/lib/contracts";
import { useAllowance, useBalances } from "@/lib/queries";
import { formatDuration, formatUtc } from "@/lib/permissions/format";
import { AddressLink } from "@/components/feedback/explorer-link";
import { Skeleton } from "@/components/feedback/skeleton";
import { ApproveAllowanceDialog } from "@/components/shared/approve-allowance-dialog";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { formatAmountShort, formatLeft, periodNoun } from "./format";

export type PermissionsPanelProps = {
  id: string;
  agent: Agent;
  owner: Address;
  permissions: AgentPermissions;
  nowMs: number;
  onEdit: () => void;
  onRevoke: () => void;
};

function Row({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "flex min-w-0 flex-col gap-1.5 sm:col-span-2" : "flex min-w-0 flex-col gap-1.5"}>
      <dt className="mono-label">{label}</dt>
      <dd className="m-0 min-w-0">{children}</dd>
    </div>
  );
}

function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex min-h-7 items-center rounded-pill border border-hairline-strong px-2.5 font-mono text-[12px] leading-4 tracking-normal text-ink">
      {children}
    </span>
  );
}

function Money({ atomic }: { atomic: bigint | string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className="serif-number text-[22px] leading-7">{formatAmountShort(atomic)}</span>
      <span className="font-mono text-label uppercase leading-4 text-ink-3">QUSDC</span>
    </span>
  );
}

function AllowanceRow({ owner }: { owner: Address }) {
  const allowance = useAllowance(owner);
  const balances = useBalances(owner);
  const [open, setOpen] = useState(false);
  return (
    <Row label="Allowance" wide>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {allowance.data === undefined ? (
          allowance.isError ? (
            <span className="text-control text-ink-2">Could not read the allowance right now.</span>
          ) : (
            <Skeleton className="h-7 w-28" />
          )
        ) : (
          <Money atomic={allowance.data} />
        )}
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          Approve more
        </Button>
      </div>
      <p className="mt-1.5 text-control text-ink-3">
        The most the Gate may move from your wallet for all your agents together. Each agent also keeps its own caps.
      </p>
      <ApproveAllowanceDialog
        open={open}
        onOpenChange={setOpen}
        currentAllowanceAtomic={allowance.data}
        balanceAtomic={balances.data?.QUSDC}
      />
    </Row>
  );
}

export function PermissionsPanel({ id, agent, owner, permissions, nowMs, onEdit, onRevoke }: PermissionsPanelProps) {
  const { grant } = agent;
  const swap = grant.templates.includes("swap");
  const transfer = grant.templates.includes("transfer");
  const secondsToExpiry = grant.expiresAt - Math.floor(nowMs / 1000);
  const dormant = agent.status === "revoked" || agent.status === "expired";
  const canEdit = agent.status === "active" || agent.status === "expired";
  const resetSeconds = permissions.windowEndsAt - Math.floor(nowMs / 1000);

  return (
    <div id={id} className="flex flex-col gap-4 border-t border-hairline pt-4">
      <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        <Row label="Actions" wide>
          <div className="flex flex-wrap gap-1.5">
            {permissions.allowedActions.length === 0 ? (
              <span className="text-control text-ink-2">No actions chosen yet.</span>
            ) : (
              permissions.allowedActions.map((action) => <Chip key={action.id}>{action.name}</Chip>)
            )}
          </div>
        </Row>
        <Row label="Can">
          <div className="flex flex-wrap gap-1.5">
            {grant.templates.map((template) => (
              <Chip key={template}>{template === "transfer" ? "Transfer" : "Swap"}</Chip>
            ))}
          </div>
        </Row>
        <Row label="Expires">
          <p className="text-body text-ink">
            {grant.expiresAt === 0 ? "Never" : formatUtc(grant.expiresAt)}
            {grant.expiresAt === 0 ? null : (
              <span className="ml-2 font-mono text-[12px] text-ink-3">{formatLeft(secondsToExpiry)}</span>
            )}
          </p>
        </Row>
        <Row label="Per call">
          <Money atomic={grant.perTxLimit} />
        </Row>
        <Row label={`Per ${periodNoun(grant.periodSeconds)}`}>
          <Money atomic={grant.periodLimit} />
        </Row>
        <Row label="Spent this period">
          <Money atomic={permissions.spentAtomic} />
          {dormant ? null : (
            <p className="mt-1 font-mono text-[12px] leading-4 text-ink-3">
              {formatQusdcCompact(permissions.remainingInWindowAtomic)} left
              {permissions.windowEndsAt > 0 && resetSeconds > 0 ? `, resets in ${formatDuration(resetSeconds)}` : ""}
            </p>
          )}
        </Row>
        <Row label="Open approvals">
          <p className="text-body text-ink">
            {permissions.openApprovals === 0 ? (
              "None"
            ) : (
              <Link
                href="#monitor-approvals"
                className="underline decoration-hairline-strong underline-offset-4 hover:decoration-ink"
              >
                {permissions.openApprovals} waiting for you
              </Link>
            )}
          </p>
        </Row>
        {transfer ? (
          <Row label={`Recipients (${grant.recipients.length})`} wide>
            {grant.recipients.length === 0 ? (
              <p className="text-control text-ink-2">Any address, up to the caps. Edit permissions to add an allowlist.</p>
            ) : (
              <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                {grant.recipients.map((recipient) => (
                  <li key={recipient} className="inline-flex items-center gap-0.5">
                    <Chip>{shortAddress(recipient)}</Chip>
                    <CopyButton value={recipient} label={`Copy ${shortAddress(recipient)}`} />
                  </li>
                ))}
              </ul>
            )}
          </Row>
        ) : null}
        {swap ? (
          <>
            <Row label="Output assets">
              <div className="flex flex-wrap gap-1.5">
                {grant.assetsOut.length === 0 ? (
                  <span className="text-control text-ink-2">None allowed.</span>
                ) : (
                  grant.assetsOut.map((asset) => (
                    <Chip key={asset}>{asset === TOKENS.WQIE.address ? "WQIE" : shortAddress(asset)}</Chip>
                  ))
                )}
              </div>
            </Row>
            <Row label="Slippage">
              <p className="text-body text-ink">Up to {grant.maxSlippageBps / 100} percent</p>
            </Row>
          </>
        ) : null}
        <AllowanceRow owner={owner} />
        <Row label="Delegate" wide>
          <AddressLink address={agent.delegateAddress} copy />
        </Row>
      </dl>
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" leading={<Pencil aria-hidden="true" />} onClick={onEdit}>
            Edit permissions
          </Button>
          {agent.status === "active" ? (
            <Button variant="destructive" size="sm" onClick={onRevoke}>
              Revoke
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
