"use client";

import { ERROR_COPY, type ExecutionSummary } from "@/lib/contracts";
import { Amount } from "@/components/feedback/amount";
import { TxLink } from "@/components/feedback/explorer-link";
import { StatusPill } from "@/components/feedback/status-pill";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CALLER_LABELS,
  executionPill,
  formatDuration,
  formatTimestamp,
  paymentPill,
} from "./format";
import { NodeChips } from "./node-chips";

export type HistoryResultsProps = {
  items: readonly ExecutionSummary[];
  onOpen: (id: string) => void;
};

function FailureNote({ summary }: { summary: ExecutionSummary }) {
  if (summary.errorCode === null) {
    return null;
  }
  return (
    <span className="flex flex-col gap-0.5">
      <span className="text-control text-ink-2">{ERROR_COPY[summary.errorCode].title}</span>
      <code className="font-mono text-label tracking-normal text-ink-3">{summary.errorCode}</code>
    </span>
  );
}

function PaymentCell({ summary }: { summary: ExecutionSummary }) {
  const pill = paymentPill(summary);
  if (pill === null) {
    return <span className="text-control text-ink-3">Free call</span>;
  }
  return <StatusPill status={pill.status} label={pill.label} />;
}

function AmountCell({ summary }: { summary: ExecutionSummary }) {
  if (summary.amountAtomic === null) {
    return <span className="text-control text-ink-3">No charge</span>;
  }
  return <Amount atomic={summary.amountAtomic} size="xs" muted={!summary.paid} />;
}

function TxCell({ summary }: { summary: ExecutionSummary }) {
  if (summary.txHash === null) {
    return <span className="text-control text-ink-3">No transaction</span>;
  }
  return <TxLink hash={summary.txHash} />;
}

function ResultsTable({ items, onOpen }: HistoryResultsProps) {
  return (
    <TableContainer label="Execution history" className="hidden md:block">
      <Table className="min-w-[980px]">
        <TableHeader>
          <TableRow>
            <TableHead>Time</TableHead>
            <TableHead>Action</TableHead>
            <TableHead>Caller</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Nodes</TableHead>
            <TableHead>Payment</TableHead>
            <TableHead>Amount</TableHead>
            <TableHead>Transaction</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((summary) => {
            const pill = executionPill(summary.status);
            return (
              <TableRow key={summary.id} interactive onClick={() => onOpen(summary.id)}>
                <TableCell className="whitespace-nowrap">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={`Open details of ${summary.actionName} at ${formatTimestamp(summary.startedAt)}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpen(summary.id);
                    }}
                    className="rounded-pill font-mono text-[12px] tracking-normal text-ink underline decoration-hairline-strong underline-offset-4 hover:decoration-ink"
                  >
                    <time dateTime={summary.startedAt}>{formatTimestamp(summary.startedAt)}</time>
                  </button>
                  <p className="mt-1 font-mono text-label tracking-normal text-ink-3">
                    {formatDuration(summary.durationMs)}
                  </p>
                </TableCell>
                <TableCell className="max-w-[200px]">
                  <p className="truncate font-semibold">{summary.actionName}</p>
                  <p className="truncate font-mono text-label tracking-normal text-ink-3">
                    {summary.id}
                  </p>
                </TableCell>
                <TableCell className="whitespace-nowrap font-mono text-[12px] tracking-normal">
                  {CALLER_LABELS[summary.caller]}
                </TableCell>
                <TableCell>
                  <div className="flex flex-col items-start gap-1.5">
                    <StatusPill status={pill.status} label={pill.label} />
                    <FailureNote summary={summary} />
                  </div>
                </TableCell>
                <TableCell className="max-w-[220px]">
                  <NodeChips types={summary.nodeTypes} max={3} />
                </TableCell>
                <TableCell>
                  <PaymentCell summary={summary} />
                </TableCell>
                <TableCell>
                  <AmountCell summary={summary} />
                </TableCell>
                <TableCell onClick={(event) => event.stopPropagation()}>
                  <TxCell summary={summary} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function ResultsCards({ items, onOpen }: HistoryResultsProps) {
  return (
    <ul aria-label="Execution history" className="flex flex-col gap-3 md:hidden">
      {items.map((summary) => {
        const pill = executionPill(summary.status);
        return (
          <li
            key={summary.id}
            className="flex flex-col gap-3 rounded-card border border-hairline bg-surface-raised p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="break-anywhere font-semibold">{summary.actionName}</p>
                <p className="font-mono text-label tracking-normal text-ink-3">
                  <time dateTime={summary.startedAt}>{formatTimestamp(summary.startedAt)}</time>
                  {" / "}
                  {formatDuration(summary.durationMs)}
                </p>
              </div>
              <StatusPill status={pill.status} label={pill.label} />
            </div>
            <FailureNote summary={summary} />
            <NodeChips types={summary.nodeTypes} />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
              <div className="flex flex-col gap-1">
                <dt className="mono-label">Caller</dt>
                <dd className="font-mono text-[12px] tracking-normal">
                  {CALLER_LABELS[summary.caller]}
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="mono-label">Payment</dt>
                <dd>
                  <PaymentCell summary={summary} />
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="mono-label">Amount</dt>
                <dd>
                  <AmountCell summary={summary} />
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="mono-label">Transaction</dt>
                <dd>
                  <TxCell summary={summary} />
                </dd>
              </div>
            </dl>
            <Button
              variant="outline"
              size="sm"
              aria-haspopup="dialog"
              aria-label={`Open details of ${summary.actionName} at ${formatTimestamp(summary.startedAt)}`}
              onClick={() => onOpen(summary.id)}
              className="self-start"
            >
              View details
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

export function HistoryResults({ items, onOpen }: HistoryResultsProps) {
  return (
    <>
      <ResultsTable items={items} onOpen={onOpen} />
      <ResultsCards items={items} onOpen={onOpen} />
    </>
  );
}
