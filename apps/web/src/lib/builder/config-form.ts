import type { ConfigIssue } from "@/lib/contracts";

export type SchemaKind = "string" | "number" | "enum" | "enum-array" | "array" | "record" | "unknown";

export type SchemaProperty = {
  kind: SchemaKind;
  options: string[];
  required: boolean;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : null;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

export function schemaProperty(schema: Record<string, unknown>, key: string): SchemaProperty {
  const properties = asRecord(schema.properties);
  const property = properties ? asRecord(properties[key]) : null;
  const required = stringList(schema.required).includes(key);
  if (!property) {
    return { kind: "unknown", options: [], required };
  }
  const options = stringList(property.enum);
  if (options.length > 0) {
    return { kind: "enum", options, required };
  }
  switch (property.type) {
    case "array": {
      const items = asRecord(property.items);
      const itemOptions = items ? stringList(items.enum) : [];
      return { kind: itemOptions.length > 0 ? "enum-array" : "array", options: itemOptions, required };
    }
    case "number":
    case "integer":
      return { kind: "number", options: [], required };
    case "object":
      return { kind: "record", options: [], required };
    case "string":
      return { kind: "string", options: [], required };
    default:
      return { kind: "unknown", options: [], required };
  }
}

export const OPERATOR_LABELS: Record<string, string> = {
  eq: "equals",
  neq: "does not equal",
  gt: "is greater than",
  gte: "is greater than or equal to",
  lt: "is less than",
  lte: "is less than or equal to",
  contains: "contains",
  exists: "has a value",
};

export const TRIGGER_TYPE_LABELS: Record<string, string> = {
  string: "Text",
  number: "Number",
  boolean: "True or false",
  address: "Wallet address",
};

export function optionLabel(key: string, option: string): string {
  if (key === "operator") {
    return OPERATOR_LABELS[option] ?? option;
  }
  return option;
}

export function messageFor(label: string, message: string): string {
  const first = message.charAt(0);
  if (first !== "" && first === first.toLowerCase() && first !== first.toUpperCase()) {
    return `${label} ${message}`;
  }
  return `${label}: ${message}`;
}

export function issuesForField(issues: readonly ConfigIssue[], key: string): ConfigIssue[] {
  return issues.filter((issue) => {
    const [head] = issue.path.split(".");
    return head === key;
  });
}

export function issueForRow(
  issues: readonly ConfigIssue[],
  key: string,
  index: number,
  column: string,
): string | undefined {
  const exact = `${key}.${index}.${column}`;
  return issues.find((issue) => issue.path === exact)?.message;
}

export function fieldLevelIssue(issues: readonly ConfigIssue[], key: string): string | undefined {
  return issues.find((issue) => issue.path === key)?.message;
}

export function numberFromText(value: string): number | string | undefined {
  const trimmed = value.trim();
  if (trimmed === "") {
    return undefined;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : trimmed;
}

export function withValue(
  config: Record<string, unknown>,
  key: string,
  value: unknown,
): Record<string, unknown> {
  if (value === undefined) {
    return Object.fromEntries(Object.entries(config).filter(([entry]) => entry !== key));
  }
  return { ...config, [key]: value };
}

export type KeyValueRow = { id: number; key: string; value: string };

export function recordToRows(value: unknown, firstId = 1): KeyValueRow[] {
  const source = asRecord(value);
  if (!source) {
    return [];
  }
  return Object.entries(source).map(([key, entry], index) => ({
    id: firstId + index,
    key,
    value: typeof entry === "string" ? entry : String(entry),
  }));
}

export function rowsToRecord(rows: readonly KeyValueRow[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const row of rows) {
    const key = row.key.trim();
    if (key !== "" && !(key in result)) {
      result[key] = row.value;
    }
  }
  return result;
}

export function recordsEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
