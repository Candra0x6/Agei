import {
  APPROVAL_QUEUE_LIMIT,
  APPROVAL_SIGNATURE_WINDOW_SECONDS,
  APPROVAL_TTL_SECONDS,
  type Address,
  type Approval,
  approvalSchema,
  type ApprovalReason,
  type ApprovalSummary,
  buildIntent,
  CHAIN,
  DEFAULT_SLIPPAGE_BPS,
  type ErrorCode,
  type ExecutionSpec,
  formatQusdcCompact,
  formatWqie,
  formatWqieCompact,
  type Hex,
  type Intent,
  minOutFor,
  PortError,
  type PrepareApprovalResult,
  sameAddress,
  shortAddress,
  specAmountAtomic,
  specTitle,
  ZERO_ADDRESS,
} from "@agei/shared";
import { buildIntentTypedData, GATE_DOMAIN, INTENT_TYPES, requireGate } from "@agei/chain";
import { and, desc, eq, gt, inArray, isNull, lte, sql } from "drizzle-orm";
import { recoverTypedDataAddress } from "viem";
import { z } from "zod";
import type { AgentRow } from "../agents/repo";
import { getDb } from "../db/client";
import { action, agentGrant, approval, execution, nodeRun } from "../db/schema";
import { nowSeconds, submitIntent, validAfterSeconds } from "../executor/settle";
import { getChainReader } from "../ports/chain";
import { loadExecutionRow, patchExecution } from "../runtime/executions";

type ApprovalRow = typeof approval.$inferSelect;

const intentSchema = z.object({
  kind: z.union([z.literal(0), z.literal(1)]),
  token: z.string(),
  recipient: z.string().nullable(),
  assetOut: z.string().nullable(),
  amount: z.string(),
  minOut: z.string(),
  resourceId: z.string(),
  nonce: z.string(),
});

const summarySchema = z.object({
  title: z.string(),
  lines: z.array(z.object({ label: z.string(), value: z.string() })),
  snapshot: z.object({ perTxLimit: z.string(), remaining: z.string() }).optional(),
});

type StoredIntent = z.infer<typeof intentSchema>;

function parseIntent(row: ApprovalRow): StoredIntent {
  const parsed = intentSchema.safeParse(row.intent);
  if (!parsed.success) {
    throw new PortError("internal_error", "The stored approval is not in the expected format.");
  }
  return parsed.data;
}

function approvalNotFound(): PortError {
  return new PortError("not_found", "That approval does not exist or belongs to another account.");
}

export async function openApprovalCount(agentId: string): Promise<number> {
  const db = await getDb();
  const rows = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(approval)
    .where(and(eq(approval.agentGrantId, agentId), eq(approval.status, "pending"), gt(approval.expiresAt, new Date())));
  return rows[0]?.total ?? 0;
}

export async function hasRoomForApproval(agentId: string): Promise<boolean> {
  return (await openApprovalCount(agentId)) < APPROVAL_QUEUE_LIMIT;
}

export async function createApprovalRecord(args: {
  ownerAddress: Address;
  agent: AgentRow;
  executionId: string;
  nodeId: string;
  actionName: string;
  spec: ExecutionSpec;
  reason: ApprovalReason;
  perTxLimit: bigint;
  remaining: bigint;
  resourceId: Hex;
  nonce: Hex;
}): Promise<{ id: string; expiresAt: Date; title: string }> {
  const amount = specAmountAtomic(args.spec);
  const now = Date.now();
  const expiresAt = new Date(now + APPROVAL_TTL_SECONDS * 1000);
  const title = specTitle(args.spec);
  const recipientLines =
    args.spec.template === "transfer"
      ? [{ label: "To", value: shortAddress(args.spec.recipient) }]
      : [{ label: "Receive", value: "WQIE, wrapped QIE" }];
  const summary = {
    title,
    lines: [
      { label: "Agent", value: args.agent.label },
      { label: "Action", value: args.actionName },
      { label: "Amount", value: `${formatQusdcCompact(amount)} QUSDC` },
      ...recipientLines,
      {
        label: "Why you are asked",
        value:
          args.reason === "over_limit_per_tx"
            ? `Above the per-call cap of ${formatQusdcCompact(args.perTxLimit)} QUSDC`
            : `Above the budget left in this period, ${formatQusdcCompact(args.remaining)} QUSDC`,
      },
    ],
    snapshot: { perTxLimit: args.perTxLimit.toString(), remaining: args.remaining.toString() },
  };
  const intent: StoredIntent =
    args.spec.template === "transfer"
      ? {
          kind: 0,
          token: args.spec.token,
          recipient: args.spec.recipient,
          assetOut: null,
          amount: amount.toString(),
          minOut: "0",
          resourceId: args.resourceId,
          nonce: args.nonce,
        }
      : {
          kind: 1,
          token: args.spec.token,
          recipient: null,
          assetOut: args.spec.assetOut,
          amount: amount.toString(),
          minOut: args.spec.minOutAtomic.toString(),
          resourceId: args.resourceId,
          nonce: args.nonce,
        };
  const db = await getDb();
  const inserted = await db
    .insert(approval)
    .values({
      ownerAddress: args.ownerAddress,
      executionId: args.executionId,
      agentGrantId: args.agent.id,
      nodeId: args.nodeId,
      template: args.spec.template,
      reason: args.reason,
      intent,
      summary,
      expiresAt,
    })
    .returning({ id: approval.id });
  const id = inserted[0]?.id;
  if (id === undefined) {
    throw new PortError("internal_error", "The approval could not be saved.");
  }
  return { id, expiresAt, title };
}

