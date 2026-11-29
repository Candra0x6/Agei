import { beforeEach, describe, expect, it } from "vitest";
import {
  type Address,
  buildIntent,
  type Hex,
  MOCK_GATE,
  type PaymentPayload,
  type PaymentRequirements,
  TOKENS,
} from "@/lib/contracts";
import { ACCOUNT_A, ACCOUNT_B, SEEDED_DELEGATE } from "./accounts";
import { clock } from "./clock";
import {
  attachExecution,
  issueChallenge,
  processPayment,
  signPayment,
} from "./facilitator";
import { getBalance } from "./gate-core";
import { getWorld, resetMock, setScenario } from "./store";

const INPUT = { address: "0x00000000000000000000000000000000000000a1" };
const PRICING = { token: TOKENS.QUSDC.address, amountAtomic: "10000", payTo: ACCOUNT_A };

function challenge(input: unknown = INPUT): PaymentRequirements {
  const required = issueChallenge({
    ownerAddress: ACCOUNT_A,
    actionId: "act_test",
    versionId: "ver_test",
    toolName: "wallet_insight",
    description: "Wallet Insight",
    resourceUrl: "https://studio.mock.qie/api/mcp/test",
    pricing: PRICING,
    input,
  });
  const first = required.accepts[0];
  if (!first) {
    throw new Error("no requirements");
  }
  return first;
}

function payment(requirements: PaymentRequirements, overrides: { delegate?: Address; owner?: Address; amount?: bigint; payTo?: Address } = {}): PaymentPayload {
  return signPayment(requirements, {
    owner: overrides.owner ?? ACCOUNT_B,
    delegate: overrides.delegate ?? SEEDED_DELEGATE,
    nowSeconds: clock.nowSeconds(),
    amount: overrides.amount,
    payTo: overrides.payTo,
  });
}

beforeEach(() => {
  resetMock("demo-ready");
  setScenario({ apiLatency: "instant", x402Fault: "none", clockOffsetMs: 0 });
});

describe("challenge", () => {
  it("issues x402 requirements for QUSDC on QIE through the Gate", () => {
    const requirements = challenge();
    expect(requirements).toMatchObject({
      scheme: "exact",
      network: "eip155:1990",
      asset: TOKENS.QUSDC.address,
      amount: "10000",
      payTo: ACCOUNT_A,
      maxTimeoutSeconds: 120,
      extra: { assetTransferMethod: "qie-gate", gate: MOCK_GATE.address, name: "QieAgentGate", version: "1" },
    });
    expect(requirements.extra.resourceId).toMatch(/^0x[0-9a-f]{64}$/);
    const row = getWorld().challenges.find((entry) => entry.resourceId === requirements.extra.resourceId);
    expect(row?.status).toBe("issued");
    expect((row?.expiresAt ?? 0) - clock.nowSeconds()).toBeGreaterThan(110);
  });

  it("issues a different resource id for every challenge", () => {
    expect(challenge().extra.resourceId).not.toBe(challenge().extra.resourceId);
  });
});

