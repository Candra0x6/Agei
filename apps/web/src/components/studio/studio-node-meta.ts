import { type NodeType, tryParseQusdc } from "@/lib/contracts";
import {
  clip,
  hostOf,
  OPERATOR_SYMBOLS,
  recipientLabel,
  referenceLabel,
  summarize,
} from "@/lib/builder/summary";

export { referenceLabel };

export type NodeChip = {
  value: string;
  unit?: string;
  numeric?: boolean;
  secondary?: string;
};

function amountChip(raw: string, secondary: string): NodeChip {
  const amount = raw.trim();
  if (amount === "") {
    return { value: "set an amount", secondary };
  }
  const literal = tryParseQusdc(amount) !== null;
  return { value: literal ? amount : referenceLabel(amount), unit: "QUSDC", numeric: literal, secondary };
}

function text(config: Record<string, unknown>, key: string): string {
  const value = config[key];
  return typeof value === "string" ? value : "";
}

function namesOf(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((entry): string[] => {
    if (typeof entry !== "object" || entry === null) {
      return [];
    }
    const name: unknown = Object.fromEntries(Object.entries(entry)).name;
    return typeof name === "string" && name !== "" ? [name] : [];
  });
}

export function nodeChip(type: NodeType, config: Record<string, unknown>): NodeChip {
  switch (type) {
    case "trigger": {
      const inputs = namesOf(config.inputs);
      return { value: inputs.length === 0 ? "no input" : inputs.join(", ") };
    }
    case "qie_wallet": {
      const tokens = Array.isArray(config.tokens)
        ? config.tokens.filter((token): token is string => typeof token === "string")
        : [];
      return { value: tokens.length === 0 ? "no tokens" : tokens.join(" · ") };
    }
    case "condition": {
      const left = referenceLabel(text(config, "left"));
      const operator = text(config, "operator");
      if (left === "") {
        return { value: "no rule yet" };
      }
      const symbol = OPERATOR_SYMBOLS[operator] ?? operator;
      return {
        value:
          operator === "exists"
            ? `${left} exists`
            : `${left} ${symbol} ${referenceLabel(text(config, "right"))}`,
      };
    }
    case "x402_payment": {
      const amount = text(config, "amount").trim();
      return { value: amount === "" ? "set a price" : amount, unit: amount === "" ? undefined : "QUSDC", numeric: amount !== "" };
    }
    case "qusdc_transfer":
      return amountChip(text(config, "amount"), `to ${recipientLabel(text(config, "to"))}`);
    case "qiedex_quote":
      return amountChip(text(config, "amountIn"), "quote only, no swap");
    case "qiedex_swap":
      return amountChip(text(config, "amountIn"), "to WQIE");
    case "x402_call": {
      const host = hostOf(text(config, "url"));
      const maximum = text(config, "maxAmount").trim();
      return {
        value: host === "" ? "set an API" : host,
        secondary: maximum === "" ? undefined : `pays up to ${maximum} QUSDC`,
      };
    }
    case "qie_id": {
      const name = referenceLabel(text(config, "name"));
      return { value: name === "" ? "no name yet" : name };
    }
    case "respond": {
      const count = namesOf(config.fields).length;
      return { value: count === 0 ? "no fields" : `${count} ${count === 1 ? "field" : "fields"}` };
    }
    default:
      return { value: clip(summarize(type, config), 24) };
  }
}

const NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export function isReferenceSafeName(name: string): boolean {
  return NAME_PATTERN.test(name);
}

export function replaceTriggerReference(value: unknown, from: string, to: string): unknown {
  if (typeof value === "string") {
    return value.replace(new RegExp(`\\{\\{trigger\\.${from}(?![A-Za-z0-9_])`, "g"), `{{trigger.${to}`);
  }
  if (Array.isArray(value)) {
    return value.map((item) => replaceTriggerReference(item, from, to));
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, replaceTriggerReference(item, from, to)]),
    );
  }
  return value;
}
