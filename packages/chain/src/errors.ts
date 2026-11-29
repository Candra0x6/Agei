import { decodeErrorResult, type Hex, isHex, parseAbi } from "viem";
import { ERROR_COPY, type ErrorCode } from "@agei/shared";
import { ERC20_ERROR_ABI, GATE_ABI } from "./abi";

const REVERT_STRING_ABI = parseAbi(["error Error(string reason)"]);

const ERROR_ABI = [...GATE_ABI, ...ERC20_ERROR_ABI, ...REVERT_STRING_ABI] as const;

const GATE_ERROR_CODES: Record<string, ErrorCode> = {
  InvalidSignature: "invalid_signature",
  IntentNotYetValid: "intent_not_yet_valid",
  IntentExpired: "intent_expired",
  NonceUsed: "replayed_nonce",
  ZeroAmount: "validation_failed",
  InvalidIntent: "validation_failed",
  GrantInactive: "policy_revoked",
  GrantExpired: "policy_expired",
  TemplateNotAllowed: "template_not_allowed",
  PerTxLimitExceeded: "over_limit_per_tx",
  PeriodLimitExceeded: "over_limit_period",
  RecipientNotAllowed: "payee_not_allowed",
  AssetNotAllowed: "asset_not_allowed",
  SlippageTooHigh: "slippage_too_high",
  SwapFailed: "swap_failed",
  InvalidGrant: "invalid_policy",
  Reentrancy: "internal_error",
  SafeCastOverflowedUintDowncast: "validation_failed",
  SafeERC20FailedOperation: "settlement_failed",
  ERC20InsufficientBalance: "insufficient_balance",
  ERC20InsufficientAllowance: "no_allowance",
};

const REASON_PATTERNS: readonly (readonly [RegExp, ErrorCode])[] = [
  [/allowance/i, "no_allowance"],
  [/exceeds balance|insufficient balance|balance too low/i, "insufficient_balance"],
];

export function decodeGateError(data: Hex): ErrorCode | null {
  if (data === "0x" || data.length < 10) {
    return null;
  }
  try {
    const decoded = decodeErrorResult({ abi: ERROR_ABI, data });
    const mapped = GATE_ERROR_CODES[decoded.errorName];
    if (mapped) {
      return mapped;
    }
    if (decoded.errorName === "Error") {
      const [reason] = decoded.args ?? [];
      return typeof reason === "string" ? codeFromReason(reason) : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function codeFromReason(reason: string): ErrorCode | null {
  for (const [pattern, code] of REASON_PATTERNS) {
    if (pattern.test(reason)) {
      return code;
    }
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export type RevertInfo = { data: Hex | null; reason: string | null };

export function extractRevert(error: unknown): RevertInfo | null {
  let data: Hex | null = null;
  let reason: string | null = null;
  let revert = false;
  let cursor: unknown = error;
  for (let depth = 0; depth < 12 && isRecord(cursor); depth += 1) {
    const name = cursor.name;
    if (name === "ContractFunctionRevertedError" || name === "ExecutionRevertedError") {
      revert = true;
    }
    for (const key of ["raw", "data"] as const) {
      const candidate = cursor[key];
      if (data === null && typeof candidate === "string" && isHex(candidate) && candidate.length >= 10) {
        data = candidate;
        revert = true;
      }
    }
    if (reason === null && typeof cursor.reason === "string") {
      reason = cursor.reason;
    }
    if (typeof cursor.shortMessage === "string" && /revert/i.test(cursor.shortMessage)) {
      revert = true;
    }
    cursor = cursor.cause;
  }
  return revert ? { data, reason } : null;
}

export function codeFromRevert(info: RevertInfo): ErrorCode | null {
  const fromData = info.data ? decodeGateError(info.data) : null;
  if (fromData) {
    return fromData;
  }
  return info.reason ? codeFromReason(info.reason) : null;
}

export function gateErrorMessage(code: ErrorCode): string {
  return ERROR_COPY[code].message;
}
