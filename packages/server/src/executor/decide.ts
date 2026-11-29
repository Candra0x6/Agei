import {
  type Address,
  type ApprovalReason,
  bitsToTemplates,
  type ErrorCode,
  errorCopy,
  type ExecutionSpec,
  getProfile,
  type GrantTerms,
  isAllowedPaymentToken,
  sameAddress,
  specAmountAtomic,
  TOKENS,
} from "@agei/shared";
import { findAgentRow, grantParamsOf, type AgentRow } from "../agents/repo";
import { hasRoomForApproval } from "../approvals/service";
import type { ChainReader } from "../ports/chain";
import { getChainReader } from "../ports/chain";
import { onChain } from "../ports/chain-guard";
import type { ExecutorContext } from "../ports/types";
import { nowSeconds } from "./settle";

export type Verdict =
  | { kind: "reject"; code: ErrorCode; message: string }
  | { kind: "approval"; reason: ApprovalReason; agent: AgentRow; perTxLimit: bigint; remaining: bigint }
  | { kind: "execute"; agent: AgentRow; grant: GrantTerms };

function reject(code: ErrorCode, message?: string): Verdict {
  return { kind: "reject", code, message: message ?? errorCopy(code).message };
}

function keyProblem(agent: AgentRow, nowMs: number): string | null {
  if (agent.keyRevokedAt !== null) {
    return "This agent key was revoked.";
  }
  if (agent.keyExpiresAt !== null && agent.keyExpiresAt.getTime() <= nowMs) {
    return "This agent key has expired.";
  }
  return null;
}

async function agentAllowed(reader: ChainReader, spec: ExecutionSpec, agent: AgentRow, owner: Address) {
  if (spec.template === "transfer") {
    return reader.isRecipientAllowed({ owner, agent: agent.delegateAddress, recipient: spec.recipient });
  }
  return reader.isAssetOutAllowed({ owner, agent: agent.delegateAddress, asset: spec.assetOut });
}

export async function decide(ctx: ExecutorContext, spec: ExecutionSpec): Promise<Verdict> {
  const reader = getChainReader();
  if (reader === null) {
    return reject("rpc_unavailable", "Chain access is not configured on this server yet.");
  }
  if (ctx.agentId === null) {
    return reject("unauthorized", "No agent is acting on this run, so nothing can be sent.");
  }
  const agent = await findAgentRow(ctx.ownerAddress, ctx.agentId);
  if (agent === null) {
    return reject("unauthorized", "No agent is acting on this run, so nothing can be sent.");
  }
  const nowMs = Date.now();
  const problem = keyProblem(agent, nowMs);
  if (problem !== null) {
    return reject("unauthorized", problem);
  }
  if (agent.delegateMode !== "managed") {
    return reject("unauthorized", "This agent signs with its own key, so the server cannot send funds for it.");
  }
  const token = grantParamsOf(agent).token;
  const exposure = await onChain(() =>
    reader.readExposure({ owner: ctx.ownerAddress, agent: agent.delegateAddress, token }),
  );
  const grant = exposure.grant;
  if (grant === null || !grant.active) {
    return reject("policy_revoked");
  }
  if (grant.expiresAt !== 0 && nowSeconds() > grant.expiresAt) {
    return reject("policy_expired");
  }
  const templates = bitsToTemplates(grant.templates);
  if (!templates.includes(spec.template)) {
    return reject("template_not_allowed");
  }
  if (
    !isAllowedPaymentToken(spec.token) ||
    !sameAddress(spec.token, token) ||
    (spec.template === "swap" && !sameAddress(spec.assetOut, TOKENS.WQIE.address))
  ) {
    return reject("unsupported_token");
  }
  if (getProfile().gate === null) {
    return reject("rpc_unavailable", "The network is not ready: the Agei Gate is not deployed yet.");
  }
  const needsAllowlist = spec.template === "swap" || grant.recipientAllowlistOn;
  if (needsAllowlist && !(await onChain(() => agentAllowed(reader, spec, agent, ctx.ownerAddress)))) {
    return spec.template === "swap" ? reject("asset_not_allowed") : reject("payee_not_allowed");
  }
  const amount = specAmountAtomic(spec);
  if (exposure.allowance < amount) {
    return reject("no_allowance");
  }
  if (exposure.balance < amount) {
    return reject("insufficient_balance");
  }
  const overCall = amount > grant.perTxLimit;
  const overPeriod = amount > exposure.remainingInWindow;
  if (overCall || overPeriod) {
    if (!(await hasRoomForApproval(agent.id))) {
      return reject("approval_queue_full");
    }
    return {
      kind: "approval",
      reason: overCall ? "over_limit_per_tx" : "over_limit_period",
      agent,
      perTxLimit: grant.perTxLimit,
      remaining: exposure.remainingInWindow,
    };
  }
  return { kind: "execute", agent, grant };
}
