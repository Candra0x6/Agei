import { beforeEach, describe, expect, it } from "vitest";
import {
  type Address,
  buildIntent,
  type GatePolicy,
  type Hex,
  type Intent,
  MOCK_GATE,
  TOKENS,
  toAddress,
} from "@/lib/contracts";
import { ACCOUNT_A, ACCOUNT_B, SEEDED_DELEGATE } from "./accounts";
import {
  applyApprove,
  applyPay,
  applyRevokeAll,
  applyRevokePolicy,
  applySetPayee,
  applySetPolicy,
  findPolicy,
  getAllowance,
  getBalance,
  listPolicyViews,
  readExposure,
  setBalance,
  simulatePay,
} from "./gate-core";
import { createWorld } from "./presets";
import { mockSignIntent } from "./signature";
import type { MockWorld } from "./state";

const NOW = 1_800_000_000;
const NOW_MS = NOW * 1000;
const QUSDC = TOKENS.QUSDC.address;
const PRICE = 10_000n;
const OTHER = toAddress("0x1111111111111111111111111111111111111111");

const policy = (overrides: Partial<GatePolicy> = {}): GatePolicy => ({
  active: true,
  expiresAt: NOW + 86_400,
  perTxLimit: "20000",
  periodLimit: "30000",
  periodSeconds: 86_400,
  payeeAllowlistOn: false,
  ...overrides,
});

function intentFor(overrides: Partial<Intent> = {}): Intent {
  const base = buildIntent({
    owner: ACCOUNT_B,
    delegate: SEEDED_DELEGATE,
    payTo: ACCOUNT_A,
    amount: PRICE,
    resourceId: `0x${"11".repeat(32)}`,
    validForSeconds: 120,
    nowSeconds: NOW,
    nonce: `0x${Math.floor(Math.random() * 1e12).toString(16).padStart(64, "0")}`,
  });
  return { ...base, ...overrides };
}

function sign(intent: Intent, signer: Address = intent.delegate): Hex {
  return mockSignIntent(intent, signer);
}

let world: MockWorld;

beforeEach(() => {
  world = createWorld("fresh", NOW_MS);
  applyApprove(world, { owner: ACCOUNT_B, token: QUSDC, spender: MOCK_GATE.address, amount: 500_000n });
  applySetPolicy(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE, token: QUSDC, policy: policy(), label: "Agent" });
});

function pay(intent: Intent, nowSeconds = NOW) {
  return applyPay(world, intent, sign(intent), nowSeconds, nowSeconds * 1000);
}

describe("Gate pay: success", () => {
  it("moves QUSDC, consumes the nonce, spends the window and records a tx", () => {
    const blockBefore = world.blockNumber;
    const intent = intentFor();
    const result = pay(intent);
    expect(result.ok).toBe(true);
    expect(getBalance(world, ACCOUNT_B, "QUSDC")).toBe(4_990_000n);
    expect(getBalance(world, ACCOUNT_A, "QUSDC")).toBe(2_010_000n);
    expect(getAllowance(world, ACCOUNT_B, QUSDC, MOCK_GATE.address)).toBe(490_000n);
    expect(world.txs).toHaveLength(1);
    expect(world.txs[0]?.hash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(world.blockNumber).toBe(blockBefore + 1);
    const exposure = readExposure(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE, token: QUSDC }, NOW);
    expect(exposure.spent).toBe(10_000n);
    expect(exposure.remainingInWindow).toBe(20_000n);
    expect(exposure.windowEndsAt).toBe(NOW + 86_400);
  });

  it("lets the owner pay for themselves with no policy", () => {
    const intent = intentFor({ delegate: ACCOUNT_B });
    expect(applyPay(world, intent, sign(intent), NOW, NOW_MS).ok).toBe(true);
  });
});

