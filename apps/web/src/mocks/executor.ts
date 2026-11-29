import {
  APPROVAL_QUEUE_LIMIT,
  APPROVAL_TTL_SECONDS,
  type Address,
  buildIntent,
  ERROR_COPY,
  type ErrorCode,
  type ApprovalReason,
  type ExecutionSpec,
  type ExecutorDecision,
  type ExecutorResult,
  isAllowedPaymentToken,
  randomBytes32,
  sameAddress,
  specAmountAtomic,
  specTitle,
  TEMPLATE_BIT,
  TOKENS,
  formatQusdcCompact,
  shortAddress,
} from "@/lib/contracts";
import { assertKeyUsable, openApprovalCount } from "./agent-records";
import { clock, isoAt } from "./clock";
import {
  applyExecute,
  findGrant,
  gateAllowance,
  getBalance,
  grantStatus,
  isAssetOutAllowed,
  isRecipientAllowed,
  remainingOf,
} from "./gate-core";
import { fakeHex, newId } from "./ids";
import { mockSignIntent } from "./signature";
import type { AgentRecord, ApprovalRecord, MockWorld } from "./state";
import { getScenario, getWorld, transact } from "./store";

export type ExecutorContext = {
  ownerAddress: Address;
  agentId: string | null;
  executionId: string;
  nodeId: string;
  actionId: string;
  actionName: string;
  allowApproval: boolean;
};

type Verdict =
  | { kind: "reject"; code: ErrorCode; message: string }
  | { kind: "approval"; reason: ApprovalReason; agent: AgentRecord }
  | { kind: "execute"; agent: AgentRecord };

function reject(code: ErrorCode, message?: string): Verdict {
  return { kind: "reject", code, message: message ?? ERROR_COPY[code].message };
}

function agentFor(world: MockWorld, ctx: ExecutorContext): AgentRecord | null {
  if (ctx.agentId === null) {
    return null;
  }
  return world.agents.find((candidate) => candidate.id === ctx.agentId && candidate.ownerAddress === ctx.ownerAddress) ?? null;
}

function decide(world: MockWorld, ctx: ExecutorContext, spec: ExecutionSpec, nowSeconds: number): Verdict {
  const agent = agentFor(world, ctx);
  if (agent === null) {
    return reject("unauthorized", "No agent is acting on this run, so nothing can be sent.");
  }
  try {
    assertKeyUsable(agent);
  } catch {
    return reject("unauthorized", "This agent key was revoked or has expired.");
  }
  const token = agent.grant.token;
  const record = findGrant(world, ctx.ownerAddress, agent.delegateAddress, token);
  if (!record || !record.grant.active) {
    return reject("policy_revoked");
  }
  if (grantStatus(record, nowSeconds) === "expired") {
    return reject("policy_expired");
  }
  const bit = spec.template === "swap" ? TEMPLATE_BIT.swap : TEMPLATE_BIT.transfer;
  if ((record.grant.templates & bit) === 0) {
    return reject("template_not_allowed");
  }
  if (!isAllowedPaymentToken(spec.token) || (spec.template === "swap" && !sameAddress(spec.assetOut, TOKENS.WQIE.address))) {
    return reject("unsupported_token");
  }
  if (spec.template === "transfer" && record.grant.recipientAllowlistOn && !isRecipientAllowed(record, spec.recipient)) {
    return reject("payee_not_allowed");
  }
  if (spec.template === "swap" && !isAssetOutAllowed(record, spec.assetOut)) {
    return reject("asset_not_allowed");
  }
  const amount = specAmountAtomic(spec);
  if (gateAllowance(world, ctx.ownerAddress) < amount) {
    return reject("no_allowance");
  }
  if (getBalance(world, ctx.ownerAddress, "QUSDC") < amount) {
    return reject("insufficient_balance");
  }
  const overCall = amount > BigInt(record.grant.perTxLimit);
  const overPeriod = amount > remainingOf(record, nowSeconds).remaining;
  if (overCall || overPeriod) {
    const reason: ApprovalReason = overCall ? "over_limit_per_tx" : "over_limit_period";
    if (!ctx.allowApproval) {
      return reject(reason);
    }
    if (openApprovalCount(world, agent.id) >= APPROVAL_QUEUE_LIMIT) {
      return reject("approval_queue_full");
    }
    return { kind: "approval", reason, agent };
  }
  return { kind: "execute", agent };
}

function swapFaultVerdict(spec: ExecutionSpec): Verdict | null {
  if (spec.template !== "swap") {
    return null;
  }
  const fault = getScenario().swap;
  if (fault === "no_liquidity") {
    return reject("no_liquidity");
  }
  if (fault === "slippage_too_high") {
    return reject("slippage_too_high");
  }
  return null;
}

export function describeDecision(ctx: ExecutorContext, spec: ExecutionSpec): ExecutorDecision {
  const world = getWorld();
  const verdict = decide(world, ctx, spec, clock.nowSeconds());
  if (verdict.kind === "reject") {
    return { decision: "would_reject", code: verdict.code, message: verdict.message };
  }
  if (verdict.kind === "approval") {
    return { decision: "would_need_approval", reason: verdict.reason };
  }
  const faulty = swapFaultVerdict(spec);
  if (faulty && faulty.kind === "reject") {
    return { decision: "would_reject", code: faulty.code, message: faulty.message };
  }
  return { decision: "would_execute" };
}

