import { type ErrorCode, getProfile, type Hex, type Intent, isPortError } from "@agei/shared";
import { withOwnerLock } from "../db/lock";
import { getChainReader, getChainWriter } from "../ports/chain";

export type SettleOutcome =
  | { kind: "executed"; transaction: Hex; amountOut: bigint }
  | { kind: "reverted"; transaction: Hex }
  | { kind: "pending"; transaction: Hex }
  | { kind: "refused"; code: ErrorCode; message: string };

export function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

export async function validAfterSeconds(now: number): Promise<number> {
  const reader = getChainReader();
  if (reader === null) {
    return 0;
  }
  try {
    const head = await reader.getHeadTimestamp();
    return Math.max(0, Math.min(now - 60, head));
  } catch {
    return 0;
  }
}

export async function submitIntent(args: {
  intent: Intent;
  signature: Hex;
  onSubmitted?: (transaction: Hex) => Promise<void>;
}): Promise<SettleOutcome> {
  const reader = getChainReader();
  const writer = getChainWriter();
  if (reader === null || writer === null) {
    return { kind: "refused", code: "rpc_unavailable", message: "Chain access is not configured on this server yet." };
  }
  try {
    const simulation = await writer.simulateExecute(args.intent, args.signature);
    if (!simulation.ok) {
      const code: ErrorCode = simulation.code === "unknown" ? "settlement_failed" : simulation.code;
      return { kind: "refused", code, message: simulation.message };
    }
    const transaction = await withOwnerLock("relayer", async () => writer.submitExecute(args.intent, args.signature));
    if (args.onSubmitted !== undefined) {
      await args.onSubmitted(transaction);
    }
    const waited = await reader.waitForExecution(transaction, getProfile().confirmationTimeoutMs);
    if (waited.status === "success") {
      return { kind: "executed", transaction, amountOut: waited.amountOut };
    }
    return waited.status === "reverted" ? { kind: "reverted", transaction } : { kind: "pending", transaction };
  } catch (error) {
    if (isPortError(error)) {
      const code: ErrorCode = error.code === "rpc_unavailable" ? "rpc_unavailable" : "settlement_failed";
      return { kind: "refused", code, message: error.message };
    }
    throw error;
  }
}
