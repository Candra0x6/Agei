import { type ActionGraph, nodesOfType, parseNodeConfig, type TriggerInputType } from "@/lib/contracts";

export const SAMPLE_ADDRESS = "0x00000000000000000000000000000000000000a1";

export type TriggerField = {
  name: string;
  type: TriggerInputType;
  required: boolean;
  description: string;
};

export function triggerFieldsOf(graph: ActionGraph): TriggerField[] {
  const node = nodesOfType(graph, "trigger")[0];
  if (!node) {
    return [];
  }
  const parsed = parseNodeConfig("trigger", node.config);
  return parsed.ok ? parsed.data.inputs : [];
}

export function sampleValueFor(type: TriggerInputType): string {
  switch (type) {
    case "address":
      return SAMPLE_ADDRESS;
    case "number":
      return "1";
    case "boolean":
      return "true";
    case "string":
      return "example";
  }
}

export type FieldValues = Record<string, string>;

export function sampleValues(fields: readonly TriggerField[]): FieldValues {
  return Object.fromEntries(fields.map((field) => [field.name, sampleValueFor(field.type)]));
}

export type BuiltInput = { ok: true; input: Record<string, unknown> } | { ok: false; errors: Record<string, string> };

export function buildInput(fields: readonly TriggerField[], values: FieldValues): BuiltInput {
  const input: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const raw = (values[field.name] ?? "").trim();
    if (raw === "") {
      if (field.required) {
        errors[field.name] = "This input is required.";
      }
      continue;
    }
    if (field.type === "number") {
      const parsed = Number(raw);
      if (Number.isNaN(parsed)) {
        errors[field.name] = "Enter a number.";
      } else {
        input[field.name] = parsed;
      }
    } else if (field.type === "boolean") {
      if (raw !== "true" && raw !== "false") {
        errors[field.name] = "Enter true or false.";
      } else {
        input[field.name] = raw === "true";
      }
    } else if (field.type === "address") {
      if (!/^0x[0-9a-fA-F]{40}$/.test(raw)) {
        errors[field.name] = "Use 0x followed by 40 hex characters.";
      } else {
        input[field.name] = raw;
      }
    } else {
      input[field.name] = raw;
    }
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, input };
}
