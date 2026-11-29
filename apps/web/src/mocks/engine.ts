import {
  type ActionGraph,
  type Address,
  type ConditionOperator,
  type ErrorCode,
  type ExecutionResult,
  type ExecutionSpec,
  type ExecutorDecision,
  type ExecutorResult,
  formatQie,
  formatQusdc,
  formatWqie,
  type GraphNode,
  type Hex,
  type IntegrationId,
  isAddress,
  isPortError,
  nodeLabel,
  type NodeConfig,
  type NodeRun,
  type NodeType,
  nodesOfType,
  parseNodeConfig,
  PortError,
  quoteQusdcToWqie,
  resolveDeep,
  resolveTemplate,
  resolveTemplateValue,
  RUN_BUDGET,
  type PaymentRequirements,
  type SettlementResponse,
  specWould,
  type TemplateResult,
  type TemplateScope,
  TOKENS,
  topologicalOrder,
  tryParseQusdc,
  tryParseUnits,
  type TraceEvent,
  validateGraph,
  type WouldExecute,
  CHAIN,
} from "@/lib/contracts";
import { apiFixture, balancesFor, resolveQieName } from "./fixtures";
import type { SwapFault } from "./scenario";
import type { MockWorld } from "./state";

export type EngineMode = "dry_run" | "paid" | "agent";

export type PaymentOutcome =
  | { kind: "needs_payment"; requirements: PaymentRequirements }
  | { kind: "settled"; response: SettlementResponse; payer: Address }
  | { kind: "pending"; transaction: Hex }
  | { kind: "failed"; code: ErrorCode; message: string };

export type ChargeRequest = { nodeId: string; amountAtomic: string; payTo: Address };

export type EngineFault = { code: ErrorCode | "none"; nodeType: NodeType | "any" };

export type SubmitOptions = { allowApproval: boolean };

export type EngineDeps = {
  world: () => MockWorld;
  now: () => number;
  pause: (signal?: AbortSignal) => Promise<void>;
  fault: () => EngineFault;
  rpcUp: () => boolean;
  swapFault: () => SwapFault;
  connected: () => IntegrationId[];
  charge: (request: ChargeRequest) => Promise<PaymentOutcome>;
  submit: (spec: ExecutionSpec, nodeId: string, options: SubmitOptions) => ExecutorResult;
  simulate: (spec: ExecutionSpec, nodeId: string) => ExecutorDecision | null;
  slippageCapBps: () => number | null;
};

export type ExecuteContext = {
  mode: EngineMode;
  ownerAddress: Address;
  signal?: AbortSignal;
  deps: EngineDeps;
};

export class NodeError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "NodeError";
    this.code = code;
  }
}

type NodeResult = {
  output: unknown;
  outputSummary?: unknown;
  simulated?: boolean;
  selected?: "true" | "false";
};

const PRIVATE_HOST = /^(localhost|.*\.localhost|.*\.internal|.*\.local)$/i;

export function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (PRIVATE_HOST.test(host) || host.startsWith("[")) {
    return true;
  }
  const octets = host.split(".").map(Number);
  if (octets.length === 4 && octets.every((octet) => Number.isInteger(octet) && octet >= 0 && octet <= 255)) {
    const [first = 0, second = 0] = octets;
    return (
      first === 0 ||
      first === 10 ||
      first === 127 ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168)
    );
  }
  return false;
}

function compare(left: string, right: string): number {
  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (left.trim() !== "" && right.trim() !== "" && Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
    if (/^\d+$/.test(left.trim()) && /^\d+$/.test(right.trim())) {
      const a = BigInt(left.trim());
      const b = BigInt(right.trim());
      return a === b ? 0 : a > b ? 1 : -1;
    }
    return leftNumber === rightNumber ? 0 : leftNumber > rightNumber ? 1 : -1;
  }
  return left === right ? 0 : left > right ? 1 : -1;
}

export function evaluateCondition(operator: ConditionOperator, left: string | undefined, right: string | undefined): boolean {
  if (operator === "exists") {
    return left !== undefined && left.trim() !== "" && left !== "null" && left !== "undefined";
  }
  const a = left ?? "";
  const b = right ?? "";
  switch (operator) {
    case "eq":
      return compare(a, b) === 0;
    case "neq":
      return compare(a, b) !== 0;
    case "gt":
      return compare(a, b) > 0;
    case "gte":
      return compare(a, b) >= 0;
    case "lt":
      return compare(a, b) < 0;
    case "lte":
      return compare(a, b) <= 0;
    case "contains":
      return a.includes(b);
  }
}