async function settleExecution(
  row: ApprovalRow,
  patch: {
    status: "succeeded" | "failed" | "rejected";
    errorCode: ErrorCode | null;
    txHash?: Hex | null;
    output?: unknown;
  },
): Promise<void> {
  const exec = await loadExecutionRow(row.executionId);
  if (exec === null) {
    return;
  }
  await patchExecution(row.executionId, {
    status: patch.status,
    errorCode: patch.errorCode,
    txHash: patch.txHash ?? exec.txHash,
    via: patch.status === "succeeded" ? "gate" : exec.via,
    ...(patch.output === undefined ? {} : { outputSummary: patch.output }),
  });
  const db = await getDb();
  await db
    .update(nodeRun)
    .set({
      status: patch.status === "succeeded" ? "succeeded" : "failed",
      errorCode: patch.errorCode,
      ...(patch.output === undefined ? {} : { outputSummary: patch.output }),
    })
    .where(and(eq(nodeRun.executionId, row.executionId), eq(nodeRun.nodeId, row.nodeId)));
}

function outputFor(row: ApprovalRow, transaction: Hex, amountOut: bigint): Record<string, unknown> {
  const intent = parseIntent(row);
  if (row.template === "transfer") {
    return {
      status: "executed",
      transaction,
      amountAtomic: intent.amount,
      recipient: intent.recipient,
      approvedByOwner: true,
    };
  }
  return {
    status: "executed",
    transaction,
    amountInAtomic: intent.amount,
    amountOut: { raw: amountOut.toString(), formatted: formatWqie(amountOut) },
    approvedByOwner: true,
  };
}

async function markExecuted(row: ApprovalRow, transaction: Hex, amountOut: bigint): Promise<void> {
  const db = await getDb();
  await db
    .update(approval)
    .set({ status: "executed", errorCode: null, txHash: transaction, via: "gate", decidedAt: new Date() })
    .where(eq(approval.id, row.id));
  await settleExecution(row, {
    status: "succeeded",
    errorCode: null,
    txHash: transaction,
    output: outputFor(row, transaction, amountOut),
  });
}

async function markFailed(row: ApprovalRow, code: ErrorCode, transaction?: Hex): Promise<void> {
  const db = await getDb();
  await db
    .update(approval)
    .set({ status: "failed", errorCode: code, decidedAt: new Date(), ...(transaction ? { txHash: transaction } : {}) })
    .where(eq(approval.id, row.id));
  await settleExecution(row, { status: "failed", errorCode: code, txHash: transaction });
}

export async function expireDueApprovals(ownerAddress: Address): Promise<void> {
  const db = await getDb();
  const now = new Date();
  const expired = await db
    .update(approval)
    .set({ status: "expired", errorCode: "approval_expired", decidedAt: now })
    .where(
      and(
        eq(approval.ownerAddress, ownerAddress),
        eq(approval.status, "pending"),
        lte(approval.expiresAt, now),
        isNull(approval.txHash),
      ),
    )
    .returning();
  for (const row of expired) {
    await settleExecution(row, { status: "failed", errorCode: "approval_expired" });
  }
  const stale = await db
    .select()
    .from(approval)
    .where(
      and(
        eq(approval.ownerAddress, ownerAddress),
        eq(approval.status, "pending"),
        isNull(approval.txHash),
        sql`${approval.signature} is not null`,
        sql`${approval.validBefore} < ${nowSeconds()}`,
      ),
    );
  for (const row of stale) {
    await markFailed(row, "intent_expired");
  }
}

