import {
  type Address,
  describeError,
  formatQusdc,
  type GatePolicy,
  isAddress,
  type PolicyView,
  PortError,
  shortAddress,
  toAddress,
  tryParseQusdc,
} from "@/lib/contracts";
import { EXPIRY_OPTIONS, formatDuration, PERIOD_OPTIONS } from "./format";
import type { PayerPrefill } from "./payer-link";

export const MAX_QUSDC_CAP = 10_000n * 1_000_000n;
export const RECOMMENDED_ALLOWANCE = 500_000n;
export const ALLOWANCE_PRESETS: readonly bigint[] = [100_000n, 500_000n, 1_000_000n, 5_000_000n];
export const KEEP_EXPIRY = "keep";
export const MAX_PAYEES = 10;
export const MAX_LABEL_LENGTH = 40;

export type PolicyFormValues = {
  label: string;
  perCall: string;
  perPeriod: string;
  periodSeconds: string;
  expirySeconds: string;
  payees: string;
};

export type PolicyFormField = keyof PolicyFormValues;
export type PolicyFormErrors = Partial<Record<PolicyFormField, string>>;

export type ValidPolicyForm = {
  label: string;
  policy: GatePolicy;
  payees: Address[];
  perCall: bigint;
  perPeriod: bigint;
};

export type PolicyFormResult = { ok: true; value: ValidPolicyForm } | { ok: false; errors: PolicyFormErrors };

export type AmountResult = { ok: true; value: bigint } | { ok: false; error: string };

export function parseAmountInput(raw: string): AmountResult {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { ok: false, error: "Enter an amount." };
  }
  const parsed = tryParseQusdc(trimmed);
  if (parsed === null) {
    return { ok: false, error: "Use a number with at most 6 decimals, for example 0.50." };
  }
  if (parsed <= 0n) {
    return { ok: false, error: "Enter an amount above 0." };
  }
  if (parsed > MAX_QUSDC_CAP) {
    return { ok: false, error: "Choose 10,000 QUSDC or less. Unlimited amounts are not offered." };
  }
  return { ok: true, value: parsed };
}

export type PayeesResult = { ok: true; payees: Address[] } | { ok: false; error: string };

export function parsePayees(raw: string): PayeesResult {
  const items = raw.split(/[\s,;]+/).filter((item) => item !== "");
  const payees: Address[] = [];
  for (const item of items) {
    if (!isAddress(item)) {
      return { ok: false, error: `${shortAddress(item)} is not a valid address. Use 0x followed by 40 hex characters.` };
    }
    const address = toAddress(item);
    if (!payees.includes(address)) {
      payees.push(address);
    }
  }
  if (payees.length > MAX_PAYEES) {
    return { ok: false, error: `Add at most ${MAX_PAYEES} recipients.` };
  }
  return { ok: true, payees };
}

export function suggestedLimits(priceAtomic: bigint) {
  return {
    perCall: priceAtomic * 2n,
    perPeriod: priceAtomic * 3n,
    periodSeconds: 86400,
    expirySeconds: 86400,
  };
}

export function defaultPolicyValues(prefill: PayerPrefill | null): PolicyFormValues {
  if (prefill) {
    const suggested = suggestedLimits(prefill.priceAtomic);
    return {
      label: `Agent for ${prefill.actionSlug}`.slice(0, MAX_LABEL_LENGTH),
      perCall: formatQusdc(suggested.perCall),
      perPeriod: formatQusdc(suggested.perPeriod),
      periodSeconds: String(suggested.periodSeconds),
      expirySeconds: String(suggested.expirySeconds),
      payees: prefill.payee,
    };
  }
  return {
    label: "",
    perCall: formatQusdc(50_000n),
    perPeriod: formatQusdc(200_000n),
    periodSeconds: "86400",
    expirySeconds: "86400",
    payees: "",
  };
}

export function valuesFromPolicy(view: PolicyView, nowSeconds: number): PolicyFormValues {
  const stillValid = view.policy.expiresAt === 0 || view.policy.expiresAt > nowSeconds;
  return {
    label: view.label,
    perCall: formatQusdc(view.policy.perTxLimit),
    perPeriod: formatQusdc(view.policy.periodLimit),
    periodSeconds: String(view.policy.periodSeconds),
    expirySeconds: stillValid ? KEEP_EXPIRY : "86400",
    payees: view.payees.join("\n"),
  };
}

