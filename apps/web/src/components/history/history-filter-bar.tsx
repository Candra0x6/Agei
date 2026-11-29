"use client";

import { FilterX } from "lucide-react";
import type { ActionSummary } from "@/lib/contracts";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SimpleSelect, type SimpleSelectOption } from "@/components/ui/select";
import { STATUS_OPTIONS } from "./format";
import {
  activeFilterCount,
  rangeIsReversed,
  type HistoryFilters,
  type PaidFilter,
} from "./history-filters";

const ALL = "all";

const PAID_OPTIONS: readonly SimpleSelectOption[] = [
  { value: ALL, label: "Any payment" },
  { value: "paid", label: "Paid" },
  { value: "unpaid", label: "Free or not charged" },
];

function isPaidFilter(value: string): value is PaidFilter {
  return value === "paid" || value === "unpaid";
}

export type HistoryFilterBarProps = {
  filters: HistoryFilters;
  actions: readonly ActionSummary[];
  onChange: (next: HistoryFilters) => void;
  onClear: () => void;
};

export function HistoryFilterBar({ filters, actions, onChange, onClear }: HistoryFilterBarProps) {
  const actionOptions: SimpleSelectOption[] = [
    { value: ALL, label: "All actions" },
    ...actions.map((action) => ({ value: action.id, label: action.name })),
  ];
  const statusOptions: SimpleSelectOption[] = [
    { value: ALL, label: "Any status" },
    ...STATUS_OPTIONS.map((option) => ({ value: option.value, label: option.label })),
  ];
  const active = activeFilterCount(filters);
  const reversed = rangeIsReversed(filters);

  return (
    <form
      role="search"
      aria-label="Filter executions"
      onSubmit={(event) => event.preventDefault()}
      className="flex flex-col gap-4 rounded-card border border-hairline bg-surface-raised p-4"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Action">
          <SimpleSelect
            value={filters.actionId ?? ALL}
            onValueChange={(value) => onChange({ ...filters, actionId: value === ALL ? null : value })}
            options={actionOptions}
          />
        </Field>
        <Field label="Status">
          <SimpleSelect
            value={filters.status ?? ALL}
            onValueChange={(value) => {
              const match = STATUS_OPTIONS.find((option) => option.value === value);
              onChange({ ...filters, status: match ? match.value : null });
            }}
            options={statusOptions}
          />
        </Field>
        <Field label="Payment">
          <SimpleSelect
            value={filters.paid === "any" ? ALL : filters.paid}
            onValueChange={(value) =>
              onChange({ ...filters, paid: isPaidFilter(value) ? value : "any" })
            }
            options={PAID_OPTIONS}
          />
        </Field>
        <Field label="From">
          <Input
            type="date"
            mono
            value={filters.from ?? ""}
            max={filters.to ?? undefined}
            onChange={(event) => onChange({ ...filters, from: event.target.value || null })}
          />
        </Field>
        <Field
          label="To"
          error={reversed ? "The end date is before the start date, so nothing can match." : undefined}
        >
          <Input
            type="date"
            mono
            value={filters.to ?? ""}
            min={filters.from ?? undefined}
            onChange={(event) => onChange({ ...filters, to: event.target.value || null })}
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-control text-ink-3">
          {active === 0
            ? "Showing every execution. Filters are saved in the page address, so you can share the view."
            : `${active} ${active === 1 ? "filter" : "filters"} applied. The page address holds them, so you can share this view.`}
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={active === 0}
          onClick={onClear}
          leading={<FilterX aria-hidden="true" />}
        >
          Clear filters
        </Button>
      </div>
    </form>
  );
}
