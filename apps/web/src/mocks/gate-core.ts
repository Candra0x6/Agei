import {
  type Address,
  amountOutFor,
  type BalanceSymbol,
  type ErrorCode,
  type GrantState,
  type GrantTerms,
  type Hex,
  type Intent,
  isAllowedPaymentToken,
  minOutFor,
  MOCK_GATE,
  MOCK_RELAYER,
  QIEDEX,
  sameAddress,
  TEMPLATE_BIT,
  TOKENS,
  ZERO_ADDRESS,
} from "@/lib/contracts";
import { type DecodedCall, encodeExecute } from "./calldata";
import { newTxHash } from "./ids";
import type { SwapFault } from "./scenario";
import { recoverIntentSigner } from "./signature";
import type { GrantRecord, MockWorld, TxKind, TxRecord } from "./state";

export type GateResult = { ok: true } | { ok: false; code: ErrorCode; message: string };
export type ExecuteSimulation =
  | { ok: true; amountOut: bigint }
  | { ok: false; code: ErrorCode; message: string };
export type ExecuteResult =
  | { ok: true; hash: Hex; amountOut: bigint }
  | { ok: false; code: ErrorCode; message: string };

const OK: GateResult = { ok: true };

function fail(code: ErrorCode, message: string): { ok: false; code: ErrorCode; message: string } {
  return { ok: false, code, message };
}

export type GrantStatus = "active" | "revoked" | "expired";

export function tokenSymbol(address: string): BalanceSymbol | null {
  const lowered = address.toLowerCase();
  if (lowered === TOKENS.QUSDC.address) {
    return "QUSDC";
  }
  if (lowered === TOKENS.WQIE.address) {
    return "WQIE";
  }
  return null;
}

export function getBalance(world: MockWorld, owner: string, symbol: BalanceSymbol): bigint {
  return BigInt(world.balances[owner.toLowerCase()]?.[symbol] ?? "0");
}

export function setBalance(world: MockWorld, owner: string, symbol: BalanceSymbol, value: bigint): void {
  const key = owner.toLowerCase();
  const current = world.balances[key] ?? { QIE: "0", QUSDC: "0", WQIE: "0" };
  world.balances[key] = { ...current, [symbol]: value.toString() };
}

export function getAllowance(world: MockWorld, owner: string, token: string, spender: string): bigint {
  return BigInt(world.allowances[owner.toLowerCase()]?.[token.toLowerCase()]?.[spender.toLowerCase()] ?? "0");
}

export function setAllowance(world: MockWorld, owner: string, token: string, spender: string, value: bigint): void {
  const ownerKey = owner.toLowerCase();
  const tokenKey = token.toLowerCase();
  const ownerEntry = world.allowances[ownerKey] ?? {};
  const tokenEntry = ownerEntry[tokenKey] ?? {};
  world.allowances[ownerKey] = { ...ownerEntry, [tokenKey]: { ...tokenEntry, [spender.toLowerCase()]: value.toString() } };
}

export function gateAllowance(world: MockWorld, owner: string): bigint {
  return getAllowance(world, owner, TOKENS.QUSDC.address, MOCK_GATE.address);
}

export function findGrant(world: MockWorld, owner: string, agent: string, token: string): GrantRecord | undefined {
  return world.grants.find(
    (record) => sameAddress(record.owner, owner) && sameAddress(record.agent, agent) && sameAddress(record.token, token),
  );
}

export function grantStatus(record: GrantRecord, nowSeconds: number): GrantStatus {
  if (!record.grant.active) {
    return "revoked";
  }
  if (record.grant.expiresAt !== 0 && nowSeconds > record.grant.expiresAt) {
    return "expired";
  }
  return "active";
}

export function windowOf(record: GrantRecord, nowSeconds: number): { spent: bigint; windowEndsAt: number } {
  const window = record.window;
  if (window === null) {
    return { spent: 0n, windowEndsAt: 0 };
  }
  const endsAt = window.startedAt + record.grant.periodSeconds;
  if (nowSeconds >= endsAt) {
    return { spent: 0n, windowEndsAt: 0 };
  }
  return { spent: BigInt(window.spent), windowEndsAt: endsAt };
}

