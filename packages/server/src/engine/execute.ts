import {
  type ActionGraph,
  type Address,
  edgeHandle,
  type ErrorCode,
  type ExecutionResult,
  findNode,
  type GraphNode,
  type Hex,
  type IntegrationId,
  isAddress,
  isPortError,
  nodeLabel,
  type NodeRun,
  nodesOfType,
  parseNodeConfig,
  type PaymentPayload,
  type PaymentRequirements,
  RUN_BUDGET,
  type SettlementResponse,
  type TemplateResult,
  type TemplateScope,
  topologicalOrder,
  type TraceEvent,
  validateGraph,
  ZERO_ADDRESS,
  resolveDeep,
  resolveTemplate,
  resolveTemplateValue,
} from "@agei/shared";
import { OPERATIONS } from "../adapters";
import type { Ports } from "../ports/types";
import { evaluateCondition } from "./condition";
import { hashInput } from "./hash";
import type { AnyOperation, OpContext } from "./operation";
import { byteSize, redact } from "./sanitize";

export type ExecuteContext = {
  mode: "test" | "live";
  ownerAddress: Address;
  agentId?: string;
  actionVersionId: string;
  executionId: string;
  resourceId?: Hex;
  payment?: PaymentPayload;
};

export type RunBudget = {
  maxNodes: number;
  wallClockMs: number;
  perNodeTimeoutMs: number;
  maxPayloadBytes: number;
};

export type ExecuteOptions = {
  context?: ExecuteContext;
  observer?: (event: TraceEvent) => void;
  signal?: AbortSignal;
  connectedIntegrations?: readonly IntegrationId[];
  secretNames?: readonly string[];
  operations?: readonly AnyOperation[];
  budget?: Partial<RunBudget>;
};

export const DEFAULT_BUDGET: RunBudget = { ...RUN_BUDGET, maxPayloadBytes: 1_000_000 };

class NodeFailure extends Error {
  readonly code: ErrorCode;
  readonly payment?: SettlementResponse;

  constructor(code: ErrorCode, message: string, payment?: SettlementResponse) {
    super(message);
    this.name = "NodeFailure";
    this.code = code;
    this.payment = payment;
  }
}

type NodeStep =
  | {
      kind: "ok";
      output: unknown;
      inputSummary: unknown;
      outputSummary?: unknown;
      simulated?: boolean;
      selected?: "true" | "false";
      payment?: SettlementResponse;
    }
  | { kind: "pending"; approvalId: string }
  | { kind: "payment_required"; requirements: PaymentRequirements };

function unwrap<T>(result: TemplateResult<T>): T {
  if (!result.ok) {
    throw new NodeFailure(result.code, result.message);
  }
  return result.value;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : value === undefined || value === null ? "" : JSON.stringify(value);
}

function configIssue(node: GraphNode, path: string, message: string): NodeFailure {
  return new NodeFailure("validation_failed", `${nodeLabel(node)}: ${path === "" ? "settings" : path} ${message}.`);
}

function stripMeta(config: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(config).filter(([key]) => key !== "title" && key !== "note"));
}

function coerceInput(graph: ActionGraph, input: unknown): Record<string, unknown> {
  const trigger = nodesOfType(graph, "trigger")[0];
  const parsed = trigger ? parseNodeConfig("trigger", trigger.config) : null;
  const declared = parsed && parsed.ok ? parsed.data.inputs : [];
  const source: Record<string, unknown> =
    typeof input === "object" && input !== null && !Array.isArray(input)
      ? Object.fromEntries(Object.entries(input))
      : {};
  const result: Record<string, unknown> = {};
  for (const field of declared) {
    const raw = source[field.name];
    if (raw === undefined || raw === null || raw === "") {
      if (field.required) {
        throw new NodeFailure("validation_failed", `The input "${field.name}" is required.`);
      }
      continue;
    }
    switch (field.type) {
      case "address":
        if (typeof raw !== "string" || !isAddress(raw)) {
          throw new NodeFailure(
            "validation_failed",
            `The input "${field.name}" must be a 0x address with 40 hex digits.`,
          );
        }
        result[field.name] = raw.toLowerCase();
        break;
      case "number": {
        const numeric = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : Number.NaN;
        if (!Number.isFinite(numeric)) {
          throw new NodeFailure("validation_failed", `The input "${field.name}" must be a number.`);
        }
        result[field.name] = numeric;
        break;
      }
      case "boolean":
        if (raw !== true && raw !== false && raw !== "true" && raw !== "false") {
          throw new NodeFailure("validation_failed", `The input "${field.name}" must be true or false.`);
        }
        result[field.name] = raw === true || raw === "true";
        break;
      case "string":
        if (typeof raw !== "string" && typeof raw !== "number" && typeof raw !== "boolean") {
          throw new NodeFailure("validation_failed", `The input "${field.name}" must be text.`);
        }
        result[field.name] = String(raw);
        break;
    }
  }
  return result;
}

