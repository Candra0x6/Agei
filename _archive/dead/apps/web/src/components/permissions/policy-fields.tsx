"use client";

import { expiryOptionsFor, type PolicyFormErrors, type PolicyFormValues, periodOptionsFor } from "@/lib/permissions/policy-form";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export type PolicyFieldsProps = {
  values: PolicyFormValues;
  errors: PolicyFormErrors;
  onChange: (patch: Partial<PolicyFormValues>) => void;
  labelLocked?: boolean;
  canKeepExpiry?: boolean;
  currentPeriodSeconds?: number;
};

export function PolicyFields({
  values,
  errors,
  onChange,
  labelLocked = false,
  canKeepExpiry = false,
  currentPeriodSeconds,
}: PolicyFieldsProps) {
  return (
    <div className="flex flex-col gap-4">
      <Field
        label="Agent name"
        hint="Only you see this. It helps you tell agents apart."
        error={errors.label}
        required
      >
        <Input
          value={values.label}
          disabled={labelLocked}
          maxLength={60}
          autoComplete="off"
          onChange={(event) => onChange({ label: event.target.value })}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Most per call (QUSDC)"
          hint="A single payment above this is refused."
          error={errors.perCall}
          required
        >
          <Input
            mono
            inputMode="decimal"
            autoComplete="off"
            value={values.perCall}
            onChange={(event) => onChange({ perCall: event.target.value })}
          />
        </Field>
        <Field
          label="Most per period (QUSDC)"
          hint="All payments in one period together stay under this."
          error={errors.perPeriod}
          required
        >
          <Input
            mono
            inputMode="decimal"
            autoComplete="off"
            value={values.perPeriod}
            onChange={(event) => onChange({ perPeriod: event.target.value })}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Period length" hint="The budget refills after each period." error={errors.periodSeconds} required>
          <SimpleSelect
            aria-label="Period length"
            value={values.periodSeconds}
            onValueChange={(periodSeconds) => onChange({ periodSeconds })}
            options={periodOptionsFor(currentPeriodSeconds)}
          />
        </Field>
        <Field label="Permission expires" hint="After this the agent cannot pay at all." error={errors.expirySeconds} required>
          <SimpleSelect
            aria-label="Permission expiry"
            value={values.expirySeconds}
            onValueChange={(expirySeconds) => onChange({ expirySeconds })}
            options={expiryOptionsFor(canKeepExpiry)}
          />
        </Field>
      </div>
      <Field
        label="Recipients the agent may pay"
        hint="One address per line. Leave it empty and the agent may pay any recipient, which is less safe."
        error={errors.payees}
        optional
      >
        <Textarea
          mono
          rows={3}
          spellCheck={false}
          autoComplete="off"
          value={values.payees}
          onChange={(event) => onChange({ payees: event.target.value })}
        />
      </Field>
    </div>
  );
}