export function remainingOf(record: GrantRecord, nowSeconds: number): { remaining: bigint; windowEndsAt: number } {
  const { spent, windowEndsAt } = windowOf(record, nowSeconds);
  const limit = BigInt(record.grant.periodLimit);
  return { remaining: spent >= limit ? 0n : limit - spent, windowEndsAt };
}

export function isRecipientAllowed(record: GrantRecord | undefined, recipient: string): boolean {
  return record !== undefined && record.recipients.some((entry) => sameAddress(entry, recipient));
}

export function isAssetOutAllowed(record: GrantRecord | undefined, asset: string): boolean {
  return record !== undefined && record.assetsOut.some((entry) => sameAddress(entry, asset));
}

export function isNonceUsed(world: MockWorld, owner: string, nonce: string): boolean {
  return world.nonces.includes(`${owner.toLowerCase()}:${nonce.toLowerCase()}`);
}

export function termsOf(record: GrantRecord): GrantTerms {
  return {
    active: record.grant.active,
    expiresAt: record.grant.expiresAt,
    perTxLimit: BigInt(record.grant.perTxLimit),
    periodLimit: BigInt(record.grant.periodLimit),
    periodSeconds: record.grant.periodSeconds,
    templates: record.grant.templates,
    recipientAllowlistOn: record.grant.recipientAllowlistOn,
    maxSlippageBps: record.grant.maxSlippageBps,
  };
}

export function readGrantState(
  world: MockWorld,
  args: { owner: Address; agent: Address; token: Address },
  nowSeconds: number,
): GrantState {
  const record = findGrant(world, args.owner, args.agent, args.token);
  if (!record) {
    return { grant: null, recipients: [], assetsOut: [], spent: 0n, remainingInWindow: 0n, windowEndsAt: 0 };
  }
  const { spent } = windowOf(record, nowSeconds);
  const { remaining, windowEndsAt } = remainingOf(record, nowSeconds);
  return {
    grant: termsOf(record),
    recipients: [...record.recipients],
    assetsOut: [...record.assetsOut],
    spent,
    remainingInWindow: remaining,
    windowEndsAt,
  };
}

export function checkGrantInput(grant: GrantTerms, recipients: readonly Address[], assetsOut: readonly Address[]): GateResult {
  if (grant.active && grant.periodSeconds <= 0) {
    return fail("invalid_policy", "The period must be longer than zero seconds.");
  }
  if (grant.active && (grant.templates < 1 || grant.templates > 3)) {
    return fail("invalid_policy", "An active permission needs Transfer, Swap or both.");
  }
  if (grant.maxSlippageBps > 1000) {
    return fail("invalid_policy", "Slippage above 10 percent is not allowed by the Gate.");
  }
  if (recipients.length > 16 || assetsOut.length > 16) {
    return fail("invalid_policy", "A permission can list at most 16 recipients and 16 output assets.");
  }
  return OK;
}

export function applySetGrant(
  world: MockWorld,
  args: {
    owner: Address;
    agent: Address;
    token: Address;
    grant: GrantTerms;
    recipients: readonly Address[];
    assetsOut: readonly Address[];
  },
): GateResult {
  const check = checkGrantInput(args.grant, args.recipients, args.assetsOut);
  if (!check.ok) {
    return check;
  }
  const stored = {
    active: args.grant.active,
    expiresAt: args.grant.expiresAt,
    perTxLimit: args.grant.perTxLimit.toString(),
    periodLimit: args.grant.periodLimit.toString(),
    periodSeconds: args.grant.periodSeconds,
    templates: args.grant.templates,
    recipientAllowlistOn: args.grant.recipientAllowlistOn,
    maxSlippageBps: args.grant.maxSlippageBps,
  };
  const existing = findGrant(world, args.owner, args.agent, args.token);
  if (existing) {
    existing.grant = stored;
    for (const recipient of args.recipients) {
      if (!isRecipientAllowed(existing, recipient)) {
        existing.recipients.push(recipient);
      }
    }
    for (const asset of args.assetsOut) {
      if (!isAssetOutAllowed(existing, asset)) {
        existing.assetsOut.push(asset);
      }
    }
  } else {
    world.grants.push({
      owner: args.owner,
      agent: args.agent,
      token: args.token,
      grant: stored,
      recipients: [...args.recipients],
      assetsOut: [...args.assetsOut],
      window: null,
    });
  }
  return OK;
}

