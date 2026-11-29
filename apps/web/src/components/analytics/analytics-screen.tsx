"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, type ReactNode } from "react";
import { ChartNoAxesColumn } from "lucide-react";
import { formatQusdc, type Analytics, type AnalyticsRange } from "@/lib/contracts";
import { useAnalytics } from "@/lib/queries";
import { Amount } from "@/components/feedback/amount";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { Skeleton, SkeletonRegion } from "@/components/feedback/skeleton";
import { PageContainer } from "@/components/shell/page-container";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { atomicToQusdc, formatDay, formatPercent } from "./chart-math";
import { DailyChart } from "./daily-chart";

const RANGES: readonly { value: AnalyticsRange; label: string; days: number }[] = [
  { value: "7d", label: "7 days", days: 7 },
  { value: "30d", label: "30 days", days: 30 },
];

function readRange(value: string | null): AnalyticsRange {
  return value === "30d" ? "30d" : "7d";
}

function RangeToggle({
  range,
  onChange,
}: {
  range: AnalyticsRange;
  onChange: (next: AnalyticsRange) => void;
}) {
  return (
    <div role="group" aria-label="Time range" className="flex items-center gap-2">
      {RANGES.map((option) => (
        <Button
          key={option.value}
          size="sm"
          variant={option.value === range ? "primary" : "outline"}
          aria-pressed={option.value === range}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

function Tile({ label, children, note }: { label: string; children: ReactNode; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-card border border-hairline bg-surface-raised p-5">
      <p className="mono-label">{label}</p>
      <div className="min-h-[44px]">{children}</div>
      {note ? <p className="text-control text-ink-3">{note}</p> : null}
    </div>
  );
}

function Numeral({ children }: { children: ReactNode }) {
  return <p className="serif-number text-numeral">{children}</p>;
}

function Tiles({ data, days }: { data: Analytics; days: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Tile label="Calls" note={`Paid and free calls in the last ${days} days.`}>
        <Numeral>{data.calls}</Numeral>
      </Tile>
      <Tile label="Success rate" note="Calls that finished without an error.">
        {data.calls === 0 ? (
          <Numeral>
            <span aria-hidden="true">-</span>
            <span className="sr-only">No calls yet</span>
          </Numeral>
        ) : (
          <p className="flex items-baseline gap-1.5">
            <span className="serif-number text-numeral">{formatPercent(data.successRate)}</span>
            <span className="font-mono text-[13px] uppercase leading-none text-ink-3">%</span>
          </p>
        )}
      </Tile>
      <Tile label="Revenue" note="Settled payments only.">
        <Amount atomic={data.revenueAtomic} size="lg" />
      </Tile>
      <Tile label="Payers" note="Different wallets that paid.">
        <Numeral>{data.payers}</Numeral>
      </Tile>
    </div>
  );
}

function TilesSkeleton() {
  return (
    <SkeletonRegion label="Loading analytics" className="flex flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-36 rounded-card" />
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Skeleton className="h-[280px] rounded-card" />
        <Skeleton className="h-[280px] rounded-card" />
      </div>
      <Skeleton className="h-48 rounded-card" />
    </SkeletonRegion>
  );
}

function DailyTable({ data }: { data: Analytics }) {
  return (
    <details className="rounded-card border border-hairline bg-surface-raised">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-card px-4 text-body font-semibold">
        Daily data as a table
        <span className="mono-label">{data.series.length} days</span>
      </summary>
      <div className="border-t border-hairline p-4">
        <TableContainer label="Calls and revenue per day" className="max-h-80">
          <Table className="min-w-[420px]">
            <TableCaption className="sr-only">
              Calls and settled revenue for each day in the selected range.
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Day</TableHead>
                <TableHead className="text-right">Calls</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.series.map((point) => (
                <TableRow key={point.date}>
                  <TableCell className="whitespace-nowrap font-mono text-[12px] tracking-normal">
                    <time dateTime={point.date}>{formatDay(point.date)}</time>
                  </TableCell>
                  <TableCell className="text-right font-mono text-[12px] tracking-normal">
                    {point.calls}
                  </TableCell>
                  <TableCell className="text-right">
                    <Amount atomic={point.revenueAtomic} size="xs" muted={point.revenueAtomic === "0"} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </div>
    </details>
  );
}

function PerActionTable({ data }: { data: Analytics }) {
  if (data.perAction.length === 0) {
    return null;
  }
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-serif text-heading font-normal tracking-[-0.02em]">By action</h2>
      <TableContainer label="Calls and revenue by action">
        <Table className="min-w-[520px]">
          <TableHeader>
            <TableRow>
              <TableHead>Action</TableHead>
              <TableHead className="text-right">Calls</TableHead>
              <TableHead className="text-right">Success rate</TableHead>
              <TableHead className="text-right">Revenue</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.perAction.map((row) => (
              <TableRow key={row.actionId}>
                <TableCell className="max-w-[260px]">
                  <Link
                    href={`/studio/actions/${row.actionId}`}
                    className="block truncate font-semibold underline decoration-hairline-strong underline-offset-4 hover:decoration-ink"
                  >
                    {row.name}
                  </Link>
                </TableCell>
                <TableCell className="text-right font-mono text-[12px] tracking-normal">
                  {row.calls}
                </TableCell>
                <TableCell className="text-right font-mono text-[12px] tracking-normal">
                  {row.calls === 0 ? "No calls" : `${formatPercent(row.successRate)}%`}
                </TableCell>
                <TableCell className="text-right">
                  <Amount atomic={row.revenueAtomic} size="xs" muted={row.revenueAtomic === "0"} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </section>
  );
}

function Charts({ data }: { data: Analytics }) {
  const calls = useMemo(
    () => data.series.map((point) => ({ date: point.date, value: point.calls })),
    [data.series],
  );
  const revenue = useMemo(
    () => data.series.map((point) => ({ date: point.date, value: atomicToQusdc(point.revenueAtomic) })),
    [data.series],
  );
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <DailyChart
        title="Calls per day"
        unit="calls"
        kind="bars"
        integer
        points={calls}
        formatValue={(value) => String(Math.round(value))}
        emptyNote="No calls in this range."
      />
      <DailyChart
        title="Revenue per day"
        unit="QUSDC"
        kind="line"
        points={revenue}
        formatValue={(value) => formatQusdc(BigInt(Math.round(value * 1_000_000)))}
        emptyNote="No settled payments in this range."
      />
    </div>
  );
}

export function AnalyticsScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const range = readRange(searchParams.get("range"));
  const days = RANGES.find((option) => option.value === range)?.days ?? 7;
  const query = useAnalytics({ range });

  const changeRange = useCallback(
    (next: AnalyticsRange) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next === "7d") {
        params.delete("range");
      } else {
        params.set("range", next);
      }
      const queryString = params.toString();
      router.replace(queryString === "" ? pathname : `${pathname}?${queryString}`, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  let body: ReactNode;
  if (query.isPending) {
    body = <TilesSkeleton />;
  } else if (query.isError) {
    body = (
      <ErrorState
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isRefetching}
        retryLabel="Reload analytics"
      />
    );
  } else {
    const data = query.data;
    body = (
      <div className="flex flex-col gap-6">
        <Tiles data={data} days={days} />
        {data.calls === 0 ? (
          <EmptyState
            icon={<ChartNoAxesColumn aria-hidden="true" className="size-5" />}
            title={`No calls in the last ${days} days`}
            description="Calls from agents and REST clients appear here once they run. Test runs from the builder are not counted. Publish an action and connect an agent to see the first numbers."
            action={
              <Button asChild dot>
                <Link href="/studio">Open the dashboard</Link>
              </Button>
            }
          />
        ) : (
          <>
            <Charts data={data} />
            <DailyTable data={data} />
          </>
        )}
        <PerActionTable data={data} />
      </div>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Analytics"
        title="How your actions are used"
        description="Calls, success rate, revenue and payers across all your published actions. Test runs from the builder are not counted."
        actions={<RangeToggle range={range} onChange={changeRange} />}
      />
      {body}
    </PageContainer>
  );
}
