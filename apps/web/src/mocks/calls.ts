import {
  type Action,
  type ActionVersion,
  type ErrorCode,
  type ExecutionCaller,
  type ExecutionResult,
  type ExecutionSpec,
  type ExecutionStatus,
  type ExecutionVia,
  type Hex,
  nodesOfType,
  type NodeType,
  type PaymentPayload,
  type PaymentRecord,
  type PaymentRequired,
  specAmountAtomic,
  specTitle,
  TOKENS,
  type TraceEvent,
  CHAIN,
} from "@/lib/contracts";
import { clock, isoAt } from "./clock";
import { delayRange } from "./delay";
import { type EngineDeps, type EngineMode, mockExecute, type PaymentOutcome } from "./engine";
import { executorSimulate, executorSubmit } from "./executor";
import { connectedIntegrations } from "./integrations";
import { attachExecution, findChallenge, issueChallenge, type PaymentAttempt, processPayment } from "./facilitator";
import { fakeHex, inputHash, newId } from "./ids";
import { pricingFromGraph } from "./records";
import type { ExecutionRecord } from "./state";
import { getScenario, getWorld, transact } from "./store";

export type RunActionArgs = {
  action: Action;
  version: ActionVersion | null;
  caller: ExecutionCaller;
  mode: EngineMode;
  input: unknown;
  resourceUrl: string;
  payment?: PaymentPayload;
  agentId?: string | null;
  asAgentId?: string;
  signal?: AbortSignal;
  observer?: (event: TraceEvent) => void;
};

export type RunActionOutcome = {
  result: ExecutionResult;
  executionId: string | null;
  replay: boolean;
  required: PaymentRequired | null;
};

export function resultFromRecord(record: ExecutionRecord): ExecutionResult {
  const base = { trace: record.trace, output: record.output ?? undefined };
  if (record.status === "succeeded") {
    return {
      status: "succeeded",
      ...base,
      payment: record.payment
        ? {
            success: true,
            payer: record.payment.payer,
            transaction: record.payment.txHash ?? "",
            network: CHAIN.caip2,
            amount: record.payment.amountAtomic,
          }
        : undefined,
    };
  }
  return {
    status: "failed",
    ...base,
    error: {
      code: record.errorCode ?? "internal_error",
      message: "This request already ran. This is the recorded result.",
    },
  };
}

function statusOf(result: ExecutionResult): ExecutionStatus {
  if (result.status === "succeeded") {
    return "succeeded";
  }
  if (result.status === "pending_approval") {
    return "pending_approval";
  }
  if (result.error?.code === "approval_rejected") {
    return "rejected";
  }
  if (result.status === "payment_required") {
    return "payment_required";
  }
  return result.error?.code === "settlement_pending" ? "settlement_pending" : "failed";
}

function mapAttempt(attempt: PaymentAttempt): PaymentOutcome {
  switch (attempt.kind) {
    case "settled":
      return { kind: "settled", response: attempt.response, payer: attempt.payer };
    case "pending":
      return { kind: "pending", transaction: attempt.transaction };
    case "failed":
      return { kind: "failed", code: attempt.code, message: attempt.message };
  }
}