export function applyRevokeGrant(world: MockWorld, args: { owner: Address; agent: Address; token: Address }): GateResult {
  const record = findGrant(world, args.owner, args.agent, args.token);
  if (record) {
    record.grant = { ...record.grant, active: false };
  }
  return OK;
}

export function applyRevokeAll(world: MockWorld, args: { owner: Address; agent: Address }): GateResult {
  for (const record of world.grants) {
    if (sameAddress(record.owner, args.owner) && sameAddress(record.agent, args.agent)) {
      record.grant = { ...record.grant, active: false };
    }
  }
  return OK;
}

export function applySetRecipient(
  world: MockWorld,
  args: { owner: Address; agent: Address; recipient: Address; allowed: boolean },
): GateResult {
  for (const record of world.grants) {
    if (sameAddress(record.owner, args.owner) && sameAddress(record.agent, args.agent)) {
      const exists = isRecipientAllowed(record, args.recipient);
      if (args.allowed && !exists) {
        record.recipients.push(args.recipient);
      } else if (!args.allowed && exists) {
        record.recipients = record.recipients.filter((entry) => !sameAddress(entry, args.recipient));
      }
    }
  }
  return OK;
}

export function applySetAssetOut(
  world: MockWorld,
  args: { owner: Address; agent: Address; asset: Address; allowed: boolean },
): GateResult {
  for (const record of world.grants) {
    if (sameAddress(record.owner, args.owner) && sameAddress(record.agent, args.agent)) {
      const exists = isAssetOutAllowed(record, args.asset);
      if (args.allowed && !exists) {
        record.assetsOut.push(args.asset);
      } else if (!args.allowed && exists) {
        record.assetsOut = record.assetsOut.filter((entry) => !sameAddress(entry, args.asset));
      }
    }
  }
  return OK;
}