function withTimeout<T>(work: Promise<T>, ms: number, onTimeout: () => Error): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(onTimeout()), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function abortError(): Error {
  const error = new Error("The run was aborted.");
  error.name = "AbortError";
  return error;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export async function execute(
  graph: ActionGraph,
  input: unknown,
  ports: Ports,
  options: ExecuteOptions = {},
): Promise<ExecutionResult> {
  const context: ExecuteContext = options.context ?? {
    mode: "test",
    ownerAddress: ZERO_ADDRESS,
    actionVersionId: "draft",
    executionId: crypto.randomUUID(),
  };
  const budget: RunBudget = { ...DEFAULT_BUDGET, ...options.budget };
  const operations = new Map((options.operations ?? OPERATIONS).map((operation) => [operation.nodeType, operation]));
  const trace: NodeRun[] = [];
  const emit = (event: TraceEvent) => {
    try {
      options.observer?.(event);
    } catch {
      return;
    }
  };
  const finish = (result: ExecutionResult): ExecutionResult => {
    emit({ type: "done", result });
    return result;
  };
  const refuse = (code: ErrorCode, message: string, nodeId?: string): ExecutionResult =>
    finish({ status: "failed", error: { code, message, ...(nodeId ? { nodeId } : {}) }, trace });

  if (byteSize(input) > budget.maxPayloadBytes) {
    return refuse("payload_too_large", "The input is larger than the 1 MB limit.");
  }
  const validation = validateGraph(graph, {
    connectedIntegrations: options.connectedIntegrations,
    secretNames: options.secretNames,
  });
  if (!validation.ok) {
    const structural = validation.problems.filter((problem) => problem.code !== "integration_not_connected");
    const first = structural[0] ?? validation.problems[0];
    const code: ErrorCode = structural.length === 0 ? "integration_not_connected" : "graph_invalid";
    const count = code === "graph_invalid" ? structural.length : validation.problems.length;
    return refuse(
      code,
      `The graph has ${count} problem${count === 1 ? "" : "s"}. ${first?.message ?? ""}`.trim(),
      first?.nodeId,
    );
  }
  if (graph.nodes.length > budget.maxNodes) {
    return refuse(
      "run_budget_exceeded",
      `A run can use at most ${budget.maxNodes} nodes, and this graph has ${graph.nodes.length}.`,
    );
  }

  const order = topologicalOrder(graph) ?? [];
  const active = new Set<string>(nodesOfType(graph, "trigger").map((node) => node.id));
  const outputs: Record<string, unknown> = {};
  const triggerValues: Record<string, unknown> = {};
  const secretCache = new Map<string, string | undefined>();
  const secretNames = new Set<string>();
  for (const node of graph.nodes) {
    for (const value of JSON.stringify(node.config).matchAll(/\{\{\s*secret\.([A-Z0-9_]{1,40})\s*\}\}/g)) {
      const name = value[1];
      if (name !== undefined) {
        secretNames.add(name);
      }
    }
  }
  for (const name of secretNames) {
    secretCache.set(name, await ports.secrets.get(name));
  }
  const scope: TemplateScope = {
    trigger: triggerValues,
    outputs,
    getSecret: (name) => secretCache.get(name),
  };
  const inputHash = hashInput(input);
  const runStart = ports.clock.now();
  let output: unknown;
  let respondReached = false;
  let payment: SettlementResponse | undefined;

  const opContext = (node: GraphNode): OpContext => ({
    ownerAddress: context.ownerAddress,
    agentId: context.agentId ?? null,
    executionId: context.executionId,
    nodeId: node.id,
    mode: context.mode,
    ports,
    actionVersionId: context.actionVersionId,
    inputHash,
    resourceId: context.resourceId,
    payment: context.payment,
  });

  const runNode = async (node: GraphNode): Promise<NodeStep> => {
    switch (node.type) {
      case "trigger": {
        Object.assign(triggerValues, coerceInput(graph, input));
        return { kind: "ok", output: { ...triggerValues }, inputSummary: input ?? {} };
      }
      case "condition": {
        const parsed = parseNodeConfig("condition", node.config);
        if (!parsed.ok) {
          const issue = parsed.issues[0];
          throw configIssue(node, issue?.path ?? "", issue?.message ?? "is not valid");
        }
        const operator = parsed.data.operator;
        const leftResult = resolveTemplateValue(parsed.data.left, scope, "value");
        let left: string | undefined;
        if (leftResult.ok) {
          left = asString(leftResult.value);
        } else if (operator === "exists" && leftResult.code === "template_unresolved") {
          left = undefined;
        } else {
          throw new NodeFailure(leftResult.code, leftResult.message);
        }
        const right =
          parsed.data.right === undefined ? undefined : unwrap(resolveTemplate(parsed.data.right, scope, "value"));
        const result = evaluateCondition(operator, left, right);
        return {
          kind: "ok",
          output: { result },
          inputSummary: { left: left ?? null, operator, right: right ?? null },
          outputSummary: { result, branch: result ? "true" : "false" },
          selected: result ? "true" : "false",
        };
      }
      case "respond": {
        const parsed = parseNodeConfig("respond", node.config);
        if (!parsed.ok) {
          const issue = parsed.issues[0];
          throw configIssue(node, issue?.path ?? "", issue?.message ?? "is not valid");
        }
        const fields: Record<string, unknown> = {};
        for (const field of parsed.data.fields) {
          fields[field.name] = unwrap(resolveTemplateValue(field.value, scope, "summary"));
        }
        return { kind: "ok", output: fields, inputSummary: fields, outputSummary: fields };
      }
      default: {
        const operation = operations.get(node.type);
        if (operation === undefined) {
          throw new NodeFailure("internal_error", `${nodeLabel(node)} cannot run on this server.`);
        }
        const base = stripMeta(node.config);
        const resolved = unwrap(resolveDeep(base, scope, "value"));
        const summary = unwrap(resolveDeep(base, scope, "summary"));
        const issues = operation.validate(resolved);
        const first = issues[0];
        if (first !== undefined) {
          throw configIssue(node, first.path, first.message);
        }
        const outcome = await operation.run(opContext(node), resolved);
        if (outcome.ok === true) {
          return {
            kind: "ok",
            output: outcome.output,
            inputSummary: summary,
            outputSummary: outcome.outputSummary,
            simulated: outcome.simulated,
            payment: outcome.payment,
          };
        }
        if (outcome.ok === "pending_approval") {
          return { kind: "pending", approvalId: outcome.approvalId };
        }
        if (outcome.ok === "payment_required") {
          return { kind: "payment_required", requirements: outcome.requirements };
        }
        throw new NodeFailure(outcome.error.code, outcome.error.message, outcome.payment);
      }
    }
  };

  const record = (run: NodeRun): void => {
    trace.push(run);
    emit({ type: "node_finished", run });
  };

  for (const id of order) {
    const node = findNode(graph, id);
    if (node === undefined) {
      continue;
    }
    if (options.signal?.aborted) {
      throw abortError();
    }
    if (!active.has(id)) {
      record({
        nodeId: node.id,
        type: node.type,
        status: "skipped",
        startedAt: ports.clock.now(),
        durationMs: 0,
        inputSummary: null,
        outputSummary: null,
      });
      continue;
    }
    const startedAt = ports.clock.now();
    emit({ type: "node_started", nodeId: node.id, at: startedAt });
    const remaining = budget.wallClockMs - (startedAt - runStart);
    const elapsed = () => Math.max(0, ports.clock.now() - startedAt);
    try {
      if (remaining <= 0) {
        throw new NodeFailure(
          "run_budget_exceeded",
          `The run used its ${Math.round(budget.wallClockMs / 1000)} second budget before ${nodeLabel(node)} could start.`,
        );
      }
      const wallBound = remaining < budget.perNodeTimeoutMs;
      const step = await withTimeout(runNode(node), Math.min(budget.perNodeTimeoutMs, remaining), () =>
        wallBound
          ? new NodeFailure(
              "run_budget_exceeded",
              `The run used its ${Math.round(budget.wallClockMs / 1000)} second budget during ${nodeLabel(node)}.`,
            )
          : new NodeFailure(
              "node_timeout",
              `${nodeLabel(node)} did not finish within ${Math.round(budget.perNodeTimeoutMs / 1000)} seconds.`,
            ),
      );
      if (step.kind === "pending") {
        record({
          nodeId: node.id,
          type: node.type,
          status: "pending",
          startedAt,
          durationMs: elapsed(),
          inputSummary: null,
          outputSummary: { message: "Waiting for the owner to approve" },
        });
        return finish({ status: "pending_approval", approvalId: step.approvalId, trace });
      }
      if (step.kind === "payment_required") {
        record({
          nodeId: node.id,
          type: node.type,
          status: "failed",
          startedAt,
          durationMs: elapsed(),
          inputSummary: null,
          outputSummary: { message: "Waiting for the caller to pay" },
          error: { code: "payment_required", message: "This action is paid. A signed payment is required." },
        });
        return finish({ status: "payment_required", requirements: step.requirements, trace });
      }
      if (byteSize(step.output) > budget.maxPayloadBytes) {
        throw new NodeFailure("run_budget_exceeded", `${nodeLabel(node)} produced more than 1 MB of data.`);
      }
      outputs[node.id] = step.output;
      if (step.payment !== undefined) {
        payment = step.payment;
      }
      record({
        nodeId: node.id,
        type: node.type,
        status: "succeeded",
        startedAt,
        durationMs: elapsed(),
        inputSummary: redact(step.inputSummary),
        outputSummary: redact(step.outputSummary ?? step.output),
        ...(step.simulated ? { simulated: true } : {}),
      });
      if (node.type === "respond" && !respondReached) {
        respondReached = true;
        output = step.output;
      }
      for (const edge of graph.edges) {
        if (edge.source !== node.id) {
          continue;
        }
        if (node.type === "condition" && edgeHandle(graph, edge) !== step.selected) {
          continue;
        }
        active.add(edge.target);
      }
    } catch (error) {
      if (isAbortError(error)) {
        throw error;
      }
      let code: ErrorCode = "internal_error";
      let message = "The step failed unexpectedly.";
      let failedPayment: SettlementResponse | undefined;
      if (error instanceof NodeFailure) {
        code = error.code;
        message = error.message;
        failedPayment = error.payment;
      } else if (isPortError(error) && error.code !== "not_wired" && error.code !== "network_error") {
        const portCode = error.code;
        if (portCode !== "wallet_rejected" && portCode !== "wallet_missing" && portCode !== "tx_reverted") {
          code = portCode;
          message = error.message;
        }
      } else if (error instanceof Error) {
        console.error(`[agei] node ${node.id} (${node.type}) failed: ${error.message}`);
      }
      record({
        nodeId: node.id,
        type: node.type,
        status: "failed",
        startedAt,
        durationMs: elapsed(),
        inputSummary: null,
        outputSummary: null,
        error: { code, message },
      });
      return finish({
        status: "failed",
        error: { code, message, nodeId: node.id },
        ...(failedPayment ? { payment: failedPayment } : {}),
        trace,
      });
    }
  }
  if (!respondReached) {
    return refuse("internal_error", "The run ended without reaching a Respond node.");
  }
  return finish({ status: "succeeded", output, ...(payment ? { payment } : {}), trace });
}
