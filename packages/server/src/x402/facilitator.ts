import { GATE_DOMAIN, INTENT_TYPES } from "@agei/chain";
import {
  type Address,
  type ErrorCode,
  getProfile,
  type Hex,
  intentFromJson,
  isAllowedPaymentToken,
  PortError,
  type PaymentPayload,
  type PaymentRequirements,
  sameAddress,
  type SettlementResponse,
  type VerifyResponse,
  ZERO_ADDRESS,
} from "@agei/shared";
import { and, eq } from "drizzle-orm";
import { recoverTypedDataAddress } from "viem";
import { getDb } from "../db/client";
import { challenge, payment } from "../db/schema";
import { nowSeconds, submitIntent } from "../executor/settle";
import { getChainReader, getChainWriter } from "../ports/chain";
import type { FacilitatorPort, FacilitatorSupported } from "../ports/types";
import { relayerAddress } from "../keys/relayer-key";

type PaymentRow = typeof payment.$inferSelect;

export type FacilitatorScope = { ownerAddress: Address; executionId?: string };

function invalid(reason: ErrorCode, payer?: Address): VerifyResponse {
  return { isValid: false, invalidReason: reason, ...(payer === undefined ? {} : { payer }) };
}

function settlementOf(row: PaymentRow, success: boolean, errorReason?: ErrorCode): SettlementResponse {
  return {
    success,
    ...(errorReason === undefined ? {} : { errorReason }),
    payer: row.payer as Address,
    transaction: (row.txHash ?? "") as Hex | "",
    network: getProfile().caip2,
    amount: row.amountAtomic,
  };
}

export async function loadPayment(resourceId: string): Promise<PaymentRow | null> {
  const db = await getDb();
  const rows = await db.select().from(payment).where(eq(payment.resourceId, resourceId.toLowerCase())).limit(1);
  return rows[0] ?? null;
}

export async function reconcilePayment(row: PaymentRow): Promise<PaymentRow> {
  if (row.status !== "pending") {
    return row;
  }
  const reader = getChainReader();
  if (reader === null) {
    return row;
  }
  const db = await getDb();
  try {
    const found = await reader.findExecuted({ resourceId: row.resourceId as Hex });
    if (found !== null) {
      const updated = await db
        .update(payment)
        .set({ status: "settled", txHash: found.transaction })
        .where(eq(payment.id, row.id))
        .returning();
      await db.update(challenge).set({ status: "settled" }).where(eq(challenge.resourceId, row.resourceId));
      return updated[0] ?? row;
    }
    if (row.txHash !== null && (await reader.receiptStatus(row.txHash as Hex)) === "reverted") {
      const updated = await db.update(payment).set({ status: "failed" }).where(eq(payment.id, row.id)).returning();
      await db.update(challenge).set({ status: "failed" }).where(eq(challenge.resourceId, row.resourceId));
      return updated[0] ?? row;
    }
  } catch {
    return row;
  }
  return row;
}

async function verifyPayload(payload: PaymentPayload, requirements: PaymentRequirements): Promise<VerifyResponse> {
  const profile = getProfile();
  const reader = getChainReader();
  const writer = getChainWriter();
  if (reader === null || writer === null || profile.gate === null) {
    return invalid("rpc_unavailable");
  }
  const intent = intentFromJson(payload.payload.intent);
  const payer = intent.owner;
  const existing = await loadPayment(requirements.extra.resourceId);
  if (existing !== null) {
    return sameAddress(existing.payer, payer) ? { isValid: true, payer } : invalid("resource_mismatch", payer);
  }
  if (requirements.network !== profile.caip2 || payload.accepted.network !== profile.caip2) {
    return invalid("wrong_network", payer);
  }
  if (!isAllowedPaymentToken(requirements.asset) || !sameAddress(intent.token, requirements.asset)) {
    return invalid("unsupported_token", payer);
  }
  const accepted = payload.accepted;
  if (
    accepted.scheme !== requirements.scheme ||
    !sameAddress(accepted.asset, requirements.asset) ||
    accepted.amount !== requirements.amount ||
    !sameAddress(accepted.payTo, requirements.payTo) ||
    accepted.extra.resourceId.toLowerCase() !== requirements.extra.resourceId.toLowerCase() ||
    !sameAddress(requirements.extra.gate, profile.gate)
  ) {
    return invalid("resource_mismatch", payer);
  }
  if (
    intent.kind !== 0 ||
    !sameAddress(intent.recipient, requirements.payTo) ||
    intent.amount !== BigInt(requirements.amount) ||
    !sameAddress(intent.assetOut, ZERO_ADDRESS) ||
    intent.minOut !== 0n ||
    intent.resourceId.toLowerCase() !== requirements.extra.resourceId.toLowerCase()
  ) {
    return invalid("resource_mismatch", payer);
  }
  let signer: Address | null = null;
  try {
    signer = (await recoverTypedDataAddress({
      domain: GATE_DOMAIN(profile.gate),
      types: INTENT_TYPES,
      primaryType: "Intent",
      message: { ...intent },
      signature: payload.payload.signature,
    })) as Address;
  } catch {
    signer = null;
  }
  if (signer === null || !sameAddress(signer, intent.agent)) {
    return invalid("invalid_signature", payer);
  }
  const now = nowSeconds();
  if (now < intent.validAfter) {
    return invalid("intent_not_yet_valid", payer);
  }
  if (now >= intent.validBefore) {
    return invalid("intent_expired", payer);
  }
  try {
    if (await reader.isNonceUsed(intent.owner, intent.nonce)) {
      return invalid("replayed_nonce", payer);
    }
    const amount = BigInt(requirements.amount);
    const [balance, allowance] = await Promise.all([
      reader.readErc20Balance(intent.token, intent.owner),
      reader.readAllowance({ owner: intent.owner, token: intent.token, spender: profile.gate }),
    ]);
    if (balance < amount) {
      return invalid("insufficient_balance", payer);
    }
    if (allowance < amount) {
      return invalid("no_allowance", payer);
    }
    const simulation = await writer.simulateExecute(intent, payload.payload.signature);
    if (!simulation.ok) {
      return invalid(simulation.code === "unknown" ? "settlement_failed" : simulation.code, payer);
    }
  } catch (error) {
    if (error instanceof PortError) {
      return invalid(error.code === "rpc_unavailable" ? "rpc_unavailable" : "settlement_failed", payer);
    }
    return invalid("rpc_unavailable", payer);
  }
  return { isValid: true, payer };
}