describe("processPayment", () => {
  it("verifies and settles: moves the funds, records the tx and the payer", async () => {
    const requirements = challenge();
    const before = getBalance(getWorld(), ACCOUNT_B, "QUSDC");
    const outcome = await processPayment({ payment: payment(requirements), input: INPUT });
    expect(outcome.kind).toBe("settled");
    if (outcome.kind !== "settled") {
      return;
    }
    expect(outcome.replayExecutionId).toBeNull();
    expect(outcome.response).toMatchObject({ success: true, payer: ACCOUNT_B, network: "eip155:1990", amount: "10000" });
    expect(outcome.response.transaction).toMatch(/^0x[0-9a-f]{64}$/);
    expect(getBalance(getWorld(), ACCOUNT_B, "QUSDC")).toBe(before - 10_000n);
    expect(getWorld().txs.some((tx) => tx.hash === outcome.response.transaction && tx.status === "success")).toBe(true);
    expect(getWorld().challenges.find((entry) => entry.resourceId === requirements.extra.resourceId)?.status).toBe("settled");
  });

  it("returns the recorded result for the same resource id without charging again", async () => {
    const requirements = challenge();
    const signed = payment(requirements);
    const first = await processPayment({ payment: signed, input: INPUT });
    expect(first.kind).toBe("settled");
    attachExecution(requirements.extra.resourceId, "exe_recorded");
    const payTxsAfterFirst = getWorld().txs.filter((tx) => tx.kind === "pay").length;
    const balanceAfterFirst = getBalance(getWorld(), ACCOUNT_B, "QUSDC");
    const second = await processPayment({ payment: signed, input: INPUT });
    expect(second).toMatchObject({ kind: "settled", replayExecutionId: "exe_recorded" });
    expect(getBalance(getWorld(), ACCOUNT_B, "QUSDC")).toBe(balanceAfterFirst);
    expect(getWorld().txs.filter((tx) => tx.kind === "pay").length).toBe(payTxsAfterFirst);
  });

  it("rejects a resource id that is reused with a different input", async () => {
    const requirements = challenge();
    const outcome = await processPayment({ payment: payment(requirements), input: { address: "0x00000000000000000000000000000000000000a2" } });
    expect(outcome).toMatchObject({ kind: "failed", code: "resource_mismatch" });
    expect(getBalance(getWorld(), ACCOUNT_B, "QUSDC")).toBe(5_000_000n);
  });

  it("rejects an intent whose recipient or amount differs from the challenge", async () => {
    const requirements = challenge();
    const wrongPayee = await processPayment({ payment: payment(requirements, { payTo: ACCOUNT_B }), input: INPUT });
    expect(wrongPayee).toMatchObject({ kind: "failed", code: "resource_mismatch" });
    const wrongAmount = await processPayment({ payment: payment(requirements, { amount: 20_000n }), input: INPUT });
    expect(wrongAmount).toMatchObject({ kind: "failed", code: "resource_mismatch" });
  });

  it("rejects an unknown resource id", async () => {
    const requirements = challenge();
    const signed = payment({ ...requirements, extra: { ...requirements.extra, resourceId: `0x${"77".repeat(32)}` } });
    expect(await processPayment({ payment: signed, input: INPUT })).toMatchObject({ kind: "failed", code: "resource_mismatch" });
  });

  it("reports an expired challenge", async () => {
    const requirements = challenge();
    const signed = payment(requirements);
    setScenario({ clockOffsetMs: 600_000 });
    expect(await processPayment({ payment: signed, input: INPUT })).toMatchObject({ kind: "failed", code: "intent_expired" });
  });

  it("surfaces Gate failures untouched: the fourth call passes the period limit", async () => {
    for (let call = 0; call < 3; call += 1) {
      const requirements = challenge();
      expect((await processPayment({ payment: payment(requirements), input: INPUT })).kind).toBe("settled");
    }
    const before = getBalance(getWorld(), ACCOUNT_B, "QUSDC");
    const fourth = await processPayment({ payment: payment(challenge()), input: INPUT });
    expect(fourth).toMatchObject({ kind: "failed", code: "over_limit_period" });
    expect(getBalance(getWorld(), ACCOUNT_B, "QUSDC")).toBe(before);
  });

  it("reports a delegate without a permission as policy_revoked", async () => {
    const outcome = await processPayment({ payment: payment(challenge(), { delegate: ACCOUNT_A }), input: INPUT });
    expect(outcome).toMatchObject({ kind: "failed", code: "policy_revoked" });
  });

  it("answers settlement_pending first and success on the next attempt with the same transaction", async () => {
    setScenario({ x402Fault: "settlement_pending" });
    const requirements = challenge();
    const signed = payment(requirements);
    const before = getBalance(getWorld(), ACCOUNT_B, "QUSDC");
    const first = await processPayment({ payment: signed, input: INPUT });
    expect(first.kind).toBe("pending");
    expect(getBalance(getWorld(), ACCOUNT_B, "QUSDC")).toBe(before);
    expect(getWorld().challenges.find((entry) => entry.resourceId === requirements.extra.resourceId)?.status).toBe("settling");
    const pendingHash: Hex | null = first.kind === "pending" ? first.transaction : null;
    const second = await processPayment({ payment: signed, input: INPUT });
    expect(second.kind).toBe("settled");
    if (second.kind === "settled") {
      expect(second.response.transaction).toBe(pendingHash);
    }
    expect(getBalance(getWorld(), ACCOUNT_B, "QUSDC")).toBe(before - 10_000n);
    expect(getWorld().txs.filter((tx) => tx.hash === pendingHash)).toHaveLength(1);
  });

  it("fails with settlement_failed, moves nothing and consumes the fault", async () => {
    setScenario({ x402Fault: "settlement_failed" });
    const requirements = challenge();
    const before = getBalance(getWorld(), ACCOUNT_B, "QUSDC");
    const outcome = await processPayment({ payment: payment(requirements), input: INPUT });
    expect(outcome).toMatchObject({ kind: "failed", code: "settlement_failed" });
    expect(getBalance(getWorld(), ACCOUNT_B, "QUSDC")).toBe(before);
    expect(getWorld().scenario.x402Fault).toBe("none");
    const fresh = challenge();
    expect((await processPayment({ payment: payment(fresh), input: INPUT })).kind).toBe("settled");
  });

  it.each(["invalid_signature", "intent_expired", "replayed_nonce", "resource_mismatch", "unsupported_token", "wrong_network"] as const)(
    "forces %s on the next paid call only",
    async (fault) => {
      setScenario({ x402Fault: fault });
      const before = getBalance(getWorld(), ACCOUNT_B, "QUSDC");
      const forced = await processPayment({ payment: payment(challenge()), input: INPUT });
      expect(forced).toMatchObject({ kind: "failed", code: fault });
      expect(getBalance(getWorld(), ACCOUNT_B, "QUSDC")).toBe(before);
      expect(getWorld().scenario.x402Fault).toBe("none");
      expect((await processPayment({ payment: payment(challenge()), input: INPUT })).kind).toBe("settled");
    },
  );

  it("treats a slow wallet setting like a pending settlement", async () => {
    setScenario({ walletTransactions: "slow" });
    const outcome = await processPayment({ payment: payment(challenge()), input: INPUT });
    expect(outcome.kind).toBe("pending");
  });
});

describe("buildIntent compatibility", () => {
  it("signs intents the Gate accepts", () => {
    const intent = buildIntent({
      owner: ACCOUNT_B,
      delegate: SEEDED_DELEGATE,
      payTo: ACCOUNT_A,
      amount: 1n,
      resourceId: `0x${"01".repeat(32)}`,
      validForSeconds: 60,
    });
    expect(intent.validBefore).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });
});