export function simulateExecute(
  world: MockWorld,
  intent: Intent,
  signature: Hex,
  nowSeconds: number,
  swapFault: SwapFault = "ok",
): ExecuteSimulation {
  const signer = recoverIntentSigner(intent, signature);
  if (signer === null || !sameAddress(signer, intent.agent)) {
    return fail("invalid_signature", "The signature does not belong to the signer named in the request.");
  }
  if (nowSeconds < intent.validAfter) {
    return fail("intent_not_yet_valid", "The request is not valid yet.");
  }
  if (nowSeconds > intent.validBefore) {
    return fail("intent_expired", "The request passed its expiry time.");
  }
  if (isNonceUsed(world, intent.owner, intent.nonce)) {
    return fail("replayed_nonce", "This request was already used.");
  }
  if (intent.amount <= 0n) {
    return fail("validation_failed", "The amount must be above zero.");
  }
  const isSwap = intent.kind === 1;
  if (isSwap) {
    if (sameAddress(intent.assetOut, ZERO_ADDRESS) || sameAddress(intent.assetOut, intent.token) || !sameAddress(intent.recipient, ZERO_ADDRESS)) {
      return fail("validation_failed", "The swap request is not well formed.");
    }
  } else if (
    sameAddress(intent.recipient, ZERO_ADDRESS) ||
    !sameAddress(intent.assetOut, ZERO_ADDRESS) ||
    intent.minOut !== 0n
  ) {
    return fail("validation_failed", "The transfer request is not well formed.");
  }
  if (!isAllowedPaymentToken(intent.token)) {
    return fail("unsupported_token", "Only the official QUSDC token can be spent.");
  }
  if (isSwap && !sameAddress(intent.assetOut, TOKENS.WQIE.address)) {
    return fail("unsupported_token", "Swaps can only produce the official WQIE.");
  }
  const owned = sameAddress(intent.agent, intent.owner);
  let record: GrantRecord | undefined;
  if (!owned) {
    record = findGrant(world, intent.owner, intent.agent, intent.token);
    if (!record || !record.grant.active) {
      return fail("policy_revoked", "This agent has no active permission from the wallet owner.");
    }
    if (grantStatus(record, nowSeconds) === "expired") {
      return fail("policy_expired", "This agent permission has expired.");
    }
    const bit = isSwap ? TEMPLATE_BIT.swap : TEMPLATE_BIT.transfer;
    if ((record.grant.templates & bit) === 0) {
      return fail("template_not_allowed", "This permission does not include that kind of action.");
    }
    if (intent.amount > BigInt(record.grant.perTxLimit)) {
      return fail("over_limit_per_tx", "The amount is above this agent's per-call limit.");
    }
    const { spent } = windowOf(record, nowSeconds);
    if (spent + intent.amount > BigInt(record.grant.periodLimit)) {
      return fail("over_limit_period", "This would pass the agent's budget for the period.");
    }
    if (!isSwap && record.grant.recipientAllowlistOn && !isRecipientAllowed(record, intent.recipient)) {
      return fail("payee_not_allowed", "The recipient is not on this agent's allowlist.");
    }
    if (isSwap && !isAssetOutAllowed(record, intent.assetOut)) {
      return fail("asset_not_allowed", "The output asset is not allowed for this agent.");
    }
  }
  if (gateAllowance(world, intent.owner) < intent.amount) {
    return fail("no_allowance", "The wallet has not approved enough QUSDC for the Gate.");
  }
  if (getBalance(world, intent.owner, "QUSDC") < intent.amount) {
    return fail("insufficient_balance", "The wallet does not hold enough QUSDC.");
  }
  if (!isSwap) {
    return { ok: true, amountOut: 0n };
  }
  if (swapFault === "no_liquidity") {
    return fail("no_liquidity", "The QIEDEX pool cannot fill a swap of this size right now.");
  }
  const quote = amountOutFor(intent.amount, QIEDEX.reserveQusdc, QIEDEX.reserveWqie);
  if (quote === 0n) {
    return fail("no_liquidity", "The QIEDEX pool cannot fill a swap of this size.");
  }
  if (swapFault === "slippage_too_high") {
    return fail("slippage_too_high", "The minimum output is below what the agent's slippage limit allows.");
  }
  if (!owned && record) {
    const floor = minOutFor(quote, record.grant.maxSlippageBps);
    if (intent.minOut < floor) {
      return fail("slippage_too_high", "The minimum output is below what the agent's slippage limit allows.");
    }
  }
  if (quote < intent.minOut) {
    return fail("swap_failed", "The pool would return less than the minimum, so the swap was cancelled.");
  }
  return { ok: true, amountOut: quote };
}

export function pushTx(
  world: MockWorld,
  entry: {
    kind: TxKind;
    from: Address;
    to: Address;
    data: Hex;
    status: TxRecord["status"];
    summary: string;
    confirmAt: number;
    willRevert?: boolean;
    revertReason?: string | null;
    label?: string | null;
  },
): TxRecord {
  const hash = newTxHash(world);
  const confirmed = entry.status !== "pending";
  if (confirmed) {
    world.blockNumber += 1;
  }
  const record: TxRecord = {
    hash,
    kind: entry.kind,
    from: entry.from,
    to: entry.to,
    data: entry.data,
    status: entry.status,
    blockNumber: confirmed ? world.blockNumber : 0,
    summary: entry.summary,
    confirmAt: entry.confirmAt,
    willRevert: entry.willRevert ?? false,
    revertReason: entry.revertReason ?? null,
    label: entry.label ?? null,
  };
  world.txs.push(record);
  return record;
}