export function periodOptionsFor(currentSeconds?: number): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = PERIOD_OPTIONS.map((option) => ({
    value: String(option.seconds),
    label: option.label,
  }));
  if (currentSeconds !== undefined && !PERIOD_OPTIONS.some((option) => option.seconds === currentSeconds)) {
    options.push({ value: String(currentSeconds), label: `${formatDuration(currentSeconds)} (current)` });
  }
  return options;
}

export function expiryOptionsFor(canKeep: boolean): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = EXPIRY_OPTIONS.map((option) => ({
    value: String(option.seconds),
    label: `${option.label} from now`,
  }));
  if (canKeep) {
    options.unshift({ value: KEEP_EXPIRY, label: "Keep the current expiry" });
  }
  return options;
}

const INVALID_PERIOD_MESSAGE =
  describeError(new PortError("invalid_policy", "")).hint ?? "Use a period longer than zero and limits above zero.";

export type ValidateOptions = { nowSeconds: number; keepExpiresAt?: number; requireLabel?: boolean };

export function validatePolicyForm(values: PolicyFormValues, options: ValidateOptions): PolicyFormResult {
  const errors: PolicyFormErrors = {};

  const label = values.label.trim();
  if (options.requireLabel !== false) {
    if (label === "") {
      errors.label = "Give the agent a name so you can recognise it later.";
    } else if (label.length > MAX_LABEL_LENGTH) {
      errors.label = `Use at most ${MAX_LABEL_LENGTH} characters.`;
    }
  }

  const perCall = parseAmountInput(values.perCall);
  if (!perCall.ok) {
    errors.perCall = perCall.error;
  }
  const perPeriod = parseAmountInput(values.perPeriod);
  if (!perPeriod.ok) {
    errors.perPeriod = perPeriod.error;
  }
  if (perCall.ok && perPeriod.ok && perPeriod.value < perCall.value) {
    errors.perPeriod = "The period limit must be at least the per-call limit, otherwise a single call could never fit.";
  }

  const periodSeconds = Number(values.periodSeconds);
  if (!Number.isInteger(periodSeconds) || periodSeconds <= 0) {
    errors.periodSeconds = INVALID_PERIOD_MESSAGE;
  }

  let expiresAt = 0;
  if (values.expirySeconds === KEEP_EXPIRY && options.keepExpiresAt !== undefined) {
    expiresAt = options.keepExpiresAt;
  } else {
    const expirySeconds = Number(values.expirySeconds);
    if (!Number.isInteger(expirySeconds) || expirySeconds <= 0) {
      errors.expirySeconds = "Choose when this permission should stop working.";
    } else {
      expiresAt = options.nowSeconds + expirySeconds;
    }
  }

  const payees = parsePayees(values.payees);
  if (!payees.ok) {
    errors.payees = payees.error;
  }

  if (Object.keys(errors).length > 0 || !perCall.ok || !perPeriod.ok || !payees.ok) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      label,
      perCall: perCall.value,
      perPeriod: perPeriod.value,
      payees: payees.payees,
      policy: {
        active: true,
        expiresAt,
        perTxLimit: perCall.value.toString(),
        periodLimit: perPeriod.value.toString(),
        periodSeconds,
        payeeAllowlistOn: payees.payees.length > 0,
      },
    },
  };
}

export function diffPayees(current: readonly Address[], next: readonly Address[]) {
  return {
    add: next.filter((payee) => !current.includes(payee)),
    remove: current.filter((payee) => !next.includes(payee)),
  };
}

export function policyHasChanges(view: PolicyView, next: ValidPolicyForm): boolean {
  const { add, remove } = diffPayees(view.payees, next.payees);
  return (
    add.length > 0 ||
    remove.length > 0 ||
    view.policy.perTxLimit !== next.policy.perTxLimit ||
    view.policy.periodLimit !== next.policy.periodLimit ||
    view.policy.periodSeconds !== next.policy.periodSeconds ||
    view.policy.expiresAt !== next.policy.expiresAt ||
    view.policy.active !== next.policy.active
  );
}
