import { z } from "zod";

export const ERROR_CODES = [
  "unauthorized",
  "forbidden",
  "not_found",
  "validation_failed",
  "graph_invalid",
  "rate_limited",
  "payload_too_large",
  "action_paused",
  "action_not_published",
  "integration_not_connected",
  "payment_required",
  "invalid_signature",
  "wrong_network",
  "unsupported_token",
  "intent_expired",
  "intent_not_yet_valid",
  "replayed_nonce",
  "resource_mismatch",
  "policy_revoked",
  "policy_expired",
  "over_limit_per_tx",
  "over_limit_period",
  "payee_not_allowed",
  "asset_not_allowed",
  "template_not_allowed",
  "slippage_too_high",
  "no_allowance",
  "insufficient_balance",
  "invalid_policy",
  "approval_queue_full",
  "approval_rejected",
  "approval_expired",
  "settlement_pending",
  "settlement_failed",
  "swap_failed",
  "no_liquidity",
  "node_timeout",
  "run_budget_exceeded",
  "template_unresolved",
  "secret_missing",
  "ssrf_blocked",
  "upstream_http_error",
  "upstream_mcp_error",
  "rpc_unavailable",
  "internal_error",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];
export const errorCodeSchema = z.enum(ERROR_CODES);

export const WALLET_ERROR_CODES = ["wallet_rejected", "wallet_missing", "tx_reverted"] as const;
export type WalletErrorCode = (typeof WALLET_ERROR_CODES)[number];

export const TRANSPORT_ERROR_CODES = ["not_wired", "network_error"] as const;
export type TransportErrorCode = (typeof TRANSPORT_ERROR_CODES)[number];

export type PortErrorCode = ErrorCode | WalletErrorCode | TransportErrorCode;

const ERROR_STATUS: Record<ErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  validation_failed: 400,
  graph_invalid: 422,
  rate_limited: 429,
  payload_too_large: 413,
  action_paused: 409,
  action_not_published: 404,
  integration_not_connected: 409,
  payment_required: 402,
  invalid_signature: 402,
  wrong_network: 402,
  unsupported_token: 402,
  intent_expired: 402,
  intent_not_yet_valid: 402,
  replayed_nonce: 402,
  resource_mismatch: 402,
  policy_revoked: 402,
  policy_expired: 402,
  over_limit_per_tx: 402,
  over_limit_period: 402,
  payee_not_allowed: 402,
  asset_not_allowed: 402,
  template_not_allowed: 402,
  slippage_too_high: 402,
  no_allowance: 402,
  insufficient_balance: 402,
  invalid_policy: 400,
  approval_queue_full: 429,
  approval_rejected: 409,
  approval_expired: 409,
  settlement_pending: 402,
  settlement_failed: 502,
  swap_failed: 502,
  no_liquidity: 422,
  node_timeout: 504,
  run_budget_exceeded: 422,
  template_unresolved: 422,
  secret_missing: 422,
  ssrf_blocked: 422,
  upstream_http_error: 502,
  upstream_mcp_error: 502,
  rpc_unavailable: 502,
  internal_error: 500,
};

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && value in ERROR_STATUS;
}

export function errorStatus(code: ErrorCode): number {
  return ERROR_STATUS[code];
}

export type PortErrorOptions = { status?: number; details?: unknown };

export class PortError extends Error {
  readonly code: PortErrorCode;
  readonly status?: number;
  readonly details?: unknown;

  constructor(code: PortErrorCode, message: string, options: PortErrorOptions = {}) {
    super(message);
    this.name = "PortError";
    this.code = code;
    this.status = options.status ?? (isErrorCode(code) ? ERROR_STATUS[code] : undefined);
    this.details = options.details;
  }
}

export function isPortError(value: unknown): value is PortError {
  return value instanceof PortError;
}

export function toPortError(value: unknown): PortError {
  if (value instanceof PortError) {
    return value;
  }
  if (value instanceof Error) {
    return new PortError("internal_error", value.message);
  }
  return new PortError("internal_error", "Something unexpected went wrong.");
}

export function detailsRecord(error: PortError): Record<string, unknown> {
  const details: unknown = error.details;
  return typeof details === "object" && details !== null && !Array.isArray(details)
    ? Object.fromEntries(Object.entries(details))
    : {};
}