export function applyExecute(
  world: MockWorld,
  intent: Intent,
  signature: Hex,
  nowSeconds: number,
  nowMs: number,
  swapFault: SwapFault = "ok",
): ExecuteResult {
  const check = simulateExecute(world, intent, signature, nowSeconds, swapFault);
  if (!check.ok) {
    return check;
  }
  setBalance(world, intent.owner, "QUSDC", getBalance(world, intent.owner, "QUSDC") - intent.amount);
  setAllowance(
    world,
    intent.owner,
    TOKENS.QUSDC.address,
    MOCK_GATE.address,
    gateAllowance(world, intent.owner) - intent.amount,
  );
  if (intent.kind === 1) {
    setBalance(world, intent.owner, "WQIE", getBalance(world, intent.owner, "WQIE") + check.amountOut);
  } else {
    setBalance(world, intent.recipient, "QUSDC", getBalance(world, intent.recipient, "QUSDC") + intent.amount);
  }
  world.nonces.push(`${intent.owner.toLowerCase()}:${intent.nonce.toLowerCase()}`);
  if (!sameAddress(intent.agent, intent.owner)) {
    const record = findGrant(world, intent.owner, intent.agent, intent.token);
    if (record) {
      const { spent } = windowOf(record, nowSeconds);
      const open = record.window !== null && nowSeconds < record.window.startedAt + record.grant.periodSeconds;
      record.window = open
        ? { startedAt: record.window?.startedAt ?? nowSeconds, spent: (spent + intent.amount).toString() }
        : { startedAt: nowSeconds, spent: intent.amount.toString() };
    }
  }
  const tx = pushTx(world, {
    kind: "execute",
    from: MOCK_RELAYER,
    to: MOCK_GATE.address,
    data: encodeExecute(intent, signature),
    status: "success",
    summary: intent.kind === 1 ? "Gate swap" : "Gate transfer",
    confirmAt: nowMs,
  });
  return { ok: true, hash: tx.hash, amountOut: check.amountOut };
}

export function applyApprove(
  world: MockWorld,
  args: { owner: Address; token: Address; spender: Address; amount: bigint },
): GateResult {
  setAllowance(world, args.owner, args.token, args.spender, args.amount);
  return OK;
}

export function applyTransfer(
  world: MockWorld,
  args: { owner: Address; token: Address; to: Address; amount: bigint },
): GateResult {
  const symbol = tokenSymbol(args.token);
  if (symbol === null) {
    return fail("unsupported_token", "That token is not supported.");
  }
  const balance = getBalance(world, args.owner, symbol);
  if (balance < args.amount) {
    return fail("insufficient_balance", "The wallet does not hold enough of this token.");
  }
  setBalance(world, args.owner, symbol, balance - args.amount);
  setBalance(world, args.to, symbol, getBalance(world, args.to, symbol) + args.amount);
  return OK;
}

export function applyCall(world: MockWorld, from: Address, call: DecodedCall, nowMs: number): GateResult {
  switch (call.kind) {
    case "approve":
      return applyApprove(world, { owner: from, token: call.token, spender: call.spender, amount: call.amount });
    case "transfer":
      return applyTransfer(world, { owner: from, token: call.token, to: call.to, amount: call.amount });
    case "setGrant":
      return applySetGrant(world, {
        owner: from,
        agent: call.agent,
        token: call.token,
        grant: call.grant,
        recipients: call.recipients,
        assetsOut: call.assetsOut,
      });
    case "revokeGrant":
      return applyRevokeGrant(world, { owner: from, agent: call.agent, token: call.token });
    case "revokeAll":
      return applyRevokeAll(world, { owner: from, agent: call.agent });
    case "setRecipient":
      return applySetRecipient(world, { owner: from, agent: call.agent, recipient: call.recipient, allowed: call.allowed });
    case "setAssetOut":
      return applySetAssetOut(world, { owner: from, agent: call.agent, asset: call.asset, allowed: call.allowed });
    case "execute": {
      const result = applyExecute(world, call.intent, call.signature, Math.floor(nowMs / 1000), nowMs);
      return result.ok ? OK : result;
    }
  }
}
