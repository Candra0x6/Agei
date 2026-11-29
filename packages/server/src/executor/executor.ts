import { signIntentWithAccount } from "@agei/chain";
import {
  buildIntent,
  type ExecutionSpec,
  type ExecutorDecision,
  type ExecutorResult,
  minOutFor,
  PortError,
  randomBytes32,
  sameAddress,
} from "@agei/shared";
import { eq } from "drizzle-orm";
import { createApprovalRecord } from "../approvals/service";
import { getDb } from "../db/client";
import { action, execution } from "../db/schema";
import { delegateAccount } from "../keys/delegate-key";
import { getChainReader } from "../ports/chain";
import { onChain } from "../ports/chain-guard";
import type { ExecutorContext, ExecutorPort } from "../ports/types";
import { patchExecution, recordSubmission } from "../runtime/executions";
import { decide } from "./decide";
import { resourceIdFor } from "./resource";
import { nowSeconds, submitIntent, validAfterSeconds } from "./settle";

const INTENT_VALID_SECONDS = 600;

async function actionNameOf(executionId: string): Promise<string> {
  const db = await getDb();
  const rows = await db
    .select({ name: action.name })
    .from(execution)
    .leftJoin(action, eq(execution.actionId, action.id))
    .where(eq(execution.id, executionId))
    .limit(1);
  return rows[0]?.name ?? "Action";
}

export async function executorSimulate(spec: ExecutionSpec, ctx: ExecutorContext): Promise<ExecutorDecision> {
  const verdict = await decide(ctx, spec);
  if (verdict.kind === "reject") {
    return { decision: "would_reject", code: verdict.code, message: verdict.message };
  }
  if (verdict.kind === "approval") {
    return { decision: "would_need_approval", reason: verdict.reason };
  }
  return { decision: "would_execute" };
}

export async function executorSubmit(spec: ExecutionSpec, ctx: ExecutorContext): Promise<ExecutorResult> {
  const verdict = await decide(ctx, spec);
  if (verdict.kind === "reject") {
    return { status: "rejected", code: verdict.code, message: verdict.message };
  }
  const resourceId = resourceIdFor(ctx.executionId, ctx.nodeId);
  if (verdict.kind === "approval") {
    const created = await createApprovalRecord({
      ownerAddress: ctx.ownerAddress,
      agent: verdict.agent,
      executionId: ctx.executionId,
      nodeId: ctx.nodeId,
      actionName: await actionNameOf(ctx.executionId),
      spec,
      reason: verdict.reason,
      perTxLimit: verdict.perTxLimit,
      remaining: verdict.remaining,
      resourceId,
      nonce: randomBytes32(),
    });
    await patchExecution(ctx.executionId, { resourceId });
    return { status: "pending_approval", approvalId: created.id, reason: verdict.reason };
  }

  const reader = getChainReader();
  if (reader === null) {
    return { status: "rejected", code: "rpc_unavailable", message: "Chain access is not configured on this server yet." };
  }
  const { agent, grant } = verdict;
  const account = delegateAccount(ctx.ownerAddress, agent.id);
  if (!sameAddress(account.address, agent.delegateAddress)) {
    throw new PortError("internal_error", "The agent key does not match its stored address.");
  }
  const now = nowSeconds();
  const validAfter = await validAfterSeconds(now);
  const intent =
    spec.template === "transfer"
      ? buildIntent({
          owner: ctx.ownerAddress,
          agent: agent.delegateAddress,
          kind: "transfer",
          token: spec.token,
          recipient: spec.recipient,
          amount: spec.amountAtomic,
          resourceId,
          validForSeconds: INTENT_VALID_SECONDS,
          nowSeconds: now,
          validAfterSeconds: validAfter,
        })
      : buildIntent({
          owner: ctx.ownerAddress,
          agent: agent.delegateAddress,
          kind: "swap",
          token: spec.token,
          assetOut: spec.assetOut,
          amount: spec.amountInAtomic,
          minOut: minOutFor(
            (
              await onChain(() =>
                reader.quoteSwap({ tokenIn: spec.token, tokenOut: spec.assetOut, amountIn: spec.amountInAtomic }),
              )
            ).amountOut,
            grant.maxSlippageBps,
          ),
          resourceId,
          validForSeconds: INTENT_VALID_SECONDS,
          nowSeconds: now,
          validAfterSeconds: validAfter,
        });
  const signature = await signIntentWithAccount(account, intent);
  await recordSubmission(ctx.executionId, { resourceId });
  const outcome = await submitIntent({
    intent,
    signature,
    onSubmitted: (transaction) => recordSubmission(ctx.executionId, { resourceId, transaction }),
  });
  switch (outcome.kind) {
    case "executed":
      return {
        status: "executed",
        transaction: outcome.transaction,
        ...(spec.template === "swap" ? { amountOutAtomic: outcome.amountOut } : {}),
        via: "gate",
      };
    case "reverted":
      return {
        status: "rejected",
        code: "settlement_failed",
        message: "The network reverted the transaction, so nothing moved.",
      };
    case "pending":
      return {
        status: "rejected",
        code: "settlement_pending",
        message: "The transaction was sent and is waiting for confirmation. It will update on its own.",
      };
    case "refused":
      return { status: "rejected", code: outcome.code, message: outcome.message };
  }
}

export function createExecutorPort(): ExecutorPort {
  return { submit: executorSubmit, simulate: executorSimulate };
}