function unwrap<T>(result: TemplateResult<T>): T {
  if (!result.ok) {
    throw new NodeError(result.code, result.message);
  }
  return result.value;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : value === undefined || value === null ? "" : JSON.stringify(value);
}

function resolvedConfig<T extends NodeType>(
  node: GraphNode,
  type: T,
  scope: TemplateScope,
): { config: NodeConfig<T>; summary: unknown } {
  const parsed = parseNodeConfig(type, node.config);
  if (!parsed.ok) {
    throw new NodeError("validation_failed", `${nodeLabel(node)}: ${parsed.issues[0]?.path ?? "settings"} ${parsed.issues[0]?.message ?? "is not valid"}.`);
  }
  const value = unwrap(resolveDeep(parsed.data, scope, "value"));
  const summary = unwrap(resolveDeep(parsed.data, scope, "summary"));
  return { config: value as NodeConfig<T>, summary };
}

function coerceInput(graph: ActionGraph, input: unknown): Record<string, unknown> {
  const trigger = nodesOfType(graph, "trigger")[0];
  const parsed = trigger ? parseNodeConfig("trigger", trigger.config) : null;
  const declared = parsed && parsed.ok ? parsed.data.inputs : [];
  const source: Record<string, unknown> =
    typeof input === "object" && input !== null && !Array.isArray(input) ? Object.fromEntries(Object.entries(input)) : {};
  const result: Record<string, unknown> = {};
  for (const field of declared) {
    const raw = source[field.name];
    const missing = raw === undefined || raw === null || raw === "";
    if (missing) {
      if (field.required) {
        throw new NodeError("validation_failed", `The input "${field.name}" is required.`);
      }
      continue;
    }
    switch (field.type) {
      case "address":
        if (typeof raw !== "string" || !isAddress(raw)) {
          throw new NodeError("validation_failed", `The input "${field.name}" must be a 0x address with 40 hex digits.`);
        }
        result[field.name] = raw.toLowerCase();
        break;
      case "number": {
        const numeric = Number(raw);
        if (!Number.isFinite(numeric)) {
          throw new NodeError("validation_failed", `The input "${field.name}" must be a number.`);
        }
        result[field.name] = numeric;
        break;
      }
      case "boolean":
        result[field.name] = raw === true || raw === "true";
        break;
      case "string":
        result[field.name] = String(raw);
        break;
    }
  }
  return result;
}

function walletOutput(world: MockWorld, address: string, tokens: readonly ("QIE" | "QUSDC" | "WQIE")[]) {
  const balances = balancesFor(world, address);
  const entries = tokens.map((token) => {
    switch (token) {
      case "QIE":
        return [token, { raw: balances.QIE.toString(), formatted: formatQie(balances.QIE) }] as const;
      case "QUSDC":
        return [token, { raw: balances.QUSDC.toString(), formatted: formatQusdc(balances.QUSDC) }] as const;
      case "WQIE":
        return [token, { raw: balances.WQIE.toString(), formatted: formatWqie(balances.WQIE) }] as const;
    }
  });
  return { address, balances: Object.fromEntries(entries) };
}

const PAID_API_HOST = "paid.example.com";
const STOCK_X402_HOST = "stock-x402.example.com";
const PAID_API_PRICE_ATOMIC = 10_000n;
const PAID_API_PAY_TO: Address = "0x4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f71";

function parseAmount(label: string, value: string): bigint {
  const parsed = tryParseQusdc(value);
  if (parsed === null || parsed <= 0n) {
    throw new NodeError("validation_failed", `"${value}" is not a valid ${label} amount of QUSDC.`);
  }
  return parsed;
}

function amountEntry(raw: bigint, formatted: string) {
  return { raw: raw.toString(), formatted };
}

function wouldExecute(spec: ExecutionSpec, decision: ExecutorDecision | null): WouldExecute {
  return { template: spec.template, summary: specWould(spec), ...(decision ? { decision } : {}) };
}

