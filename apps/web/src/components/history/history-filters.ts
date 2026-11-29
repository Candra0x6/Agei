import {
  executionStatusSchema,
  type ExecutionStatus,
  type ListExecutionsFilters,
} from "@/lib/contracts";

export const HISTORY_PAGE_SIZE = 20;

export type PaidFilter = "any" | "paid" | "unpaid";

export type HistoryFilters = {
  actionId: string | null;
  status: ExecutionStatus | null;
  paid: PaidFilter;
  from: string | null;
  to: string | null;
};

export const EMPTY_FILTERS: HistoryFilters = {
  actionId: null,
  status: null,
  paid: "any",
  from: null,
  to: null,
};

export const EXEC_PARAM = "exec";

type ParamReader = { get(name: string): string | null };

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function readDate(value: string | null): string | null {
  if (value === null || !DATE_PATTERN.test(value)) {
    return null;
  }
  return Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ? null : value;
}

function readPaid(value: string | null): PaidFilter {
  if (value === "1") {
    return "paid";
  }
  if (value === "0") {
    return "unpaid";
  }
  return "any";
}

export function readFilters(params: ParamReader): HistoryFilters {
  const status = executionStatusSchema.safeParse(params.get("status"));
  const action = params.get("action");
  return {
    actionId: action !== null && action !== "" ? action : null,
    status: status.success ? status.data : null,
    paid: readPaid(params.get("paid")),
    from: readDate(params.get("from")),
    to: readDate(params.get("to")),
  };
}

export function readExecutionId(params: ParamReader): string | null {
  const value = params.get(EXEC_PARAM);
  return value !== null && value !== "" ? value : null;
}

export function filtersToParams(filters: HistoryFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.actionId !== null) {
    params.set("action", filters.actionId);
  }
  if (filters.status !== null) {
    params.set("status", filters.status);
  }
  if (filters.paid !== "any") {
    params.set("paid", filters.paid === "paid" ? "1" : "0");
  }
  if (filters.from !== null) {
    params.set("from", filters.from);
  }
  if (filters.to !== null) {
    params.set("to", filters.to);
  }
  return params;
}

export function activeFilterCount(filters: HistoryFilters): number {
  return [
    filters.actionId !== null,
    filters.status !== null,
    filters.paid !== "any",
    filters.from !== null,
    filters.to !== null,
  ].filter(Boolean).length;
}

function localBoundary(date: string | null, endOfDay: boolean): string | undefined {
  if (date === null) {
    return undefined;
  }
  const value = new Date(`${date}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}`);
  return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
}

export function toListFilters(filters: HistoryFilters): Omit<ListExecutionsFilters, "cursor"> {
  return {
    actionId: filters.actionId ?? undefined,
    status: filters.status ?? undefined,
    paid: filters.paid === "any" ? undefined : filters.paid === "paid",
    from: localBoundary(filters.from, false),
    to: localBoundary(filters.to, true),
    limit: HISTORY_PAGE_SIZE,
  };
}

export function rangeIsReversed(filters: HistoryFilters): boolean {
  return filters.from !== null && filters.to !== null && filters.from > filters.to;
}