export async function runAction(args: RunActionArgs): Promise<RunActionOutcome> {
  const { action, version } = args;
  const graph = version?.graph ?? action.draftGraph;
  const owner = action.ownerAddress;
  const pricing = pricingFromGraph(graph, owner);
  const startedMs = clock.now();
  const toolName = version?.toolName ?? action.slug.replace(/-/g, "_");

  if (args.mode !== "dry_run" && args.payment) {
    const challenge = findChallenge(args.payment.accepted.extra.resourceId);
    if (challenge?.status === "settled" && challenge.executionId !== null) {
      const recorded = getWorld().executions.find((candidate) => candidate.id === challenge.executionId);
      if (recorded && inputHash(args.input) === challenge.inputHash) {
        const replayed = resultFromRecord(recorded);
        args.observer?.({ type: "done", result: replayed });
        return { result: replayed, executionId: recorded.id, replay: true, required: null };
      }
    }
  }

  const flow: {
    attempt: PaymentAttempt | null;
    required: PaymentRequired | null;
    spec: ExecutionSpec | null;
    executed: { transaction: Hex; via: ExecutionVia } | null;
    refused: boolean;
  } = { attempt: null, required: null, spec: null, executed: null, refused: false };
  const executionId = args.mode === "dry_run" ? null : transact((world) => newId(world, "exe"));
  const agentRecord = args.agentId ? getWorld().agents.find((candidate) => candidate.id === args.agentId) : undefined;
  const cap = agentRecord ? agentRecord.grant.maxSlippageBps : null;
  const executorContext = (nodeId: string, allowApproval: boolean) => ({
    ownerAddress: owner,
    agentId: args.agentId ?? null,
    executionId: executionId ?? `dry_${action.id}`,
    nodeId,
    actionId: action.id,
    actionName: action.name,
    allowApproval,
  });

  const deps: EngineDeps = {
    world: getWorld,
    now: () => clock.now(),
    pause: (signal) => delayRange(300, 800, signal),
    fault: () => {
      const fault = getScenario().engineFault;
      return { code: fault.code === "none" ? "none" : fault.code, nodeType: fault.nodeType };
    },
    rpcUp: () => getScenario().rpc === "up",
    swapFault: () => getScenario().swap,
    connected: () => connectedIntegrations(getWorld(), owner, args.mode !== "dry_run"),
    slippageCapBps: () => cap,
    submit: (spec, nodeId, options) => {
      flow.spec = spec;
      const outcome = executorSubmit(spec, executorContext(nodeId, options.allowApproval));
      if (outcome.status === "executed") {
        flow.executed = { transaction: outcome.transaction, via: outcome.via };
      }
      if (outcome.status === "rejected") {
        flow.refused = true;
      }
      return outcome;
    },
    simulate: (spec, nodeId) => {
      flow.spec = spec;
      const decidingAgent = args.asAgentId ?? args.agentId ?? null;
      if (decidingAgent === null) {
        return null;
      }
      return executorSimulate(spec, { ...executorContext(nodeId, true), agentId: decidingAgent });
    },
    charge: async ({ amountAtomic, payTo }) => {
      if (!args.payment) {
        const issued = issueChallenge({
          ownerAddress: owner,
          actionId: action.id,
          versionId: version?.id ?? `draft_${action.id}`,
          toolName,
          description: action.name,
          resourceUrl: args.resourceUrl,
          pricing: { token: TOKENS.QUSDC.address, amountAtomic, payTo },
          input: args.input,
        });
        flow.required = issued;
        const first = issued.accepts[0];
        if (!first) {
          return { kind: "failed", code: "internal_error", message: "No payment requirements were produced." };
        }
        return { kind: "needs_payment", requirements: first };
      }
      flow.attempt = await processPayment({ payment: args.payment, input: args.input });
      return mapAttempt(flow.attempt);
    },
  };

  const result = await mockExecute(
    graph,
    args.input,
    { mode: args.mode, ownerAddress: owner, signal: args.signal, deps },
    args.observer,
  );

  if (result.status === "payment_required") {
    return { result, executionId: null, replay: false, required: flow.required };
  }

  const resourceId = args.payment?.accepted.extra.resourceId ?? null;
  const finalAttempt = flow.attempt;
  const hasPaymentNode = nodesOfType(graph, "x402_payment").length > 0;
  const savedId = transact((world) => {
    const challenge = resourceId ? world.challenges.find((entry) => entry.resourceId === resourceId.toLowerCase()) : undefined;
    const existingId = challenge?.executionId ?? null;
    const id = existingId ?? executionId ?? newId(world, "exe");
    let payment: PaymentRecord | null = null;
    if (args.mode === "dry_run") {
      payment =
        hasPaymentNode && pricing
          ? {
              status: "simulated",
              amountAtomic: pricing.amountAtomic,
              payer: owner,
              payTo: pricing.payTo,
              txHash: null,
              resourceId: fakeHex(`sim:${id}`, 32),
              network: CHAIN.caip2,
              blockNumber: null,
            }
          : null;
    } else if (finalAttempt && finalAttempt.kind !== "failed") {
      payment = finalAttempt.record;
    } else if (finalAttempt && finalAttempt.kind === "failed") {
      payment = finalAttempt.record ?? null;
    }
    const traceMs = result.trace.reduce((total, run) => total + run.durationMs, 0);
    const record: ExecutionRecord = {
      id,
      actionId: action.id,
      actionName: action.name,
      startedAt: isoAt(startedMs),
      durationMs: Math.max(1, traceMs, clock.now() - startedMs),
      status: flow.refused && result.status === "failed" ? "rejected" : statusOf(result),
      caller: args.caller,
      paid: payment?.status === "settled",
      amountAtomic: payment ? payment.amountAtomic : flow.spec ? specAmountAtomic(flow.spec).toString() : null,
      payer: payment && payment.status !== "simulated" ? payment.payer : null,
      txHash: payment?.txHash ?? flow.executed?.transaction ?? null,
      errorCode: (result.error?.code ?? null) as ErrorCode | null,
      nodeTypes: [...new Set(result.trace.map((run) => run.type))] as NodeType[],
      agentId: agentRecord ? agentRecord.id : null,
      agentLabel: agentRecord ? agentRecord.label : null,
      via: flow.executed?.via ?? (payment?.status === "settled" ? "gate" : null),
      approvalId: result.approvalId ?? null,
      summary: flow.spec ? specTitle(flow.spec) : null,
      input: args.input ?? {},
      output: result.output ?? null,
      trace: result.trace,
      payment,
      ownerAddress: owner,
      resourceId,
    };
    const index = world.executions.findIndex((entry) => entry.id === id);
    if (index >= 0) {
      world.executions[index] = record;
    } else {
      world.executions.unshift(record);
    }
    return id;
  });
  if (resourceId && finalAttempt && finalAttempt.kind !== "failed") {
    attachExecution(resourceId, savedId);
  }
  return { result, executionId: savedId, replay: false, required: null };
}

export function paymentRequiredFor(required: PaymentRequired | null, result: ExecutionResult, resourceUrl: string, description: string): PaymentRequired | null {
  if (required) {
    return required;
  }
  const first = result.requirements;
  if (!first) {
    return null;
  }
  return {
    x402Version: 2,
    error: "Payment required",
    resource: { url: resourceUrl, description, mimeType: "application/json" },
    accepts: [first],
  };
}
