import { type Hex, type TransactionReceipt, WaitForTransactionReceiptTimeoutError } from "viem";
import { getProfile } from "@agei/shared";
import type { QiePublicClient } from "./chain";

export const RECEIPT_POLL_INTERVAL_MS = 1_500;

export type ReceiptResult =
  | { status: "success" | "reverted"; blockNumber: bigint; receipt: TransactionReceipt }
  | { status: "timeout"; hash: Hex; code: "settlement_pending" };

export async function waitForReceipt(
  client: QiePublicClient,
  hash: Hex,
  options: { timeoutMs?: number; pollingIntervalMs?: number } = {},
): Promise<ReceiptResult> {
  try {
    const receipt = await client.waitForTransactionReceipt({
      hash,
      confirmations: 1,
      timeout: options.timeoutMs ?? getProfile().confirmationTimeoutMs,
      pollingInterval: options.pollingIntervalMs ?? RECEIPT_POLL_INTERVAL_MS,
    });
    return { status: receipt.status, blockNumber: receipt.blockNumber, receipt };
  } catch (error) {
    if (error instanceof WaitForTransactionReceiptTimeoutError) {
      return { status: "timeout", hash, code: "settlement_pending" };
    }
    throw error;
  }
}
