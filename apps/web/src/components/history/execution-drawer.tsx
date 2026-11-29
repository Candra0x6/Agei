"use client";

import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { ERROR_COPY, type ExecutionDetail, type PaymentRecord } from "@/lib/contracts";
import { useExecution } from "@/lib/queries";
import { Amount } from "@/components/feedback/amount";
import { Banner } from "@/components/feedback/banner";
import { CodeBlock } from "@/components/feedback/code-block";
import { ErrorState } from "@/components/feedback/error-state";
import { AddressLink, TxLink } from "@/components/feedback/explorer-link";
import { Skeleton, SkeletonRegion } from "@/components/feedback/skeleton";
import { StatusPill } from "@/components/feedback/status-pill";
import { CopyButton } from "@/components/ui/copy-button";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  CALLER_LABELS,
  containsRedaction,
  executionPill,
  formatDuration,
  formatTimestamp,
  paymentRecordPill,
  toJson,
} from "./format";
import { NodeChips } from "./node-chips";
import { NodeTrace } from "./node-trace";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="mono-label">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="mono-label">{title}</h3>
      {children}
    </section>
  );
}

const PAYMENT_NOTES: Record<PaymentRecord["status"], string> = {
  settled: "The payment settled on the chain.",
  pending: "The payment was sent and is waiting for confirmation. It will not be charged twice.",
  failed: "The payment did not settle. Nothing was charged.",
  simulated: "This was a test run. Nothing was charged and nothing was sent to the chain.",
};

function PaymentBlock({ payment }: { payment: PaymentRecord }) {
  const pill = paymentRecordPill(payment.status);
  return (
    <div className="flex flex-col gap-4 rounded-card border border-hairline bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatusPill status={pill.status} label={pill.label} />
        <Amount atomic={payment.amountAtomic} size="sm" muted={payment.status !== "settled"} />
      </div>
      <p className="text-control text-ink-2">{PAYMENT_NOTES[payment.status]}</p>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <Row label="Payer">
          <AddressLink address={payment.payer} copy />
        </Row>
        <Row label="Payee">
          <AddressLink address={payment.payTo} copy />
        </Row>
        <Row label="Transaction">
          {payment.txHash ? (
            <TxLink hash={payment.txHash} copy />
          ) : (
            <span className="text-control text-ink-3">No transaction</span>
          )}
        </Row>
        <Row label="Network">
          <span className="font-mono text-[12px] tracking-normal">{payment.network}</span>
          {payment.blockNumber !== null ? (
            <span className="ml-2 font-mono text-[12px] tracking-normal text-ink-3">
              block {payment.blockNumber}
            </span>
          ) : null}
        </Row>
        <div className="flex min-w-0 flex-col gap-1 sm:col-span-2">
          <dt className="mono-label">Resource id</dt>
          <dd className="flex items-start gap-2">
            <span className="min-w-0 flex-1 break-anywhere font-mono text-[12px] tracking-normal">
              {payment.resourceId}
            </span>
            <CopyButton value={payment.resourceId} label="Copy resource id" />
          </dd>
        </div>
      </dl>
    </div>
  );
}

function DrawerSkeleton() {
  return (
    <SkeletonRegion label="Loading execution" className="flex flex-col gap-5">
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-10 w-64 max-w-full" />
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
      <Skeleton className="h-28 rounded-card" />
      <Skeleton className="h-28 rounded-card" />
      <Skeleton className="h-28 rounded-card" />
    </SkeletonRegion>
  );
}

function ExecutionContent({ detail }: { detail: ExecutionDetail }) {
  const pill = executionPill(detail.status);
  const redacted = containsRedaction(detail.input) || containsRedaction(detail.output) || detail.trace.some(
    (run) => containsRedaction(run.inputSummary) || containsRedaction(run.outputSummary),
  );
  const failure = detail.errorCode ? ERROR_COPY[detail.errorCode] : null;
  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={pill.status} label={pill.label} />
          <span className="font-mono text-[12px] tracking-normal text-ink-2">
            {CALLER_LABELS[detail.caller]}
          </span>
        </div>
        <h3 className="break-anywhere font-serif text-title font-normal tracking-[-0.03em]">
          {detail.actionName}
        </h3>
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
          <Row label="Started">
            <time dateTime={detail.startedAt} className="font-mono text-[12px] tracking-normal">
              {formatTimestamp(detail.startedAt)}
            </time>
          </Row>
          <Row label="Duration">
            <span className="font-mono text-[12px] tracking-normal">
              {formatDuration(detail.durationMs)}
            </span>
          </Row>
          <Row label="Execution id">
            <span className="flex items-start gap-1">
              <span className="min-w-0 break-anywhere font-mono text-[12px] tracking-normal">
                {detail.id}
              </span>
              <CopyButton value={detail.id} label="Copy execution id" />
            </span>
          </Row>
        </dl>
        <NodeChips types={detail.nodeTypes} />
      </div>

      {failure && detail.errorCode ? (
        <Banner
          tone="error"
          title={
            <span className="inline-flex flex-wrap items-center gap-2">
              {failure.title}
              <code className="rounded-pill border border-bad/40 px-2 py-0.5 font-mono text-label font-normal tracking-normal text-bad">
                {detail.errorCode}
              </code>
            </span>
          }
        >
          <p>{failure.message}</p>
          {failure.hint ? <p>{failure.hint}</p> : null}
        </Banner>
      ) : null}

      <Section title="Node trace">
        <NodeTrace trace={detail.trace} />
      </Section>

      <Section title="Payment">
        {detail.payment ? (
          <PaymentBlock payment={detail.payment} />
        ) : (
          <p className="text-body text-ink-2">This call is free, so there is no payment record.</p>
        )}
      </Section>

      <Section title="Input and output">
        {redacted ? (
          <p className="flex items-start gap-2 text-control text-ink-2">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              Secret values are replaced with a marker like{" "}
              <code className="font-mono text-[12px] tracking-normal">«secret:NAME»</code> before a
              run is stored. The real value is never kept in history.
            </span>
          </p>
        ) : null}
        <CodeBlock label="Input" code={toJson(detail.input)} wrap maxHeight={280} />
        <CodeBlock
          label="Output"
          code={detail.output === null || detail.output === undefined ? "No output" : toJson(detail.output)}
          wrap
          maxHeight={280}
        />
      </Section>
    </>
  );
}

function DrawerContentBody({ id }: { id: string }) {
  const query = useExecution(id);
  return (
    <DrawerBody>
      {query.isPending ? <DrawerSkeleton /> : null}
      {query.isError ? (
        <ErrorState
          error={query.error}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      ) : null}
      {query.data ? <ExecutionContent detail={query.data} /> : null}
    </DrawerBody>
  );
}

export type ExecutionDrawerProps = {
  executionId: string | null;
  onClose: () => void;
};

export function ExecutionDrawer({ executionId, onClose }: ExecutionDrawerProps) {
  return (
    <Drawer
      open={executionId !== null}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
    >
      <DrawerContent width="xl">
        <DrawerHeader>
          <DrawerTitle>Execution details</DrawerTitle>
          <DrawerDescription>
            Every node that ran, how long it took, and what was paid. Secrets stay hidden.
          </DrawerDescription>
        </DrawerHeader>
        {executionId !== null ? <DrawerContentBody id={executionId} /> : null}
      </DrawerContent>
    </Drawer>
  );
}
