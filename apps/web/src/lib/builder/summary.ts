import {
  componentFor,
  formatQusdc,
  isAddress,
  type NodeType,
  shortAddress,
  tryParseQusdc,
} from "@/lib/contracts";

export const OPERATOR_SYMBOLS: Record<string, string> = {
  eq: "==",
  neq: "!=",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
  contains: "contains",
  exists: "exists",
};

function text(config: Record<string, unknown>, key: string): string {
  const value = config[key];
  return typeof value === "string" ? value : "";
}

function records(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((entry): Record<string, unknown>[] =>
    typeof entry === "object" && entry !== null && !Array.isArray(entry)
      ? [Object.fromEntries(Object.entries(entry))]
      : [],
  );
}

export function clip(value: string, max = 40): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function labelFor(type: NodeType, config: Record<string, unknown>): string {
  const title = config.title;
  if (typeof title === "string" && title.trim() !== "") {
    return title.trim();
  }
  return componentFor(type).name;
}

function names(value: unknown): string[] {
  return records(value)
    .map((entry) => text(entry, "name"))
    .filter((name) => name !== "");
}

export function referenceLabel(value: string): string {
  const match = /^\{\{\s*([^{}]+?)\s*\}\}$/.exec(value.trim());
  if (match === null || match[1] === undefined) {
    return value.trim();
  }
  const segments = match[1].split(".").filter((segment) => segment !== "");
  const meaningful = segments.filter((segment) => segment !== "raw" && segment !== "formatted");
  return meaningful[meaningful.length - 1] ?? match[1];
}

export function recipientLabel(value: string): string {
  const trimmed = value.trim();
  if (trimmed === "") {
    return "?";
  }
  return isAddress(trimmed) ? shortAddress(trimmed) : trimmed;
}

export function hostOf(url: string): string {
  const stripped = url.trim().replace(/^https?:\/\//, "");
  return stripped.split(/[/?#]/)[0] ?? "";
}

function payee(value: string): string {
  if (value === "owner" || value === "") {
    return "owner";
  }
  return shortAddress(value);
}

export function summarize(type: NodeType, config: Record<string, unknown>): string {
  switch (type) {
    case "trigger": {
      const inputs = names(config.inputs);
      return inputs.length === 0 ? "no inputs yet" : `inputs: ${inputs.join(", ")}`;
    }
    case "respond": {
      const fields = names(config.fields);
      return fields.length === 0 ? "no fields yet" : `returns: ${fields.join(", ")}`;
    }
    case "qie_wallet": {
      const address = text(config, "address");
      const tokens = Array.isArray(config.tokens)
        ? config.tokens.filter((token): token is string => typeof token === "string")
        : [];
      return address === "" ? "no address yet" : `${address} / ${tokens.join(", ")}`;
    }
    case "qie_id": {
      const name = text(config, "name");
      return name === "" ? "no name yet" : name;
    }
    case "api_request": {
      const url = text(config, "url").replace(/^https?:\/\//, "");
      return `${text(config, "method") || "GET"} ${url}`;
    }
    case "condition": {
      const left = text(config, "left");
      const operator = text(config, "operator");
      const symbol = OPERATOR_SYMBOLS[operator] ?? operator;
      if (left === "") {
        return "no value yet";
      }
      return operator === "exists" ? `${left} exists` : `${left} ${symbol} ${text(config, "right")}`;
    }
    case "x402_payment": {
      const parsed = tryParseQusdc(text(config, "amount"));
      const amount = parsed === null ? text(config, "amount") : formatQusdc(parsed);
      return `${amount} QUSDC to ${payee(text(config, "payTo"))}`;
    }
    case "qusdc_transfer":
      return `${referenceLabel(text(config, "amount")) || "?"} QUSDC to ${recipientLabel(text(config, "to"))}`;
    case "qiedex_quote":
      return `${referenceLabel(text(config, "amountIn")) || "?"} QUSDC for WQIE`;
    case "qiedex_swap":
      return `${referenceLabel(text(config, "amountIn")) || "?"} QUSDC to WQIE`;
    case "x402_call": {
      const host = hostOf(text(config, "url"));
      return host === "" ? "no API yet" : `${text(config, "method") || "GET"} ${host}`;
    }
  }
}

export type NodeIndicator = { kind: "payment" | "permission" | "quote"; label: string };

export function indicatorFor(type: NodeType, config: Record<string, unknown>): NodeIndicator | null {
  switch (type) {
    case "x402_payment": {
      const parsed = tryParseQusdc(text(config, "amount"));
      return {
        kind: "payment",
        label: parsed === null ? "charges the caller" : `charges ${formatQusdc(parsed)} QUSDC`,
      };
    }
    case "qusdc_transfer":
    case "qiedex_swap":
    case "x402_call":
      return { kind: "permission", label: "moves funds, inside agent permissions" };
    case "qiedex_quote":
      return { kind: "quote", label: "quote, not a swap" };
    default:
      return null;
  }
}