async function reconcileSubmitted(ownerAddress: Address): Promise<void> {
  const reader = getChainReader();
  if (reader === null) {
    return;
  }
  const db = await getDb();
  const rows = await db
    .select()
    .from(approval)
    .where(
      and(
        eq(approval.ownerAddress, ownerAddress),
        eq(approval.status, "pending"),
        sql`${approval.txHash} is not null`,
      ),
    )
    .limit(5);
  await Promise.all(
    rows.map(async (row) => {
      try {
        const intent = parseIntent(row);
        const found = await reader.findExecuted({ resourceId: intent.resourceId as Hex, owner: ownerAddress });
        if (found !== null) {
          await markExecuted(row, found.transaction, found.amountOut);
          return;
        }
        if (row.txHash !== null && (await reader.receiptStatus(row.txHash as Hex)) === "reverted") {
          await markFailed(row, "settlement_failed", row.txHash as Hex);
        }
      } catch {
        return;
      }
    }),
  );
}

type JoinedRow = {
  approval: ApprovalRow;
  agentLabel: string;
  actionId: string | null;
  actionName: string | null;
};

function present(joined: JoinedRow): Approval {
  const row = joined.approval;
  const intent = parseIntent(row);
  const summary = summarySchema.parse(row.summary);
  const publicSummary: ApprovalSummary = { title: summary.title, lines: summary.lines };
  return approvalSchema.parse({
    id: row.id,
    agentId: row.agentGrantId,
    agentLabel: joined.agentLabel,
    actionId: joined.actionId ?? "",
    actionName: joined.actionName ?? "Action",
    executionId: row.executionId,
    template: row.template,
    reason: row.reason,
    summary: publicSummary,
    token: intent.token,
    amountAtomic: intent.amount,
    recipient: intent.recipient,
    assetOut: intent.assetOut,
    minOutAtomic: row.template === "swap" ? intent.minOut : null,
    status: row.status,
    errorCode: row.errorCode,
    txHash: row.txHash,
    via: row.via,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    decidedAt: row.decidedAt === null ? null : row.decidedAt.toISOString(),
    perTxLimitAtomic: summary.snapshot?.perTxLimit ?? "0",
    remainingInWindowAtomic: summary.snapshot?.remaining ?? "0",
  });
}

