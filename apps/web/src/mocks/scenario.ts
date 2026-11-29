import { z } from "zod";
import { nodeTypeSchema } from "@/lib/contracts";

export const NODE_FAULT_CODES = [
  "upstream_http_error",
  "node_timeout",
  "ssrf_blocked",
  "secret_missing",
  "template_unresolved",
  "upstream_mcp_error",
  "run_budget_exceeded",
] as const;

export const X402_FAULTS = [
  "invalid_signature",
  "intent_expired",
  "replayed_nonce",
  "resource_mismatch",
  "unsupported_token",
  "wrong_network",
  "settlement_pending",
  "settlement_failed",
] as const;

export const APPROVAL_FAULTS = ["ok", "signature_rejected", "intent_expired"] as const;
export const SWAP_FAULTS = ["ok", "slippage_too_high", "no_liquidity"] as const;

export type ApprovalFault = (typeof APPROVAL_FAULTS)[number];
export type SwapFault = (typeof SWAP_FAULTS)[number];
export type NodeFaultCode = (typeof NODE_FAULT_CODES)[number];
export type X402Fault = (typeof X402_FAULTS)[number];

export const mockScenarioSchema = z.object({
  walletProvider: z.enum(["present", "missing"]),
  walletConnect: z.enum(["approve", "reject"]),
  walletSwitchChain: z.enum(["works", "rejected"]),
  walletSigning: z.enum(["approve", "reject"]),
  walletTransactions: z.enum(["confirm", "reject", "revert", "slow"]),
  walletPrompt: z.enum(["ask", "auto"]),
  rpc: z.enum(["up", "down"]),
  apiLatency: z.enum(["instant", "normal", "slow"]),
  failNextRequest: z.boolean(),
  historyList: z.enum(["ok", "fails"]),
  draftSave: z.enum(["ok", "conflict"]),
  publish: z.enum(["ok", "fails", "graph_invalid"]),
  testRun: z.enum(["ok", "rate_limited"]),
  engineFault: z.object({
    code: z.enum(["none", ...NODE_FAULT_CODES]),
    nodeType: z.union([z.literal("any"), nodeTypeSchema]),
  }),
  x402Fault: z.enum(["none", ...X402_FAULTS]),
  approval: z.enum(APPROVAL_FAULTS),
  swap: z.enum(SWAP_FAULTS),
  clockOffsetMs: z.number(),
});

export type MockScenario = z.infer<typeof mockScenarioSchema>;

export const defaultScenario: MockScenario = {
  walletProvider: "present",
  walletConnect: "approve",
  walletSwitchChain: "works",
  walletSigning: "approve",
  walletTransactions: "confirm",
  walletPrompt: "ask",
  rpc: "up",
  apiLatency: "normal",
  failNextRequest: false,
  historyList: "ok",
  draftSave: "ok",
  publish: "ok",
  testRun: "ok",
  engineFault: { code: "none", nodeType: "any" },
  x402Fault: "none",
  approval: "ok",
  swap: "ok",
  clockOffsetMs: 0,
};

export function clearedFailures(current: MockScenario): MockScenario {
  return {
    ...defaultScenario,
    walletPrompt: current.walletPrompt,
    apiLatency: current.apiLatency,
    clockOffsetMs: current.clockOffsetMs,
  };
}
