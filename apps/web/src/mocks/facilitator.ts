import {
  type Address,
  buildIntent,
  CHALLENGE_TTL_SECONDS,
  ERROR_COPY,
  type ErrorCode,
  type Hex,
  intentFromJson,
  intentToJson,
  isAllowedPaymentToken,
  MOCK_GATE,
  MOCK_RELAYER,
  NETWORK_ID,
  type PaymentPayload,
  type PaymentRecord,
  type PaymentRequired,
  type PaymentRequirements,
  type Pricing,
  type SettlementResponse,
  sameAddress,
} from "@/lib/contracts";
import { clock } from "./clock";
import { delayRange } from "./delay";
import { applyExecute, simulateExecute } from "./gate-core";
import { inputHash, newResourceId, newTxHash } from "./ids";
import { mockSignIntent } from "./signature";
import type { ChallengeRecord } from "./state";
import { getScenario, getWorld, setScenario, transact } from "./store";
import type { X402Fault } from "./scenario";

export type ChallengeArgs = {
  ownerAddress: Address;
  actionId: string;
  versionId: string;
  toolName: string;
  description: string;
  resourceUrl: string;
  pricing: Pricing;
  input: unknown;
};

export function issueChallenge(args: ChallengeArgs): PaymentRequired {
  const nowSeconds = clock.nowSeconds();
  const hash = inputHash(args.input);
  return transact((world) => {
    const resourceId = newResourceId(world, `${args.actionId}:${hash}`);
    const requirements: PaymentRequirements = {
      scheme: "exact",
      network: NETWORK_ID,
      asset: args.pricing.token,
      amount: args.pricing.amountAtomic,
      payTo: args.pricing.payTo,
      maxTimeoutSeconds: CHALLENGE_TTL_SECONDS,
      extra: {
        assetTransferMethod: "qie-gate",
        gate: MOCK_GATE.address,
        name: "AgeiGate",
        version: "1",
        resourceId,
        facilitator: MOCK_RELAYER,
      },
    };
    const resource = { url: args.resourceUrl, description: args.description, mimeType: "application/json" };
    world.challenges.push({
      resourceId,
      ownerAddress: args.ownerAddress,
      actionId: args.actionId,
      versionId: args.versionId,
      toolName: args.toolName,
      inputHash: hash,
      requirements,
      resource,
      expiresAt: nowSeconds + CHALLENGE_TTL_SECONDS + 60,
      status: "issued",
      attempts: 0,
      executionId: null,
      txHash: null,
    });
    return { x402Version: 2, error: "Payment required", resource, accepts: [requirements] };
  });
}

export type SignPaymentArgs = {
  owner: Address;
  agent: Address;
  nowSeconds: number;
  amount?: bigint;
  payTo?: Address;
};

export function signPayment(requirements: PaymentRequirements, args: SignPaymentArgs): PaymentPayload {
  const intent = buildIntent({
    owner: args.owner,
    agent: args.agent,
    kind: "transfer",
    token: requirements.asset,
    recipient: args.payTo ?? requirements.payTo,
    amount: args.amount ?? BigInt(requirements.amount),
    resourceId: requirements.extra.resourceId,
    validForSeconds: requirements.maxTimeoutSeconds,
    nowSeconds: args.nowSeconds,
  });
  return {
    x402Version: 2,
    accepted: requirements,
    payload: { intent: intentToJson(intent), signature: mockSignIntent(intent, args.agent) },
  };
}

export type PaymentAttempt =
  | { kind: "settled"; response: SettlementResponse; payer: Address; record: PaymentRecord; replayExecutionId: string | null }
  | { kind: "pending"; transaction: Hex; payer: Address; record: PaymentRecord }
  | {
      kind: "failed";
      code: ErrorCode;
      message: string;
      payer?: Address;
      record?: PaymentRecord;
    };

const VERIFY_FAULTS: readonly X402Fault[] = [
  "invalid_signature",
  "intent_expired",
  "replayed_nonce",
  "resource_mismatch",
  "unsupported_token",
  "wrong_network",
];

function isForcedVerifyFault(fault: string): fault is X402Fault {
  return (VERIFY_FAULTS as readonly string[]).includes(fault);
}

function failed(code: ErrorCode, message?: string, extra: { payer?: Address; record?: PaymentRecord } = {}): PaymentAttempt {
  return { kind: "failed", code, message: message ?? ERROR_COPY[code].message, ...extra };
}

export function findChallenge(resourceId: string): ChallengeRecord | undefined {
  return getWorld().challenges.find((challenge) => challenge.resourceId === resourceId.toLowerCase());
}

export function attachExecution(resourceId: string, executionId: string): void {
  transact((world) => {
    const challenge = world.challenges.find((entry) => entry.resourceId === resourceId.toLowerCase());
    if (challenge) {
      challenge.executionId = executionId;
    }
  });
}

function recordFor(
  status: PaymentRecord["status"],
  challenge: ChallengeRecord,
  payer: Address,
  txHash: Hex | null,
  blockNumber: number | null,
): PaymentRecord {
  return {
    status,
    amountAtomic: challenge.requirements.amount,
    payer,
    payTo: challenge.requirements.payTo,
    txHash,
    resourceId: challenge.requirements.extra.resourceId,
    network: NETWORK_ID,
    blockNumber,
  };
}