async function loadJoined(ownerAddress: Address, filter: { id?: string; pendingOnly?: boolean }): Promise<JoinedRow[]> {
  const db = await getDb();
  const conditions = [eq(approval.ownerAddress, ownerAddress)];
  if (filter.id !== undefined) {
    conditions.push(eq(approval.id, filter.id));
  }
  if (filter.pendingOnly === true) {
    conditions.push(eq(approval.status, "pending"));
  }
  const rows = await db
    .select({
      approval,
      agentLabel: agentGrant.label,
      actionId: action.id,
      actionName: action.name,
    })
    .from(approval)
    .innerJoin(agentGrant, eq(approval.agentGrantId, agentGrant.id))
    .innerJoin(execution, eq(approval.executionId, execution.id))
    .leftJoin(action, eq(execution.actionId, action.id))
    .where(and(...conditions))
    .orderBy(desc(approval.createdAt))
    .limit(200);
  return rows;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function loadOne(ownerAddress: Address, id: string): Promise<JoinedRow> {
  if (!UUID.test(id)) {
    throw approvalNotFound();
  }
  const rows = await loadJoined(ownerAddress, { id });
  const row = rows[0];
  if (row === undefined) {
    throw approvalNotFound();
  }
  return row;
}

export async function listApprovals(ownerAddress: Address, status: "pending" | "all"): Promise<Approval[]> {
  await expireDueApprovals(ownerAddress);
  await reconcileSubmitted(ownerAddress);
  const rows = await loadJoined(ownerAddress, { pendingOnly: status === "pending" });
  return rows.map(present);
}

export async function listApprovalsOfAgent(ownerAddress: Address, agentId: string): Promise<Approval[]> {
  const rows = await loadJoined(ownerAddress, {});
  return rows.filter((row) => row.approval.agentGrantId === agentId).map(present);
}

export async function getApprovalForAgent(agentId: string, id: string): Promise<Approval | null> {
  if (!UUID.test(id)) {
    return null;
  }
  const db = await getDb();
  const owners = await db.select({ ownerAddress: approval.ownerAddress }).from(approval).where(eq(approval.id, id)).limit(1);
  const ownerAddress = owners[0]?.ownerAddress;
  if (ownerAddress === undefined) {
    return null;
  }
  await expireDueApprovals(ownerAddress);
  await reconcileSubmitted(ownerAddress);
  const rows = await loadJoined(ownerAddress, { id });
  const row = rows[0];
  return row === undefined || row.approval.agentGrantId !== agentId ? null : present(row);
}

function requirePending(row: ApprovalRow): void {
  if (row.status === "expired") {
    throw new PortError("approval_expired", "This request waited more than 24 hours, so it can no longer be approved.");
  }
  if (row.status === "rejected") {
    throw new PortError("approval_rejected", "This request was already rejected.");
  }
  if (row.status !== "pending") {
    throw new PortError("validation_failed", "This request was already decided.");
  }
}

function toIntent(row: ApprovalRow, ownerAddress: Address): Intent {
  const stored = parseIntent(row);
  if (row.validAfter === null || row.validBefore === null) {
    throw new PortError("validation_failed", "Prepare this approval before signing it.");
  }
  const base = buildIntent({
    owner: ownerAddress,
    agent: ownerAddress,
    kind: row.template,
    token: stored.token as Address,
    recipient: (stored.recipient ?? ZERO_ADDRESS) as Address,
    assetOut: (stored.assetOut ?? ZERO_ADDRESS) as Address,
    amount: BigInt(stored.amount),
    minOut: BigInt(stored.minOut),
    resourceId: stored.resourceId as Hex,
    nonce: stored.nonce as Hex,
    validForSeconds: 0,
  });
  return { ...base, validAfter: row.validAfter, validBefore: row.validBefore };
}

export async function prepareApproval(ownerAddress: Address, id: string): Promise<PrepareApprovalResult> {
  await expireDueApprovals(ownerAddress);
  const joined = await loadOne(ownerAddress, id);
  const row = joined.approval;
  requirePending(row);
  if (row.signature !== null) {
    throw new PortError("validation_failed", "This request is already being processed.");
  }
  const reader = getChainReader();
  if (reader === null) {
    throw new PortError("rpc_unavailable", "Chain access is not configured on this server yet.");
  }
  const stored = parseIntent(row);
  const amount = BigInt(stored.amount);
  const gate = requireGate();
  const token = stored.token as Address;
  const [allowance, balance] = await Promise.all([
    reader.readAllowance({ owner: ownerAddress, token, spender: gate }),
    reader.readErc20Balance(token, ownerAddress),
  ]);
  if (allowance < amount) {
    throw new PortError("no_allowance", "Your wallet has not approved enough QUSDC for the Gate, so this cannot be signed.");
  }
  if (balance < amount) {
    throw new PortError("insufficient_balance", "Your wallet does not hold enough QUSDC for this request.");
  }
  let minOut = stored.minOut;
  if (row.template === "swap" && stored.assetOut !== null) {
    const quote = await reader.quoteSwap({ tokenIn: token, tokenOut: stored.assetOut as Address, amountIn: amount });
    minOut = minOutFor(quote.amountOut, DEFAULT_SLIPPAGE_BPS).toString();
  }
  const now = nowSeconds();
  const validAfter = await validAfterSeconds(now);
  const validBefore = now + APPROVAL_SIGNATURE_WINDOW_SECONDS;
  const db = await getDb();
  await db
    .update(approval)
    .set({ validAfter, validBefore, intent: { ...stored, minOut } })
    .where(eq(approval.id, row.id));
  const updated: ApprovalRow = { ...row, validAfter, validBefore, intent: { ...stored, minOut } };
  const intent = toIntent(updated, ownerAddress);
  const typedData = buildIntentTypedData(intent, gate);
  const amountText = `${formatQusdcCompact(amount)} QUSDC`;
  const lines =
    row.template === "transfer"
      ? [
          { label: "Send", value: amountText },
          { label: "To", value: stored.recipient ?? "" },
        ]
      : [
          { label: "Swap", value: amountText },
          { label: "Output asset", value: "WQIE, wrapped QIE" },
          { label: "At least", value: `${formatWqieCompact(minOut)} WQIE` },
        ];
  return {
    typedData: {
      ...typedData,
      summary: {
        title: summarySchema.parse(row.summary).title,
        lines: [
          ...lines,
          { label: "Network", value: `${CHAIN.name} ${CHAIN.id}` },
          { label: "Approval valid until", value: new Date(validBefore * 1000).toISOString() },
        ],
      },
    },
    validBefore,
  };
}

export async function approveApproval(ownerAddress: Address, id: string, signature: Hex): Promise<Approval> {
  await expireDueApprovals(ownerAddress);
  const joined = await loadOne(ownerAddress, id);
  const row = joined.approval;
  requirePending(row);
  if (row.validBefore === null || row.validAfter === null) {
    throw new PortError("validation_failed", "Prepare this approval before signing it.");
  }
  if (row.signature !== null) {
    throw new PortError("validation_failed", "This request is already being processed.");
  }
  if (nowSeconds() > row.validBefore) {
    await markFailed(row, "intent_expired");
    throw new PortError(
      "intent_expired",
      "The signed approval expired before it was sent, so this request is closed. The agent can ask again.",
    );
  }
  if (!/^0x[0-9a-fA-F]{130}$/.test(signature)) {
    throw new PortError("invalid_signature", "The signature is not in the expected format.");
  }
  const intent = toIntent(row, ownerAddress);
  let signer: Address | null = null;
  try {
    signer = (await recoverTypedDataAddress({
      domain: GATE_DOMAIN(requireGate()),
      types: INTENT_TYPES,
      primaryType: "Intent",
      message: { ...intent },
      signature,
    })) as Address;
  } catch {
    signer = null;
  }
  if (signer === null || !sameAddress(signer, ownerAddress) || !sameAddress(signer, row.ownerAddress)) {
    throw new PortError("invalid_signature", "The signature does not belong to your wallet.");
  }
  const db = await getDb();
  const claimed = await db
    .update(approval)
    .set({ signature })
    .where(and(eq(approval.id, row.id), eq(approval.status, "pending"), isNull(approval.signature)))
    .returning({ id: approval.id });
  if (claimed.length === 0) {
    throw new PortError("validation_failed", "This request is already being processed.");
  }
  const outcome = await submitIntent({
    intent,
    signature,
    onSubmitted: async (transaction) => {
      await db.update(approval).set({ txHash: transaction, via: "gate" }).where(eq(approval.id, row.id));
      await patchExecution(row.executionId, { txHash: transaction, resourceId: intent.resourceId, via: "gate" });
    },
  });
  if (outcome.kind === "refused") {
    await markFailed(row, outcome.code);
    throw new PortError(outcome.code, outcome.message);
  }
  if (outcome.kind === "reverted") {
    await markFailed(row, "settlement_failed", outcome.transaction);
    throw new PortError("settlement_failed", "The network reverted the transaction, so nothing moved.");
  }
  if (outcome.kind === "executed") {
    await markExecuted({ ...row, signature }, outcome.transaction, outcome.amountOut);
  }
  const rows = await loadJoined(ownerAddress, { id: row.id });
  const fresh = rows[0];
  if (fresh === undefined) {
    throw approvalNotFound();
  }
  return present(fresh);
}

export async function rejectApproval(ownerAddress: Address, id: string): Promise<Approval> {
  await expireDueApprovals(ownerAddress);
  const joined = await loadOne(ownerAddress, id);
  const row = joined.approval;
  requirePending(row);
  if (row.signature !== null || row.txHash !== null) {
    throw new PortError("validation_failed", "This request is already being processed.");
  }
  const db = await getDb();
  const updated = await db
    .update(approval)
    .set({ status: "rejected", errorCode: "approval_rejected", decidedAt: new Date() })
    .where(and(eq(approval.id, row.id), eq(approval.status, "pending"), isNull(approval.signature)))
    .returning();
  if (updated.length === 0) {
    throw new PortError("validation_failed", "This request is already being processed.");
  }
  await settleExecution(row, { status: "rejected", errorCode: "approval_rejected" });
  const rows = await loadJoined(ownerAddress, { id: row.id });
  const fresh = rows[0];
  if (fresh === undefined) {
    throw approvalNotFound();
  }
  return present(fresh);
}

export async function pendingApprovalIdsForExecutions(executionIds: string[]): Promise<Map<string, string>> {
  if (executionIds.length === 0) {
    return new Map();
  }
  const db = await getDb();
  const rows = await db
    .select({ id: approval.id, executionId: approval.executionId })
    .from(approval)
    .where(inArray(approval.executionId, executionIds));
  return new Map(rows.map((row) => [row.executionId, row.id]));
}
