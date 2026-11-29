import {
  type ActionGraph,
  isAddress,
  nodesOfType,
  TRIGGER_INPUT_TYPES,
  type TriggerInputType,
} from "@/lib/contracts";

export type TriggerInputSpec = {
  name: string;
  type: TriggerInputType;
  required: boolean;
  description: string;
};

export type RunInputValues = Record<string, string | boolean>;

const NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]{0,39}$/;

function isInputType(value: unknown): value is TriggerInputType {
  return typeof value === "string" && (TRIGGER_INPUT_TYPES as readonly string[]).includes(value);
}

export function triggerInputsOf(graph: ActionGraph): TriggerInputSpec[] {
  const trigger = nodesOfType(graph, "trigger")[0];
  const raw = trigger?.config.inputs;
  if (!Array.isArray(raw)) {
    return [];
  }
  const specs: TriggerInputSpec[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null) {
      continue;
    }
    const candidate = Object.fromEntries(Object.entries(entry));
    const name = candidate.name;
    const type = candidate.type;
    if (typeof name !== "string" || !NAME_PATTERN.test(name) || seen.has(name) || !isInputType(type)) {
      continue;
    }
    seen.add(name);
    specs.push({
      name,
      type,
      required: candidate.required === true,
      description: typeof candidate.description === "string" ? candidate.description : "",
    });
  }
  return specs;
}

export function initialRunValues(specs: readonly TriggerInputSpec[]): RunInputValues {
  return Object.fromEntries(specs.map((spec) => [spec.name, spec.type === "boolean" ? false : ""]));
}

export function reconcileRunValues(
  specs: readonly TriggerInputSpec[],
  values: RunInputValues,
): RunInputValues {
  const next: RunInputValues = {};
  for (const spec of specs) {
    const current = values[spec.name];
    const fallback = spec.type === "boolean" ? false : "";
    next[spec.name] =
      spec.type === "boolean"
        ? typeof current === "boolean"
          ? current
          : fallback
        : typeof current === "string"
          ? current
          : fallback;
  }
  return next;
}

export type RunInputResult =
  | { ok: true; input: Record<string, unknown> }
  | { ok: false; errors: Record<string, string> };

export function buildRunInput(
  specs: readonly TriggerInputSpec[],
  values: RunInputValues,
): RunInputResult {
  const input: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const spec of specs) {
    const raw = values[spec.name];
    if (spec.type === "boolean") {
      input[spec.name] = raw === true;
      continue;
    }
    const value = typeof raw === "string" ? raw.trim() : "";
    if (value === "") {
      if (spec.required) {
        errors[spec.name] = "This input is required.";
      }
      continue;
    }
    if (spec.type === "address") {
      if (!isAddress(value)) {
        errors[spec.name] = "Enter a 0x address with 40 hex digits.";
        continue;
      }
      input[spec.name] = value;
    } else if (spec.type === "number") {
      const parsed = Number(value);
      if (!Number.isFinite(parsed)) {
        errors[spec.name] = "Enter a number.";
        continue;
      }
      input[spec.name] = parsed;
    } else {
      input[spec.name] = value;
    }
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, input };
}

export const SAMPLE_ADDRESSES = {
  funded: "0x00000000000000000000000000000000000000a1",
  empty: "0x00000000000000000000000000000000000000a0",
} as const;

export const SAMPLE_RECIPIENT = "0x91afc4b7e2d9a06f15e83b2c7d4a1f986e053c0d";

const RECIPIENT_NAME = /^(to|recipient|payee|payto)$/i;
const AMOUNT_NAME = /amount|price|total/i;

export function sampleRunValues(specs: readonly TriggerInputSpec[], owner: string | null): RunInputValues {
  return Object.fromEntries(
    specs.map((spec): [string, string | boolean] => {
      switch (spec.type) {
        case "boolean":
          return [spec.name, false];
        case "address":
          return [spec.name, RECIPIENT_NAME.test(spec.name) ? SAMPLE_RECIPIENT : (owner ?? SAMPLE_RECIPIENT)];
        case "number":
          return [spec.name, "1"];
        case "string":
          return [spec.name, AMOUNT_NAME.test(spec.name) ? "0.03" : "sample"];
      }
    }),
  );
}