describe("Gate pay: check order and codes", () => {
  it("rejects a signature from someone other than the delegate", () => {
    const intent = intentFor();
    const result = simulatePay(world, intent, sign(intent, OTHER), NOW);
    expect(result).toMatchObject({ ok: false, code: "invalid_signature" });
  });

  it("rejects a signature over a different intent", () => {
    const intent = intentFor();
    const tampered = { ...intent, amount: intent.amount + 1n };
    expect(simulatePay(world, tampered, sign(intent), NOW)).toMatchObject({ code: "invalid_signature" });
  });

  it("checks the signature before the time window", () => {
    const intent = intentFor({ validBefore: NOW - 10 });
    expect(simulatePay(world, intent, sign(intent, OTHER), NOW)).toMatchObject({ code: "invalid_signature" });
  });

  it("rejects an intent that is not valid yet or expired", () => {
    const early = intentFor({ validAfter: NOW + 60 });
    const late = intentFor({ validBefore: NOW - 1 });
    expect(simulatePay(world, early, sign(early), NOW)).toMatchObject({ code: "intent_not_yet_valid" });
    expect(simulatePay(world, late, sign(late), NOW)).toMatchObject({ code: "intent_expired" });
  });

  it("rejects a replayed nonce", () => {
    const intent = intentFor();
    expect(pay(intent).ok).toBe(true);
    expect(simulatePay(world, intent, sign(intent), NOW)).toMatchObject({ code: "replayed_nonce" });
  });

  it("rejects WQIE and the look-alike token", () => {
    for (const token of [TOKENS.WQIE.address, toAddress("0x883e3098ef144f91818037936a722b8bd448074b")]) {
      const intent = intentFor({ token });
      expect(simulatePay(world, intent, sign(intent), NOW)).toMatchObject({ code: "unsupported_token" });
    }
  });

  it("reports a revoked policy and a missing policy the same way", () => {
    applyRevokePolicy(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE, token: QUSDC });
    const revoked = intentFor();
    expect(simulatePay(world, revoked, sign(revoked), NOW)).toMatchObject({ code: "policy_revoked" });
    const stranger = intentFor({ delegate: OTHER });
    expect(simulatePay(world, stranger, sign(stranger), NOW)).toMatchObject({ code: "policy_revoked" });
  });

  it("reports revokeAll as revoked", () => {
    applyRevokeAll(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE });
    const intent = intentFor();
    expect(simulatePay(world, intent, sign(intent), NOW)).toMatchObject({ code: "policy_revoked" });
    expect(listPolicyViews(world, ACCOUNT_B, NOW)[0]?.status).toBe("revoked");
  });

  it("reports an expired policy once the clock passes expiresAt", () => {
    const intent = intentFor({ validBefore: NOW + 200_000 });
    expect(simulatePay(world, intent, sign(intent), NOW + 86_400 + 1)).toMatchObject({ code: "policy_expired" });
    expect(simulatePay(world, intent, sign(intent), NOW + 86_400)).toMatchObject({ ok: true });
    expect(listPolicyViews(world, ACCOUNT_B, NOW + 86_401)[0]?.status).toBe("expired");
  });

  it("treats expiresAt 0 as never expires", () => {
    applySetPolicy(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE, token: QUSDC, policy: policy({ expiresAt: 0 }) });
    const intent = intentFor({ validBefore: NOW + 10_000_000_000 });
    expect(simulatePay(world, intent, sign(intent), NOW + 9_000_000_000).ok).toBe(true);
  });

  it("enforces the per-call limit", () => {
    const intent = intentFor({ amount: 20_001n });
    expect(simulatePay(world, intent, sign(intent), NOW)).toMatchObject({ code: "over_limit_per_tx" });
    const exact = intentFor({ amount: 20_000n });
    expect(simulatePay(world, exact, sign(exact), NOW).ok).toBe(true);
  });

  it("enforces the period limit: three payments pass, the fourth does not", () => {
    for (let call = 0; call < 3; call += 1) {
      expect(pay(intentFor()).ok).toBe(true);
    }
    const before = getBalance(world, ACCOUNT_B, "QUSDC");
    const fourth = intentFor();
    expect(pay(fourth)).toMatchObject({ ok: false, code: "over_limit_period" });
    expect(getBalance(world, ACCOUNT_B, "QUSDC")).toBe(before);
    expect(world.nonces).not.toContain(`${ACCOUNT_B}:${fourth.nonce}`);
  });

  it("opens a new window after the previous one ended", () => {
    for (let call = 0; call < 3; call += 1) {
      pay(intentFor());
    }
    applySetPolicy(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE, token: QUSDC, policy: policy({ expiresAt: NOW + 200_000 }) });
    const later = NOW + 86_400 + 5;
    const intent = intentFor({ validBefore: later + 120 });
    expect(applyPay(world, intent, sign(intent), later, later * 1000).ok).toBe(true);
    const exposure = readExposure(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE, token: QUSDC }, later);
    expect(exposure.spent).toBe(10_000n);
    expect(exposure.windowEndsAt).toBe(later + 86_400);
  });

  it("reports the full limit when no window is open", () => {
    const exposure = readExposure(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE, token: QUSDC }, NOW);
    expect(exposure.remainingInWindow).toBe(30_000n);
    expect(exposure.windowEndsAt).toBe(0);
  });

  it("enforces the payee allowlist", () => {
    applySetPolicy(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE, token: QUSDC, policy: policy({ payeeAllowlistOn: true }) });
    const intent = intentFor();
    expect(simulatePay(world, intent, sign(intent), NOW)).toMatchObject({ code: "payee_not_allowed" });
    applySetPayee(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE, payee: ACCOUNT_A, allowed: true });
    expect(simulatePay(world, intent, sign(intent), NOW).ok).toBe(true);
    applySetPayee(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE, payee: ACCOUNT_A, allowed: false });
    expect(simulatePay(world, intent, sign(intent), NOW)).toMatchObject({ code: "payee_not_allowed" });
  });

  it("reports no allowance before insufficient balance", () => {
    applyApprove(world, { owner: ACCOUNT_B, token: QUSDC, spender: MOCK_GATE.address, amount: 5_000n });
    setBalance(world, ACCOUNT_B, "QUSDC", 0n);
    const intent = intentFor();
    expect(simulatePay(world, intent, sign(intent), NOW)).toMatchObject({ code: "no_allowance" });
    applyApprove(world, { owner: ACCOUNT_B, token: QUSDC, spender: MOCK_GATE.address, amount: 500_000n });
    expect(simulatePay(world, intent, sign(intent), NOW)).toMatchObject({ code: "insufficient_balance" });
  });

  it("never mutates the world in simulatePay", () => {
    const snapshot = JSON.stringify(world);
    const intent = intentFor();
    simulatePay(world, intent, sign(intent), NOW);
    expect(JSON.stringify(world)).toBe(snapshot);
  });
});