async function settlePayload(
  scope: FacilitatorScope,
  payload: PaymentPayload,
  requirements: PaymentRequirements,
): Promise<SettlementResponse> {
  const network = getProfile().caip2;
  const failure = (reason: ErrorCode, transaction: Hex | "" = ""): SettlementResponse => ({
    success: false,
    errorReason: reason,
    transaction,
    network,
  });
  const resourceId = requirements.extra.resourceId.toLowerCase();
  const existing = await loadPayment(resourceId);
  if (existing !== null) {
    const row = await reconcilePayment(existing);
    if (row.status === "settled") {
      return settlementOf(row, true);
    }
    if (row.status === "failed") {
      return settlementOf(row, false, "settlement_failed");
    }
    return settlementOf(row, false, "settlement_pending");
  }
  if (scope.executionId === undefined) {
    return failure("internal_error");
  }
  const intent = intentFromJson(payload.payload.intent);
  const db = await getDb();
  const inserted = await db
    .insert(payment)
    .values({
      executionId: scope.executionId,
      resourceId,
      payer: intent.owner,
      payTo: requirements.payTo,
      token: requirements.asset,
      amountAtomic: requirements.amount,
      status: "pending",
    })
    .onConflictDoNothing()
    .returning();
  const row = inserted[0];
  if (row === undefined) {
    const raced = await loadPayment(resourceId);
    return raced === null ? failure("settlement_failed") : settlementOf(raced, false, "settlement_pending");
  }
  await db
    .update(challenge)
    .set({ status: "settling" })
    .where(and(eq(challenge.resourceId, resourceId), eq(challenge.status, "issued")));
  const outcome = await submitIntent({
    intent,
    signature: payload.payload.signature,
    onSubmitted: async (transaction) => {
      await db.update(payment).set({ txHash: transaction }).where(eq(payment.id, row.id));
    },
  });
  if (outcome.kind === "executed") {
    await db.update(payment).set({ status: "settled", txHash: outcome.transaction }).where(eq(payment.id, row.id));
    await db.update(challenge).set({ status: "settled" }).where(eq(challenge.resourceId, resourceId));
    return {
      success: true,
      payer: intent.owner,
      transaction: outcome.transaction,
      network,
      amount: requirements.amount,
    };
  }
  if (outcome.kind === "pending") {
    return {
      success: false,
      errorReason: "settlement_pending",
      payer: intent.owner,
      transaction: outcome.transaction,
      network,
      amount: requirements.amount,
    };
  }
  if (outcome.kind === "reverted") {
    await db.update(payment).set({ status: "failed", txHash: outcome.transaction }).where(eq(payment.id, row.id));
    await db.update(challenge).set({ status: "failed" }).where(eq(challenge.resourceId, resourceId));
    return failure("settlement_failed", outcome.transaction);
  }
  await db.delete(payment).where(eq(payment.id, row.id));
  await db.update(challenge).set({ status: "issued" }).where(eq(challenge.resourceId, resourceId));
  return failure(outcome.code);
}

export function createFacilitator(scope: FacilitatorScope): FacilitatorPort {
  return {
    verify: verifyPayload,
    settle: (payload, requirements) => settlePayload(scope, payload, requirements),
    async supported(): Promise<FacilitatorSupported> {
      const profile = getProfile();
      return {
        x402Version: 2,
        scheme: "exact",
        network: profile.caip2,
        asset: profile.tokens.QUSDC,
        assetTransferMethod: "qie-gate",
        gate: profile.gate,
      };
    },
  };
}

export function facilitatorAddress(): Address | null {
  return relayerAddress();
}
