import { nodeLabel } from "./catalog";
import { type ActionGraph, ancestorsOf, findNode, type GraphNode, topologicalOrder } from "./graph";
import { parseNodeConfig } from "./node-config";
import { SECRET_NAME_PATTERN } from "./constants";

export type TemplateReference =
  | { kind: "trigger"; raw: string; path: string[] }
  | { kind: "secret"; raw: string; name: string }
  | { kind: "node"; raw: string; nodeId: string; path: string[] }
  | { kind: "invalid"; raw: string; problem: string };

const TEMPLATE_PATTERN = /\{\{\s*([^{}]*?)\s*\}\}/g;
const SEGMENT_PATTERN = /^[A-Za-z0-9_-]+$/;

export function parseReference(raw: string): TemplateReference {
  const segments = raw.split(".");
  if (segments.length < 2 || segments.some((segment) => !SEGMENT_PATTERN.test(segment))) {
    return { kind: "invalid", raw, problem: `"${raw}" is not a valid reference.` };
  }
  const [head, second, ...rest] = segments;
  if (head === undefined || second === undefined) {
    return { kind: "invalid", raw, problem: `"${raw}" is not a valid reference.` };
  }
  if (head === "trigger") {
    return { kind: "trigger", raw, path: [second, ...rest] };
  }
  if (head === "secret") {
    if (rest.length > 0 || !SECRET_NAME_PATTERN.test(second)) {
      return { kind: "invalid", raw, problem: `"${raw}" is not a valid secret. Use {{secret.NAME}}.` };
    }
    return { kind: "secret", raw, name: second };
  }
  if (second !== "output") {
    return {
      kind: "invalid",
      raw,
      problem: `"${raw}" should look like {{${head}.output.field}}.`,
    };
  }
  return { kind: "node", raw, nodeId: head, path: rest };
}

export function extractReferences(template: string): TemplateReference[] {
  const references: TemplateReference[] = [];
  for (const match of template.matchAll(TEMPLATE_PATTERN)) {
    references.push(parseReference((match[1] ?? "").trim()));
  }
  return references;
}

export function collectStrings(value: unknown, into: string[] = []): string[] {
  if (typeof value === "string") {
    into.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) {
      collectStrings(item, into);
    }
  } else if (typeof value === "object" && value !== null) {
    for (const item of Object.values(value)) {
      collectStrings(item, into);
    }
  }
  return into;
}

export type TemplateScope = {
  trigger: Record<string, unknown>;
  outputs: Record<string, unknown>;
  getSecret: (name: string) => string | undefined;
};

export type TemplateMode = "value" | "summary";

export type TemplateFailure = {
  ok: false;
  code: "template_unresolved" | "secret_missing";
  message: string;
  reference: string;
};

export type TemplateResult<T> = { ok: true; value: T } | TemplateFailure;

export function secretMarker(name: string): string {
  return `«secret:${name}»`;
}

function readPath(root: unknown, path: string[]): unknown {
  let current: unknown = root;
  for (const segment of path) {
    if (Array.isArray(current)) {
      const index = Number(segment);
      current = Number.isInteger(index) ? current[index] : undefined;
    } else if (typeof current === "object" && current !== null) {
      current = Object.entries(current).find(([key]) => key === segment)?.[1];
    } else {
      return undefined;
    }
  }
  return current;
}

function stringify(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value);
  }
  return JSON.stringify(value) ?? "";
}

function resolveReference(
  reference: TemplateReference,
  scope: TemplateScope,
  mode: TemplateMode,
): TemplateResult<unknown> {
  switch (reference.kind) {
    case "invalid":
      return { ok: false, code: "template_unresolved", message: reference.problem, reference: reference.raw };
    case "secret": {
      const secret = scope.getSecret(reference.name);
      if (secret === undefined) {
        return {
          ok: false,
          code: "secret_missing",
          message: `The secret ${reference.name} is not defined in Settings.`,
          reference: reference.raw,
        };
      }
      return { ok: true, value: mode === "summary" ? secretMarker(reference.name) : secret };
    }
    case "trigger": {
      const value = readPath(scope.trigger, reference.path);
      if (value === undefined) {
        return {
          ok: false,
          code: "template_unresolved",
          message: `The input "${reference.path.join(".")}" was not provided.`,
          reference: reference.raw,
        };
      }
      return { ok: true, value };
    }
    case "node": {
      if (!(reference.nodeId in scope.outputs)) {
        return {
          ok: false,
          code: "template_unresolved",
          message: `The node "${reference.nodeId}" has not produced an output at this point of the run.`,
          reference: reference.raw,
        };
      }
      const value = readPath(scope.outputs[reference.nodeId], reference.path);
      if (value === undefined) {
        return {
          ok: false,
          code: "template_unresolved",
          message: `The node "${reference.nodeId}" has no output field "${reference.path.join(".")}".`,
          reference: reference.raw,
        };
      }
      return { ok: true, value };
    }
  }
}

