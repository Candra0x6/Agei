"use client";

import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import {
  type ActionSummary,
  DEFAULT_SLIPPAGE_BPS,
  formatQusdcCompact,
  type TemplateKind,
  toolNameFromSlug,
  TOKENS,
} from "@/lib/contracts";
import { formatDuration, EXPIRY_OPTIONS, PERIOD_OPTIONS } from "@/lib/permissions/format";
import {
  type GrantFormErrors,
  type GrantFormValues,
  KEEP_EXPIRY,
  MAX_SLIPPAGE_BPS,
  parseAmountInput,
  slippagePercentText,
} from "@/lib/permissions/grant-form";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PillChoice, type PillOption } from "./pill-choice";
import { RecipientEditor } from "./recipient-editor";
import { periodNoun } from "./format";

const PERIOD_LABELS: Record<number, string> = { 3600: "Hour", 86_400: "Day", 604_800: "Week" };
const EXPIRY_LABELS: Record<number, string> = { 3600: "1h", 86_400: "24h", 604_800: "7d", 2_592_000: "30d" };

export type AllowanceView = {
  allowance: bigint | undefined;
  committed: bigint;
  onApproveMore: () => void;
};

export type GrantFieldsProps = {
  values: GrantFormValues;
  errors: GrantFormErrors;
  onChange: (patch: Partial<GrantFormValues>) => void;
  actions: readonly ActionSummary[];
  disabled: boolean;
  keepExpiry: boolean;
  currentPeriodSeconds?: number;
  allowance: AllowanceView;
};

function FieldMessage({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-1.5 text-control font-medium text-bad">
      <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function AmountInput({ value, onChange, disabled }: { value: string; onChange: (value: string) => void; disabled: boolean }) {
  return (
    <div className="relative">
      <Input
        mono
        inputMode="decimal"
        autoComplete="off"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="pr-16"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] uppercase text-ink-3"
      >
        QUSDC
      </span>
    </div>
  );
}

function toggled<T>(list: readonly T[], item: T, on: boolean): T[] {
  const without = list.filter((candidate) => candidate !== item);
  return on ? [...without, item] : without;
}

export function AllowanceNote({ values, allowance }: { values: GrantFormValues; allowance: AllowanceView }) {
  const period = parseAmountInput(values.perPeriod);
  const needed = period.ok ? allowance.committed + period.value : null;
  const known = allowance.allowance;
  const short = known !== undefined && needed !== null && needed > known;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-field border border-hairline bg-surface px-3.5 py-2.5">
        <span className="mono-label">Allowance</span>
        <span className="font-mono text-[12.5px] tracking-normal text-ink">
          {known === undefined ? "Reading…" : `${formatQusdcCompact(known)} QUSDC`}
        </span>
      </div>
      {short && known !== undefined && needed !== null ? (
        <Banner
          tone="warning"
          title={known === 0n ? "Approve QUSDC first" : "Your allowance is lower than these limits"}
          action={
            <Button size="sm" variant="outline" onClick={allowance.onApproveMore}>
              Approve more
            </Button>
          }
        >
          {known === 0n
            ? "The Gate cannot move any QUSDC yet, so every call would fail. Approve an allowance before you sign."
            : `You approved ${formatQusdcCompact(known)} QUSDC. With this limit and your other agents' limits the total could reach ${formatQusdcCompact(needed)} QUSDC, so some calls may fail with "Spending is not approved".`}
        </Banner>
      ) : null}
    </div>
  );
}