function faultDecision(fault: SwapFault): ExecutorDecision | null {
  if (fault === "no_liquidity") {
    return { decision: "would_reject", code: "no_liquidity", message: "The QIEDEX pool cannot fill a swap of this size right now." };
  }
  if (fault === "slippage_too_high") {
    return { decision: "would_reject", code: "slippage_too_high", message: "The minimum output is below what the agent's slippage limit allows." };
  }
  return null;
}

async function executeNode(
  node: GraphNode,
  scope: TemplateScope,
  graphInput: Record<string, unknown>,
  ctx: ExecuteContext,
): Promise<NodeResult & { inputSummary: unknown }> {
  const { deps } = ctx;
  switch (node.type) {
    case "trigger":
      return { inputSummary: graphInput, output: graphInput };
    case "x402_payment": {
      const { config, summary } = resolvedConfig(node, "x402_payment", scope);
      const payTo = (config.payTo === "owner" ? ctx.ownerAddress : config.payTo.toLowerCase()) as Address;
      const amountAtomic = tryParseUnits(config.amount, TOKENS.QUSDC.decimals)?.toString() ?? "0";
      if (ctx.mode === "dry_run") {
        return {
          inputSummary: summary,
          output: { payer: null, amountAtomic, transaction: null, network: CHAIN.caip2 },
          outputSummary: { message: `Would charge ${formatQusdc(amountAtomic)} QUSDC`, payTo, amountAtomic },
          simulated: true,
        };
      }
      const outcome = await deps.charge({ nodeId: node.id, amountAtomic, payTo });
      switch (outcome.kind) {
        case "needs_payment":
          throw new PaymentRequiredSignal(outcome.requirements);
        case "pending":
          throw new PaymentPendingSignal(outcome.transaction);
        case "failed":
          throw new NodeError(outcome.code, outcome.message);
        case "settled":
          return {
            inputSummary: summary,
            output: {
              payer: outcome.payer,
              amountAtomic,
              transaction: outcome.response.transaction,
              network: outcome.response.network,
            },
          };
      }
      break;
    }
    case "qie_wallet": {
      const { config, summary } = resolvedConfig(node, "qie_wallet", scope);
      if (!deps.rpcUp()) {
        throw new NodeError("rpc_unavailable", "The QIE RPC did not answer, so balances could not be read.");
      }
      if (!isAddress(config.address)) {
        throw new NodeError("validation_failed", `"${config.address}" is not a valid wallet address.`);
      }
      const output = walletOutput(deps.world(), config.address.toLowerCase(), config.tokens);
      return { inputSummary: summary, output };
    }
    case "qie_id": {
      const { config, summary } = resolvedConfig(node, "qie_id", scope);
      if (!deps.rpcUp()) {
        throw new NodeError("rpc_unavailable", "The QIE RPC did not answer, so the name could not be looked up.");
      }
      const address = resolveQieName(config.name);
      return {
        inputSummary: summary,
        output: {
          name: config.name,
          address,
          registered: address !== null,
          trustScore: { available: false, reason: "not available on QIE yet" },
        },
      };
    }
    case "api_request": {
      const { config, summary } = resolvedConfig(node, "api_request", scope);
      let url: URL;
      try {
        url = new URL(config.url);
      } catch {
        throw new NodeError("validation_failed", `"${config.url}" is not a valid URL.`);
      }
      if (url.protocol !== "https:") {
        throw new NodeError("ssrf_blocked", "Only HTTPS addresses are allowed.");
      }
      if (isBlockedHost(url.hostname)) {
        throw new NodeError("ssrf_blocked", `${url.hostname} points to a private or local network.`);
      }
      if (url.hostname.endsWith(".fail")) {
        throw new NodeError("upstream_http_error", `${url.hostname} answered with HTTP 502.`);
      }
      if (url.hostname.endsWith(".slow")) {
        throw new NodeError("node_timeout", `${url.hostname} did not answer within ${RUN_BUDGET.perNodeTimeoutMs / 1000} seconds.`);
      }
      if (url.hostname !== "api.example.com" && url.hostname !== "mcp.qie.digital") {
        throw new NodeError("upstream_http_error", `The mock server only knows api.example.com and mcp.qie.digital, not ${url.hostname}.`);
      }
      const body = apiFixture(url);
      return {
        inputSummary: summary,
        output: { status: 200, body: config.responseType === "text" ? JSON.stringify(body) : body },
      };
    }
    case "condition": {
      const parsed = parseNodeConfig("condition", node.config);
      if (!parsed.ok) {
        throw new NodeError("validation_failed", `${nodeLabel(node)}: ${parsed.issues[0]?.path ?? "settings"} ${parsed.issues[0]?.message ?? "is not valid"}.`);
      }
      const operator = parsed.data.operator;
      const leftResult = resolveTemplateValue(parsed.data.left, scope, "value");
      let left: string | undefined;
      if (leftResult.ok) {
        left = asString(leftResult.value);
      } else if (operator === "exists" && leftResult.code === "template_unresolved") {
        left = undefined;
      } else {
        throw new NodeError(leftResult.code, leftResult.message);
      }
      const right = parsed.data.right === undefined ? undefined : unwrap(resolveTemplate(parsed.data.right, scope, "value"));
      const result = evaluateCondition(operator, left, right);
      return {
        inputSummary: { left: left ?? null, operator, right: right ?? null },
        output: { result },
        outputSummary: { result, branch: result ? "true" : "false" },
        selected: result ? "true" : "false",
      };
    }
    case "respond": {
      const parsed = parseNodeConfig("respond", node.config);
      if (!parsed.ok) {
        throw new NodeError("validation_failed", `${nodeLabel(node)}: ${parsed.issues[0]?.path ?? "settings"} ${parsed.issues[0]?.message ?? "is not valid"}.`);
      }
      const output: Record<string, unknown> = {};
      const summary: Record<string, unknown> = {};
      for (const field of parsed.data.fields) {
        output[field.name] = unwrap(resolveTemplateValue(field.value, scope, "value"));
        summary[field.name] = unwrap(resolveTemplateValue(field.value, scope, "summary"));
      }
      return { inputSummary: summary, output, outputSummary: summary };
    }
    case "qusdc_transfer": {
      const { config, summary } = resolvedConfig(node, "qusdc_transfer", scope);
      if (!isAddress(config.to)) {
        throw new NodeError("validation_failed", `"${config.to}" is not a valid recipient address.`);
      }
      const spec: ExecutionSpec = {
        template: "transfer",
        token: TOKENS.QUSDC.address,
        recipient: config.to,
        amountAtomic: parseAmount("QUSDC transfer", config.amount),
      };
      if (ctx.mode === "dry_run") {
        const decision = deps.simulate(spec, node.id);
        return {
          inputSummary: summary,
          output: {
            simulated: true,
            wouldExecute: wouldExecute(spec, decision),
            status: "simulated",
            transaction: null,
            amountAtomic: spec.amountAtomic.toString(),
            recipient: spec.recipient,
          },
          outputSummary: { simulated: true, message: `${specWould(spec)}. Nothing was moved.`, ...(decision ? { decision } : {}) },
          simulated: true,
        };
      }
      const outcome = deps.submit(spec, node.id, { allowApproval: true });
      const settled = settleOutcome(outcome);
      return {
        inputSummary: summary,
        output: {
          status: "executed",
          transaction: settled.transaction,
          amountAtomic: spec.amountAtomic.toString(),
          recipient: spec.recipient,
        },
      };
    }
    case "qiedex_quote": {
      const { config, summary } = resolvedConfig(node, "qiedex_quote", scope);
      if (!deps.rpcUp()) {
        throw new NodeError("rpc_unavailable", "The QIE RPC did not answer, so the quote could not be read.");
      }
      if (deps.swapFault() === "no_liquidity") {
        throw new NodeError("no_liquidity", "The QIEDEX pool cannot fill a swap of this size right now.");
      }
      const quote = quoteQusdcToWqie(parseAmount("quote", config.amountIn));
      const output = {
        amountOut: amountEntry(BigInt(quote.amountOutAtomic), formatWqie(BigInt(quote.amountOutAtomic))),
        minOut: amountEntry(BigInt(quote.minOutAtomic), formatWqie(BigInt(quote.minOutAtomic))),
        feeBps: quote.feeBps,
        priceImpactBps: quote.priceImpactBps,
        thinLiquidity: quote.thinLiquidity,
      };
      return { inputSummary: summary, output, outputSummary: { ...output, note: "Quote only, nothing is swapped" } };
    }
    case "qiedex_swap": {
      const { config, summary } = resolvedConfig(node, "qiedex_swap", scope);
      const cap = deps.slippageCapBps();
      const slippage = cap === null ? config.slippageBps : Math.min(config.slippageBps, cap);
      const amountIn = parseAmount("swap", config.amountIn);
      const quote = quoteQusdcToWqie(amountIn, slippage);
      const spec: ExecutionSpec = {
        template: "swap",
        token: TOKENS.QUSDC.address,
        assetOut: TOKENS.WQIE.address,
        amountInAtomic: amountIn,
        minOutAtomic: BigInt(quote.minOutAtomic),
      };
      if (ctx.mode === "dry_run") {
        const decision = deps.simulate(spec, node.id) ?? faultDecision(deps.swapFault());
        const quotedOut = BigInt(quote.amountOutAtomic);
        return {
          inputSummary: summary,
          output: {
            simulated: true,
            wouldExecute: wouldExecute(spec, decision),
            status: "simulated",
            transaction: null,
            amountInAtomic: amountIn.toString(),
            amountOut: amountEntry(quotedOut, formatWqie(quotedOut)),
          },
          outputSummary: {
            simulated: true,
            message: `${specWould(spec)}. Nothing was moved.`,
            priceImpactBps: quote.priceImpactBps,
            ...(decision ? { decision } : {}),
          },
          simulated: true,
        };
      }
      const outcome = deps.submit(spec, node.id, { allowApproval: true });
      const settled = settleOutcome(outcome);
      const received = settled.amountOutAtomic ?? 0n;
      return {
        inputSummary: summary,
        output: {
          status: "executed",
          transaction: settled.transaction,
          amountInAtomic: amountIn.toString(),
          amountOut: amountEntry(received, formatWqie(received)),
        },
      };
    }
    case "x402_call": {
      const { config, summary } = resolvedConfig(node, "x402_call", scope);
      let url: URL;
      try {
        url = new URL(config.url);
      } catch {
        throw new NodeError("validation_failed", `"${config.url}" is not a valid URL.`);
      }
      if (url.protocol !== "https:") {
        throw new NodeError("ssrf_blocked", "Only HTTPS addresses are allowed.");
      }
      if (isBlockedHost(url.hostname)) {
        throw new NodeError("ssrf_blocked", `${url.hostname} points to a private or local network.`);
      }
      const maxAmount = parseAmount("maximum", config.maxAmount);
      if (ctx.mode === "dry_run") {
        const spec: ExecutionSpec = {
          template: "transfer",
          token: TOKENS.QUSDC.address,
          recipient: PAID_API_PAY_TO,
          amountAtomic: PAID_API_PRICE_ATOMIC,
        };
        const decision = deps.simulate(spec, node.id);
        const summaryText = `Would pay up to ${formatQusdc(maxAmount)} QUSDC to the API at ${url.hostname}`;
        const would: WouldExecute = { template: "transfer", summary: summaryText, ...(decision ? { decision } : {}) };
        return {
          inputSummary: summary,
          output: {
            simulated: true,
            wouldExecute: would,
            status: "simulated",
            body: null,
            paid: { amountAtomic: PAID_API_PRICE_ATOMIC.toString(), transaction: null },
          },
          outputSummary: { simulated: true, message: `${summaryText}. Nothing was moved.`, ...(decision ? { decision } : {}) },
          simulated: true,
        };
      }
      if (url.hostname === STOCK_X402_HOST) {
        throw new NodeError("unsupported_token", "This API uses a stock x402 scheme. Only APIs that speak the qie-gate scheme can be paid.");
      }
      if (url.hostname !== PAID_API_HOST) {
        throw new NodeError("upstream_http_error", `The mock server only knows ${PAID_API_HOST}, not ${url.hostname}.`);
      }
      if (PAID_API_PRICE_ATOMIC > maxAmount) {
        throw new NodeError("over_limit_per_tx", `The API asks ${formatQusdc(PAID_API_PRICE_ATOMIC)} QUSDC, which is above the ${formatQusdc(maxAmount)} QUSDC maximum on this node.`);
      }
      const spec: ExecutionSpec = {
        template: "transfer",
        token: TOKENS.QUSDC.address,
        recipient: PAID_API_PAY_TO,
        amountAtomic: PAID_API_PRICE_ATOMIC,
      };
      const settled = settleOutcome(deps.submit(spec, node.id, { allowApproval: false }));
      return {
        inputSummary: summary,
        output: {
          status: 200,
          body: { ok: true, source: "mock", path: url.pathname, data: { quote: "42" } },
          paid: { amountAtomic: PAID_API_PRICE_ATOMIC.toString(), transaction: settled.transaction },
        },
      };
    }
  }
  throw new NodeError("internal_error", "Unknown node type.");
}

