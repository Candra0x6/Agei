"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, type ReactNode } from "react";
import { ScrollText } from "lucide-react";
import { useActions, useExecutions } from "@/lib/queries";
import { ErrorState } from "@/components/feedback/error-state";
import { EmptyState } from "@/components/feedback/empty-state";
import { Skeleton, SkeletonRegion } from "@/components/feedback/skeleton";
import { PageContainer } from "@/components/shell/page-container";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { ExecutionDrawer } from "./execution-drawer";
import { HistoryFilterBar } from "./history-filter-bar";
import {
  EMPTY_FILTERS,
  EXEC_PARAM,
  activeFilterCount,
  filtersToParams,
  readExecutionId,
  readFilters,
  toListFilters,
  type HistoryFilters,
} from "./history-filters";
import { HistoryResults } from "./history-results";

function ResultsSkeleton() {
  return (
    <SkeletonRegion label="Loading executions" className="flex flex-col gap-2">
      <Skeleton className="h-10 w-full rounded-card" />
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-16 w-full rounded-card" />
      ))}
    </SkeletonRegion>
  );
}

export function HistoryScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters = useMemo(() => readFilters(searchParams), [searchParams]);
  const executionId = readExecutionId(searchParams);
  const listFilters = useMemo(() => toListFilters(filters), [filters]);

  const executions = useExecutions(listFilters);
  const actions = useActions();

  const replaceParams = useCallback(
    (params: URLSearchParams) => {
      const query = params.toString();
      router.replace(query === "" ? pathname : `${pathname}?${query}`, { scroll: false });
    },
    [router, pathname],
  );

  const applyFilters = useCallback(
    (next: HistoryFilters) => {
      const params = filtersToParams(next);
      const current = readExecutionId(searchParams);
      if (current !== null) {
        params.set(EXEC_PARAM, current);
      }
      replaceParams(params);
    },
    [replaceParams, searchParams],
  );

  const clearFilters = useCallback(() => applyFilters(EMPTY_FILTERS), [applyFilters]);

  const openExecution = useCallback(
    (id: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set(EXEC_PARAM, id);
      replaceParams(params);
    },
    [replaceParams, searchParams],
  );

  const closeExecution = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete(EXEC_PARAM);
    replaceParams(params);
  }, [replaceParams, searchParams]);

  const items = useMemo(
    () => executions.data?.pages.flatMap((page) => page.items) ?? [],
    [executions.data],
  );
  const filtered = activeFilterCount(filters) > 0;

  let body: ReactNode;
  if (executions.isPending) {
    body = <ResultsSkeleton />;
  } else if (executions.isError && items.length === 0) {
    body = (
      <ErrorState
        error={executions.error}
        onRetry={() => void executions.refetch()}
        retrying={executions.isRefetching}
        retryLabel="Reload history"
      />
    );
  } else if (items.length === 0) {
    body = filtered ? (
      <EmptyState
        textured={false}
        icon={<ScrollText aria-hidden="true" className="size-5" />}
        title="Nothing matches these filters"
        description="No execution fits this combination. Widen the dates or clear a filter to see more."
        action={
          <Button variant="outline" onClick={clearFilters}>
            Clear filters
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={<ScrollText aria-hidden="true" className="size-5" />}
        title="No executions yet"
        description="Every test run and every call from an agent is recorded here, with the nodes it used and what was paid. Run a test from the builder or connect an agent to see the first row."
        action={
          <Button asChild dot>
            <Link href="/studio">Open the dashboard</Link>
          </Button>
        }
      />
    );
  } else {
    body = (
      <div className="flex flex-col gap-4">
        <p aria-live="polite" className="mono-label">
          {items.length} {items.length === 1 ? "execution" : "executions"} shown
          {executions.hasNextPage ? ", more available" : ""}
        </p>
        <HistoryResults items={items} onOpen={openExecution} />
        {executions.isError ? (
          <ErrorState
            compact
            error={executions.error}
            onRetry={() =>
              void (executions.isFetchNextPageError ? executions.fetchNextPage() : executions.refetch())
            }
            retrying={executions.isFetching}
            retryLabel="Try again"
          />
        ) : null}
        {executions.hasNextPage ? (
          <div className="flex justify-center">
            <Button
              variant="outline"
              onClick={() => void executions.fetchNextPage()}
              loading={executions.isFetchingNextPage}
              loadingLabel="Loading more"
            >
              Load more
            </Button>
          </div>
        ) : (
          <p className="text-center text-control text-ink-3">That is every execution for this view.</p>
        )}
      </div>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        eyebrow="History"
        title="Execution history"
        description="Every call to your actions, from the builder and from agents. Open a row to see its node trace and its payment."
      />
      <div className="flex flex-col gap-6">
        <HistoryFilterBar
          filters={filters}
          actions={actions.data ?? []}
          onChange={applyFilters}
          onClear={clearFilters}
        />
        {body}
      </div>
      <ExecutionDrawer executionId={executionId} onClose={closeExecution} />
    </PageContainer>
  );
}