export function GrantFields({
  values,
  errors,
  onChange,
  actions,
  disabled,
  keepExpiry,
  currentPeriodSeconds,
  allowance,
}: GrantFieldsProps) {
  const periodOptions: PillOption[] = PERIOD_OPTIONS.map((option) => ({
    value: String(option.seconds),
    label: PERIOD_LABELS[option.seconds] ?? formatDuration(option.seconds),
  }));
  if (currentPeriodSeconds !== undefined && !PERIOD_OPTIONS.some((option) => option.seconds === currentPeriodSeconds)) {
    periodOptions.push({ value: String(currentPeriodSeconds), label: formatDuration(currentPeriodSeconds) });
  }
  const expiryOptions: PillOption[] = EXPIRY_OPTIONS.map((option) => ({
    value: String(option.seconds),
    label: EXPIRY_LABELS[option.seconds] ?? formatDuration(option.seconds),
  }));
  if (keepExpiry) {
    expiryOptions.unshift({ value: KEEP_EXPIRY, label: "Keep" });
  }
  const transfer = values.templates.includes("transfer");
  const swap = values.templates.includes("swap");
  const wqie = TOKENS.WQIE.address;

  function setTemplate(template: TemplateKind, on: boolean) {
    onChange({ templates: toggled(values.templates, template, on) });
  }

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
        <legend className="mb-1 text-control font-semibold text-ink">Actions this agent may call</legend>
        {actions.length === 0 ? (
          <p className="text-control text-ink-2">
            No published free actions yet. Publish one in Studio, then come back to choose it.
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {actions.map((action) => (
              <li key={action.id}>
                <Field
                  inline
                  label={
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span>{action.name}</span>
                      <span className="font-mono text-[12px] font-normal text-ink-3">{toolNameFromSlug(action.slug)}</span>
                    </span>
                  }
                >
                  <Checkbox
                    checked={values.allowedActionIds.includes(action.id)}
                    disabled={disabled}
                    onCheckedChange={(checked) =>
                      onChange({ allowedActionIds: toggled(values.allowedActionIds, action.id, checked === true) })
                    }
                  />
                </Field>
              </li>
            ))}
          </ul>
        )}
        {errors.allowedActionIds ? <FieldMessage>{errors.allowedActionIds}</FieldMessage> : null}
      </fieldset>

      <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
        <legend className="mb-1 text-control font-semibold text-ink">Can</legend>
        <Field inline label="Transfer QUSDC to a recipient">
          <Checkbox checked={transfer} disabled={disabled} onCheckedChange={(checked) => setTemplate("transfer", checked === true)} />
        </Field>
        <Field inline label="Swap QUSDC to WQIE on QIEDEX">
          <Checkbox checked={swap} disabled={disabled} onCheckedChange={(checked) => setTemplate("swap", checked === true)} />
        </Field>
        {errors.templates ? <FieldMessage>{errors.templates}</FieldMessage> : null}
      </fieldset>

      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          <Field label="Per call" error={errors.perCall} hint="The most one call may move.">
            <AmountInput value={values.perCall} disabled={disabled} onChange={(next) => onChange({ perCall: next })} />
          </Field>
          <Field
            label={`Per ${periodNoun(Number(values.periodSeconds))}`}
            error={errors.perPeriod}
            hint="Anything above this asks you first."
          >
            <AmountInput value={values.perPeriod} disabled={disabled} onChange={(next) => onChange({ perPeriod: next })} />
          </Field>
        </div>
        <PillChoice
          label="Period"
          options={periodOptions}
          value={values.periodSeconds}
          onChange={(next) => onChange({ periodSeconds: next })}
          disabled={disabled}
        />
        {errors.periodSeconds ? <FieldMessage>{errors.periodSeconds}</FieldMessage> : null}
        <PillChoice
          label="Expires"
          options={expiryOptions}
          value={values.expirySeconds}
          onChange={(next) => onChange({ expirySeconds: next })}
          disabled={disabled}
        />
        {errors.expirySeconds ? <FieldMessage>{errors.expirySeconds}</FieldMessage> : null}
      </div>

      {transfer ? (
        <RecipientEditor
          recipients={values.recipients}
          error={errors.recipients}
          disabled={disabled}
          onChange={(next) => onChange({ recipients: next })}
        />
      ) : null}

      {swap ? (
        <div className="flex flex-col gap-4">
          <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
            <legend className="mb-1 text-control font-semibold text-ink">Output assets</legend>
            <Field inline label="WQIE, wrapped QIE">
              <Checkbox
                checked={values.assetsOut.includes(wqie)}
                disabled={disabled}
                onCheckedChange={(checked) => onChange({ assetsOut: toggled(values.assetsOut, wqie, checked === true) })}
              />
            </Field>
            <p className="text-control text-ink-3">WQIE is the only output asset QIEDEX swaps support today.</p>
            {errors.assetsOut ? <FieldMessage>{errors.assetsOut}</FieldMessage> : null}
          </fieldset>
          <Field
            label="Slippage"
            error={errors.slippagePercent}
            hint={`Default ${slippagePercentText(DEFAULT_SLIPPAGE_BPS)} percent, at most ${MAX_SLIPPAGE_BPS / 100}.`}
          >
            <div className="relative max-w-[200px]">
              <Input
                mono
                inputMode="decimal"
                autoComplete="off"
                value={values.slippagePercent}
                disabled={disabled}
                onChange={(event) => onChange({ slippagePercent: event.target.value })}
                className="pr-10"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-ink-3"
              >
                %
              </span>
            </div>
          </Field>
        </div>
      ) : null}

      <AllowanceNote values={values} allowance={allowance} />
    </div>
  );
}