export class PendingApprovalSignal extends Error {
  readonly approvalId: string;

  constructor(approvalId: string) {
    super("Waiting for the owner to approve");
    this.approvalId = approvalId;
  }
}

function settleOutcome(outcome: ExecutorResult): { transaction: Hex; amountOutAtomic?: bigint } {
  switch (outcome.status) {
    case "executed":
      return { transaction: outcome.transaction, amountOutAtomic: outcome.amountOutAtomic };
    case "pending_approval":
      throw new PendingApprovalSignal(outcome.approvalId);
    case "rejected":
      throw new NodeError(outcome.code, outcome.message);
  }
}

export class PaymentRequiredSignal extends Error {
  readonly requirements: PaymentRequirements;

  constructor(requirements: PaymentRequirements) {
    super("Payment required");
    this.requirements = requirements;
  }
}

export class PaymentPendingSignal extends Error {
  readonly transaction: Hex;

  constructor(transaction: Hex) {
    super("Settlement pending");
    this.transaction = transaction;
  }
}

function faultMatches(fault: EngineFault, node: GraphNode, seenWork: boolean): boolean {
  if (fault.code === "none") {
    return false;
  }
  if (fault.nodeType === "any") {
    return !seenWork && node.type !== "trigger" && node.type !== "respond";
  }
  return fault.nodeType === node.type;
}