export function executorSimulate(spec: ExecutionSpec, ctx: Omit<ExecutorContext, "allowApproval"> & { allowApproval?: boolean }): ExecutorDecision {
  return describeDecision({ ...ctx, allowApproval: ctx.allowApproval ?? true }, spec);
}

function createApproval(
  world: MockWorld,
  ctx: ExecutorContext,
  agent: AgentRecord,
  spec: ExecutionSpec,
  reason: ApprovalReason,
  nowMs: number,
): ApprovalRecord {
  const nowSeconds = Math.floor(nowMs / 1000);
  const grant = findGrant(world, ctx.ownerAddress, agent.delegateAddress, agent.grant.token);
  const perTx = grant ? grant.grant.perTxLimit : "0";
  const remaining = grant ? remainingOf(grant, nowSeconds).remaining.toString() : "0";
  const amount = specAmountAtomic(spec);
  const recipientLines =
    spec.template === "transfer"
      ? [{ label: "To", value: shortAddress(spec.recipient) }]
      : [{ label: "Receive", value: "WQIE, wrapped QIE" }];
  const record: ApprovalRecord = {
    id: newId(world, "apr"),
    agentId: agent.id,
    agentLabel: agent.label,
    actionId: ctx.actionId,
    actionName: ctx.actionName,
    executionId: ctx.executionId,
    template: spec.template,
    reason,
    summary: {
      title: specTitle(spec),
      lines: [
        { label: "Agent", value: agent.label },
        { label: "Action", value: ctx.actionName },
        { label: "Amount", value: `${formatQusdcCompact(amount)} QUSDC` },
        ...recipientLines,
        {
          label: "Why you are asked",
          value:
            reason === "over_limit_per_tx"
              ? `Above the per-call cap of ${formatQusdcCompact(perTx)} QUSDC`
              : `Above the budget left in this period, ${formatQusdcCompact(remaining)} QUSDC`,
        },
      ],
    },
    token: spec.token,
    amountAtomic: amount.toString(),
    recipient: spec.template === "transfer" ? spec.recipient : null,
    assetOut: spec.template === "swap" ? spec.assetOut : null,
    minOutAtomic: spec.template === "swap" ? spec.minOutAtomic.toString() : null,
    status: "pending",
    errorCode: null,
    txHash: null,
    via: null,
    createdAt: isoAt(nowMs),
    expiresAt: isoAt(nowMs + APPROVAL_TTL_SECONDS * 1000),
    decidedAt: null,
    perTxLimitAtomic: perTx,
    remainingInWindowAtomic: remaining,
    ownerAddress: ctx.ownerAddress,
    nodeId: ctx.nodeId,
    nonce: randomBytes32(),
    resourceId: fakeHex(`rid:${ctx.executionId}:${ctx.nodeId}`, 32),
    validAfter: null,
    validBefore: null,
    signature: null,
  };
  world.approvals.push(record);
  return record;
}

export function executorSubmit(spec: ExecutionSpec, ctx: ExecutorContext): ExecutorResult {
  const nowMs = clock.now();
  const nowSeconds = Math.floor(nowMs / 1000);
  return transact((world): ExecutorResult => {
    const verdict = decide(world, ctx, spec, nowSeconds);
    if (verdict.kind === "reject") {
      return { status: "rejected", code: verdict.code, message: verdict.message };
    }
    if (verdict.kind === "approval") {
      const approval = createApproval(world, ctx, verdict.agent, spec, verdict.reason, nowMs);
      return { status: "pending_approval", approvalId: approval.id, reason: verdict.reason };
    }
    const agent = verdict.agent;
    const resourceId = fakeHex(`rid:${ctx.executionId}:${ctx.nodeId}`, 32);
    const intent = buildIntent(
      spec.template === "transfer"
        ? {
            owner: ctx.ownerAddress,
            agent: agent.delegateAddress,
            kind: "transfer",
            token: spec.token,
            recipient: spec.recipient,
            amount: spec.amountAtomic,
            resourceId,
            validForSeconds: 120,
            nowSeconds,
          }
        : {
            owner: ctx.ownerAddress,
            agent: agent.delegateAddress,
            kind: "swap",
            token: spec.token,
            assetOut: spec.assetOut,
            amount: spec.amountInAtomic,
            minOut: spec.minOutAtomic,
            resourceId,
            validForSeconds: 120,
            nowSeconds,
          },
    );
    const result = applyExecute(world, intent, mockSignIntent(intent, agent.delegateAddress), nowSeconds, nowMs, getScenario().swap);
    if (!result.ok) {
      return { status: "rejected", code: result.code, message: result.message };
    }
    const record = world.agents.find((candidate) => candidate.id === agent.id);
    if (record) {
      record.lastUsedAt = isoAt(nowMs);
    }
    return {
      status: "executed",
      transaction: result.hash,
      ...(spec.template === "swap" ? { amountOutAtomic: result.amountOut } : {}),
      via: "gate",
    };
  });
}