export async function processPayment(args: { payment: PaymentPayload; input: unknown }): Promise<PaymentAttempt> {
  const { payment } = args;
  const intent = intentFromJson(payment.payload.intent);
  const resourceId = payment.accepted.extra.resourceId;
  const challenge = findChallenge(resourceId);
  const forced = getScenario().x402Fault;
  if (forced !== "none" && isForcedVerifyFault(forced)) {
    setScenario({ x402Fault: "none" });
    return failed(forced, undefined, { payer: intent.owner });
  }
  if (!challenge || intent.resourceId.toLowerCase() !== resourceId.toLowerCase()) {
    return failed("resource_mismatch", "No price was issued for this request. Ask for a new price first.");
  }
  const payer = intent.owner;
  if (inputHash(args.input) !== challenge.inputHash) {
    return failed("resource_mismatch", "This price was issued for a different input.", { payer });
  }
  if (challenge.status === "settled") {
    if (challenge.executionId === null) {
      return failed("resource_mismatch", "This price was already used. Ask for a new one.", { payer });
    }
    return {
      kind: "settled",
      replayExecutionId: challenge.executionId,
      payer,
      response: { success: true, payer, transaction: challenge.txHash ?? "", network: NETWORK_ID, amount: challenge.requirements.amount },
      record: recordFor("settled", challenge, payer, challenge.txHash, null),
    };
  }
  if (challenge.status === "failed" || challenge.status === "expired") {
    return failed("resource_mismatch", "This price is no longer valid. Ask for a new one.", { payer });
  }
  const nowSeconds = clock.nowSeconds();
  if (nowSeconds > challenge.expiresAt && challenge.status === "issued") {
    transact((world) => {
      const row = world.challenges.find((entry) => entry.resourceId === challenge.resourceId);
      if (row) {
        row.status = "expired";
      }
    });
    return failed("intent_expired", "The price offer expired. Ask for a new price and sign again.", { payer });
  }
  if (payment.accepted.network !== NETWORK_ID) {
    return failed("wrong_network", undefined, { payer });
  }
  if (!isAllowedPaymentToken(intent.token)) {
    return failed("unsupported_token", undefined, { payer });
  }
  const requirements = challenge.requirements;
  if (
    intent.kind !== 0 ||
    !sameAddress(intent.recipient, requirements.payTo) ||
    intent.amount !== BigInt(requirements.amount) ||
    !sameAddress(intent.token, requirements.asset)
  ) {
    return failed("resource_mismatch", "The signed payment does not match the price that was issued.", { payer });
  }
  const verification = simulateExecute(getWorld(), intent, payment.payload.signature, nowSeconds);
  if (!verification.ok) {
    return failed(verification.code, verification.message, {
      payer,
      record: recordFor("failed", challenge, payer, null, null),
    });
  }
  const scenario = getScenario();
  if (scenario.x402Fault === "settlement_failed") {
    setScenario({ x402Fault: "none" });
    transact((world) => {
      const row = world.challenges.find((entry) => entry.resourceId === challenge.resourceId);
      if (row) {
        row.status = "failed";
      }
    });
    return failed("settlement_failed", "The chain refused the payment. Nothing was charged.", {
      payer,
      record: recordFor("failed", challenge, payer, null, null),
    });
  }
  const delayed = challenge.status !== "settling" && (scenario.x402Fault === "settlement_pending" || scenario.walletTransactions === "slow");
  if (delayed) {
    if (scenario.x402Fault === "settlement_pending") {
      setScenario({ x402Fault: "none" });
    }
    const hash = transact((world) => {
      const row = world.challenges.find((entry) => entry.resourceId === challenge.resourceId);
      const reserved = row?.txHash ?? newTxHash(world);
      if (row) {
        row.status = "settling";
        row.attempts += 1;
        row.txHash = reserved;
      }
      return reserved;
    });
    return { kind: "pending", transaction: hash, payer, record: recordFor("pending", challenge, payer, hash, null) };
  }
  await delayRange(1000, 3000);
  const settled = transact((world) => {
    const row = world.challenges.find((entry) => entry.resourceId === challenge.resourceId);
    const result = applyExecute(world, intent, payment.payload.signature, clock.nowSeconds(), clock.now());
    if (!result.ok) {
      return result;
    }
    let hash = result.hash;
    if (row?.txHash) {
      const tx = world.txs.find((entry) => entry.hash === result.hash);
      if (tx) {
        tx.hash = row.txHash;
      }
      hash = row.txHash;
    }
    if (row) {
      row.status = "settled";
      row.txHash = hash;
      row.attempts += 1;
    }
    return { ok: true as const, hash, blockNumber: world.blockNumber };
  });
  if (!settled.ok) {
    return failed(settled.code, settled.message, { payer, record: recordFor("failed", challenge, payer, null, null) });
  }
  return {
    kind: "settled",
    replayExecutionId: null,
    payer,
    response: { success: true, payer, transaction: settled.hash, network: NETWORK_ID, amount: requirements.amount },
    record: recordFor("settled", challenge, payer, settled.hash, settled.blockNumber),
  };
}