describe("Gate policy administration", () => {
  it("rejects an active policy with a zero period", () => {
    const result = applySetPolicy(world, { owner: ACCOUNT_B, delegate: OTHER, token: QUSDC, policy: policy({ periodSeconds: 0 }) });
    expect(result).toMatchObject({ ok: false, code: "invalid_policy" });
    expect(findPolicy(world, ACCOUNT_B, OTHER, QUSDC)).toBeUndefined();
  });

  it("keeps the spent amount when limits are edited", () => {
    pay(intentFor());
    applySetPolicy(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE, token: QUSDC, policy: policy({ periodLimit: "50000" }) });
    const exposure = readExposure(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE, token: QUSDC }, NOW);
    expect(exposure.spent).toBe(10_000n);
    expect(exposure.remainingInWindow).toBe(40_000n);
  });

  it("revokeAll deactivates every token for the delegate", () => {
    applySetPolicy(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE, token: TOKENS.WQIE.address, policy: policy() });
    applyRevokeAll(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE });
    expect(world.policies.every((record) => !record.policy.active)).toBe(true);
  });

  it("lists payees with each policy view", () => {
    applySetPayee(world, { owner: ACCOUNT_B, delegate: SEEDED_DELEGATE, payee: ACCOUNT_A, allowed: true });
    expect(listPolicyViews(world, ACCOUNT_B, NOW)[0]?.payees).toEqual([ACCOUNT_A]);
  });
});