export async function mockExecute(
  graph: ActionGraph,
  input: unknown,
  ctx: ExecuteContext,
  observer?: (event: TraceEvent) => void,
): Promise<ExecutionResult> {
  const { deps } = ctx;
  const trace: NodeRun[] = [];
  const emit = (event: TraceEvent) => observer?.(event);
  const finish = (result: ExecutionResult): ExecutionResult => {
    emit({ type: "done", result });
    return result;
  };

  const secretValues = deps.world().secrets[ctx.ownerAddress.toLowerCase()] ?? {};
  const validation = validateGraph(graph, {
    secretNames: Object.keys(secretValues),
    connectedIntegrations: deps.connected(),
  });
  if (!validation.ok) {
    const first = validation.problems[0];
    return finish({
      status: "failed",
      error: {
        code: first?.code === "integration_not_connected" ? "integration_not_connected" : "graph_invalid",
        message: `The graph has ${validation.problems.length} problem${validation.problems.length === 1 ? "" : "s"}. ${first?.message ?? ""}`.trim(),
        nodeId: first?.nodeId,
      },
      trace,
    });
  }
  if (graph.nodes.length > RUN_BUDGET.maxNodes) {
    return finish({
      status: "failed",
      error: {
        code: "run_budget_exceeded",
        message: `A run can use at most ${RUN_BUDGET.maxNodes} nodes, and this graph has ${graph.nodes.length}.`,
      },
      trace,
    });
  }

  const order = topologicalOrder(graph) ?? [];
  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));
  const active = new Set<string>(nodesOfType(graph, "trigger").map((node) => node.id));
  const outputs: Record<string, unknown> = {};
  const triggerValues: Record<string, unknown> = {};
  const scope: TemplateScope = {
    trigger: triggerValues,
    outputs,
    getSecret: (name) => secretValues[name]?.value,
  };
  let seenWork = false;
  let faultSpent = false;
  let output: unknown;
  let payment: SettlementResponse | undefined;
  let respondReached = false;

  for (const id of order) {
    const node = nodesById.get(id);
    if (!node) {
      continue;
    }
    if (ctx.signal?.aborted) {
      throw new DOMException("The operation was aborted.", "AbortError");
    }
    if (!active.has(id)) {
      const skipped: NodeRun = {
        nodeId: node.id,
        type: node.type,
        status: "skipped",
        startedAt: deps.now(),
        durationMs: 0,
        inputSummary: null,
        outputSummary: null,
      };
      trace.push(skipped);
      emit({ type: "node_finished", run: skipped });
      continue;
    }
    const startedAt = deps.now();
    emit({ type: "node_started", nodeId: node.id, at: startedAt });
    await deps.pause(ctx.signal);
    const fault = deps.fault();
    const forced = !faultSpent && faultMatches(fault, node, seenWork);
    try {
      if (forced && fault.code !== "none") {
        faultSpent = true;
        throw new NodeError(fault.code, `Forced by the MOCK panel on ${nodeLabel(node)}.`);
      }
      if (node.type === "trigger") {
        Object.assign(triggerValues, coerceInput(graph, input));
      }
      const result = await executeNode(node, scope, triggerValues, ctx);
      if (node.type !== "trigger" && node.type !== "respond" && node.type !== "condition" && node.type !== "x402_payment") {
        seenWork = true;
      }
      outputs[node.id] = result.output;
      const run: NodeRun = {
        nodeId: node.id,
        type: node.type,
        status: "succeeded",
        startedAt,
        durationMs: Math.max(1, deps.now() - startedAt),
        inputSummary: result.inputSummary,
        outputSummary: result.outputSummary ?? result.output,
        simulated: result.simulated,
      };
      trace.push(run);
      emit({ type: "node_finished", run });
      if (node.type === "x402_payment" && ctx.mode !== "dry_run") {
        const transaction = (result.output as { transaction?: Hex }).transaction;
        payment = {
          success: true,
          payer: (result.output as { payer?: Address }).payer,
          transaction: transaction ?? "",
          network: CHAIN.caip2,
          amount: (result.output as { amountAtomic?: string }).amountAtomic,
        };
      }
      if (node.type === "respond" && !respondReached) {
        respondReached = true;
        output = result.output;
      }
      for (const edge of graph.edges) {
        if (edge.source !== node.id) {
          continue;
        }
        if (node.type === "condition" && (edge.sourceHandle ?? "true") !== result.selected) {
          continue;
        }
        active.add(edge.target);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        throw error;
      }
      if (error instanceof PendingApprovalSignal) {
        const run: NodeRun = {
          nodeId: node.id,
          type: node.type,
          status: "pending",
          startedAt,
          durationMs: Math.max(1, deps.now() - startedAt),
          inputSummary: null,
          outputSummary: { message: "Waiting for the owner to approve" },
        };
        trace.push(run);
        emit({ type: "node_finished", run });
        return finish({ status: "pending_approval", approvalId: error.approvalId, trace });
      }
      if (error instanceof PaymentRequiredSignal) {
        const run: NodeRun = {
          nodeId: node.id,
          type: node.type,
          status: "failed",
          startedAt,
          durationMs: Math.max(1, deps.now() - startedAt),
          inputSummary: null,
          outputSummary: { message: "Waiting for the caller to pay" },
          error: { code: "payment_required", message: "This action is paid. A signed payment is required." },
        };
        trace.push(run);
        emit({ type: "node_finished", run });
        return finish({ status: "payment_required", requirements: error.requirements, trace });
      }
      let code: ErrorCode = "internal_error";
      let message = "The step failed unexpectedly.";
      let paymentResponse: SettlementResponse | undefined;
      if (error instanceof PaymentPendingSignal) {
        code = "settlement_pending";
        message = "The payment was sent and is waiting for confirmation. Retry with the same request.";
        paymentResponse = { success: false, transaction: error.transaction, network: CHAIN.caip2 };
      } else if (error instanceof NodeError) {
        code = error.code;
        message = error.message;
      } else if (isPortError(error) && error.code !== "not_wired" && error.code !== "network_error") {
        code = error.code as ErrorCode;
        message = error.message;
      }
      const run: NodeRun = {
        nodeId: node.id,
        type: node.type,
        status: "failed",
        startedAt,
        durationMs: Math.max(1, deps.now() - startedAt),
        inputSummary: null,
        outputSummary: null,
        error: { code, message },
      };
      trace.push(run);
      emit({ type: "node_finished", run });
      return finish({ status: "failed", error: { code, message, nodeId: node.id }, payment: paymentResponse, trace });
    }
  }
  if (!respondReached) {
    return finish({
      status: "failed",
      error: { code: "internal_error", message: "The run ended without reaching a Respond node." },
      trace,
    });
  }
  return finish({ status: "succeeded", output, payment, trace });
}

export function assertPortError(error: unknown): PortError {
  return error instanceof PortError ? error : new PortError("internal_error", "Unexpected error.");
}
