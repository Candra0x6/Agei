import { type Address, decodeFunctionData, type Hex, parseEventLogs, type TransactionReceipt } from "viem";
import { type ErrorCode, type Intent, PortError, type SimResult, type TxRequest } from "@agei/shared";
import { ERC20_ABI, GATE_ABI } from "./abi";
import type { QiePublicClient, QieWalletClient } from "./chain";
import { codeFromRevert, extractRevert, gateErrorMessage } from "./errors";
import type { ExecutedEvent } from "./events";
import { requireGate } from "./profile";
import { readAllowance, readTokenBalance } from "./reads";

export type SimulateExecuteResult =
  | { ok: true; amountOut: bigint }
  | { ok: false; code: ErrorCode; message: string };

const REFINABLE_CODES: readonly (ErrorCode | null)[] = [null, "settlement_failed"];

function failure(code: ErrorCode): { ok: false; code: ErrorCode; message: string } {
  return { ok: false, code, message: gateErrorMessage(code) };
}

async function refineWithBalances(
  client: QiePublicClient,
  owner: Address,
  token: Address,
  amount: bigint,
): Promise<ErrorCode | null> {
  try {
    const [allowance, balance] = await Promise.all([
      readAllowance(client, { owner, token }),
      readTokenBalance(client, token, owner),
    ]);
    if (allowance < amount) {
      return "no_allowance";
    }
    if (balance < amount) {
      return "insufficient_balance";
    }
    return null;
  } catch {
    return null;
  }
}

export async function simulateExecute(
  client: QiePublicClient,
  intent: Intent,
  signature: Hex,
  options: { from?: Address } = {},
): Promise<SimulateExecuteResult> {
  try {
    const { result } = await client.simulateContract({
      address: requireGate(),
      abi: GATE_ABI,
      functionName: "execute",
      args: [intent, signature],
      account: options.from,
    });
    return { ok: true, amountOut: result };
  } catch (error) {
    const revert = extractRevert(error);
    if (!revert) {
      throw new PortError("rpc_unavailable", "The QIE RPC did not answer.", { details: { cause: String(error) } });
    }
    const decoded = codeFromRevert(revert);
    if (REFINABLE_CODES.includes(decoded)) {
      const refined = await refineWithBalances(client, intent.owner, intent.token, intent.amount);
      return failure(refined ?? decoded ?? "settlement_failed");
    }
    return failure(decoded ?? "settlement_failed");
  }
}

export async function submitExecute(walletClient: QieWalletClient, intent: Intent, signature: Hex): Promise<Hex> {
  return walletClient.writeContract({
    address: requireGate(),
    abi: GATE_ABI,
    functionName: "execute",
    args: [intent, signature],
  });
}

export function readExecutedEvent(receipt: Pick<TransactionReceipt, "logs" | "blockNumber" | "transactionHash">): ExecutedEvent | null {
  const gate = requireGate().toLowerCase();
  const logs = parseEventLogs({ abi: GATE_ABI, eventName: "Executed", logs: receipt.logs, strict: true });
  const log = logs.find((candidate) => candidate.address.toLowerCase() === gate);
  if (!log) {
    return null;
  }
  const { owner, agent, token, kind, recipient, assetOut, amount, amountOut, resourceId, nonce } = log.args;
  return {
    owner,
    agent,
    token,
    kind,
    recipient,
    assetOut,
    amount,
    amountOut,
    resourceId,
    nonce,
    blockNumber: receipt.blockNumber,
    transactionHash: receipt.transactionHash,
  };
}

export async function simulate(client: QiePublicClient, request: TxRequest, from: Address): Promise<SimResult> {
  const gate = requireGate().toLowerCase();
  const isGateCall = request.to.toLowerCase() === gate;

  if (!isGateCall) {
    const preFailure = await preReadTokenCall(client, request, from);
    if (preFailure) {
      return preFailure;
    }
  } else {
    const execution = decodeExecute(request);
    if (execution) {
      const result = await simulateExecute(client, execution.intent, execution.signature, { from });
      return result.ok ? { ok: true } : { ok: false, code: result.code, message: result.message };
    }
  }

  try {
    await client.call({ account: from, to: request.to, data: request.data });
    return { ok: true };
  } catch (error) {
    const revert = extractRevert(error);
    if (!revert) {
      throw new PortError("rpc_unavailable", "The QIE RPC did not answer.", { details: { cause: String(error) } });
    }
    const code = codeFromRevert(revert);
    return code
      ? { ok: false, code, message: gateErrorMessage(code) }
      : { ok: false, code: "unknown", message: "The network would reject this transaction." };
  }
}

function decodeExecute(request: TxRequest): { intent: Intent; signature: Hex } | null {
  try {
    const decoded = decodeFunctionData({ abi: GATE_ABI, data: request.data });
    if (decoded.functionName !== "execute") {
      return null;
    }
    const [intent, signature] = decoded.args;
    return {
      intent: {
        owner: intent.owner,
        agent: intent.agent,
        kind: intent.kind === 1 ? 1 : 0,
        token: intent.token,
        recipient: intent.recipient,
        assetOut: intent.assetOut,
        amount: intent.amount,
        minOut: intent.minOut,
        resourceId: intent.resourceId,
        nonce: intent.nonce,
        validAfter: intent.validAfter,
        validBefore: intent.validBefore,
      },
      signature,
    };
  } catch {
    return null;
  }
}

async function preReadTokenCall(
  client: QiePublicClient,
  request: TxRequest,
  from: Address,
): Promise<SimResult | null> {
  let decoded: ReturnType<typeof decodeFunctionData<typeof ERC20_ABI>>;
  try {
    decoded = decodeFunctionData({ abi: ERC20_ABI, data: request.data });
  } catch {
    return null;
  }
  const balance = await readTokenBalance(client, request.to, from);
  if (decoded.functionName === "transfer") {
    const [, amount] = decoded.args;
    return balance < amount
      ? { ok: false, code: "insufficient_balance", message: gateErrorMessage("insufficient_balance") }
      : null;
  }
  if (decoded.functionName === "approve") {
    const [, amount] = decoded.args;
    return amount > 0n && balance === 0n
      ? {
          ok: false,
          code: "insufficient_balance",
          message: "This wallet holds no QUSDC, so there is nothing to authorize.",
        }
      : null;
  }
  return null;
}