export function resolveTemplateValue(
  template: string,
  scope: TemplateScope,
  mode: TemplateMode = "value",
): TemplateResult<unknown> {
  const matches = [...template.matchAll(TEMPLATE_PATTERN)];
  const only = matches[0];
  if (matches.length === 1 && only && only[0] === template.trim()) {
    return resolveReference(parseReference((only[1] ?? "").trim()), scope, mode);
  }
  return resolveTemplate(template, scope, mode);
}

export function resolveTemplate(
  template: string,
  scope: TemplateScope,
  mode: TemplateMode = "value",
): TemplateResult<string> {
  let output = "";
  let cursor = 0;
  for (const match of template.matchAll(TEMPLATE_PATTERN)) {
    const index = match.index ?? 0;
    output += template.slice(cursor, index);
    const resolved = resolveReference(parseReference((match[1] ?? "").trim()), scope, mode);
    if (!resolved.ok) {
      return resolved;
    }
    output += stringify(resolved.value);
    cursor = index + match[0].length;
  }
  return { ok: true, value: output + template.slice(cursor) };
}

export function resolveDeep(
  value: unknown,
  scope: TemplateScope,
  mode: TemplateMode = "value",
): TemplateResult<unknown> {
  if (typeof value === "string") {
    return resolveTemplateValue(value, scope, mode);
  }
  if (Array.isArray(value)) {
    const items: unknown[] = [];
    for (const item of value) {
      const resolved = resolveDeep(item, scope, mode);
      if (!resolved.ok) {
        return resolved;
      }
      items.push(resolved.value);
    }
    return { ok: true, value: items };
  }
  if (typeof value === "object" && value !== null) {
    const entries: [string, unknown][] = [];
    for (const [key, item] of Object.entries(value)) {
      const resolved = resolveDeep(item, scope, mode);
      if (!resolved.ok) {
        return resolved;
      }
      entries.push([key, resolved.value]);
    }
    return { ok: true, value: Object.fromEntries(entries) };
  }
  return { ok: true, value };
}

export function outputPaths(node: GraphNode): string[] {
  switch (node.type) {
    case "qie_wallet": {
      const parsed = parseNodeConfig("qie_wallet", node.config);
      const tokens = parsed.ok ? parsed.data.tokens : ["QIE", "QUSDC", "WQIE"];
      return [
        "address",
        ...tokens.flatMap((token) => [`balances.${token}.raw`, `balances.${token}.formatted`]),
      ];
    }
    case "api_request":
      return ["status", "body"];
    case "condition":
      return ["result"];
    case "x402_payment":
      return ["payer", "amountAtomic", "transaction", "network"];
    case "qie_id":
      return ["name", "address", "registered", "trustScore.available", "trustScore.reason"];
    case "qusdc_transfer":
      return ["status", "transaction", "amountAtomic", "recipient"];
    case "qiedex_quote":
      return [
        "amountOut.raw",
        "amountOut.formatted",
        "minOut.raw",
        "minOut.formatted",
        "feeBps",
        "priceImpactBps",
        "thinLiquidity",
      ];
    case "qiedex_swap":
      return ["status", "transaction", "amountInAtomic", "amountOut.raw", "amountOut.formatted"];
    case "x402_call":
      return ["status", "body", "paid.amountAtomic", "paid.transaction"];
    case "trigger":
    case "respond":
      return [];
  }
}

export type TemplateToken = {
  token: string;
  label: string;
  group: string;
};

export function triggerInputNames(graph: ActionGraph): string[] {
  const trigger = graph.nodes.find((node) => node.type === "trigger");
  if (!trigger) {
    return [];
  }
  const parsed = parseNodeConfig("trigger", trigger.config);
  const inputs = parsed.ok ? parsed.data.inputs : [];
  return inputs.map((input) => input.name);
}

export function listTemplateTokens(
  graph: ActionGraph,
  nodeId: string,
  secretNames: readonly string[] = [],
): TemplateToken[] {
  const tokens: TemplateToken[] = triggerInputNames(graph).map((name) => ({
    token: `{{trigger.${name}}}`,
    label: `trigger.${name}`,
    group: "Trigger input",
  }));
  const upstream = ancestorsOf(graph, nodeId);
  const order = topologicalOrder(graph) ?? graph.nodes.map((node) => node.id);
  for (const id of order) {
    const node = findNode(graph, id);
    if (!node || !upstream.has(id) || node.type === "trigger") {
      continue;
    }
    for (const path of outputPaths(node)) {
      tokens.push({
        token: `{{${node.id}.output.${path}}}`,
        label: `${node.id}.output.${path}`,
        group: nodeLabel(node),
      });
    }
  }
  for (const name of secretNames) {
    tokens.push({ token: `{{secret.${name}}}`, label: `secret.${name}`, group: "Secret" });
  }
  return tokens;
}
