import type { Address, GrantTerms, Hex, Intent, SimResult } from "@agei/shared";
import { createDefaultChain } from "../chain/default";

export type ChainBalances = { QIE: bigint; QUSDC: bigint; WQIE: bigint };

export type ChainExposure = {
  allowance: bigint;
  balance: bigint;
  grant: GrantTerms | null;
  spent: bigint;
  remainingInWindow: bigint;
  windowEndsAt: number;
};

export type ChainSwapQuote = { amountOut: bigint; priceImpactBps: number; thinLiquidity: boolean };

export type ChainReceipt = { status: "success" | "reverted"; blockNumber: bigint; transactionHash: Hex };

export type ChainAgentState = {
  exposure: ChainExposure;
  recipients: Address[];
  assetsOut: Address[];
  everGranted: boolean;
  headBlock: bigint;
};

export type ChainExecuted = { transaction: Hex; amountOut: bigint; blockNumber: bigint | null };

export type ChainExecutionWait =
  | { status: "success"; transaction: Hex; amountOut: bigint; blockNumber: bigint }
  | { status: "reverted"; transaction: Hex }
  | { status: "timeout"; transaction: Hex };

export type ChainSimulation = { ok: true; amountOut: bigint } | { ok: false; code: SimResultCode; message: string };

type SimResultCode = Extract<SimResult, { ok: false }>["code"];

export interface ChainReader {
  getBlockNumber(): Promise<bigint>;
  getHeadTimestamp(): Promise<number>;
  readNativeBalance(address: Address): Promise<bigint>;
  readErc20Balance(token: Address, address: Address): Promise<bigint>;
  readBalances(address: Address): Promise<ChainBalances>;
  readAllowance(args: { owner: Address; token: Address; spender: Address }): Promise<bigint>;
  readExposure(args: { owner: Address; agent: Address; token: Address }): Promise<ChainExposure>;
  readAgentState(args: { owner: Address; agent: Address; token: Address; fromBlock?: bigint }): Promise<ChainAgentState>;
  isRecipientAllowed(args: { owner: Address; agent: Address; recipient: Address }): Promise<boolean>;
  isAssetOutAllowed(args: { owner: Address; agent: Address; asset: Address }): Promise<boolean>;
  isNonceUsed(owner: Address, nonce: Hex): Promise<boolean>;
  quoteSwap(args: { tokenIn: Address; tokenOut: Address; amountIn: bigint }): Promise<ChainSwapQuote>;
  call(request: { to: Address; data: Hex }): Promise<Hex>;
  waitForReceipt(hash: Hex, timeoutMs: number): Promise<ChainReceipt | null>;
  waitForExecution(hash: Hex, timeoutMs: number): Promise<ChainExecutionWait>;
  findExecuted(args: { resourceId: Hex; owner?: Address; sinceBlocks?: bigint }): Promise<ChainExecuted | null>;
  receiptStatus(hash: Hex): Promise<"success" | "reverted" | "unknown">;
}

export interface ChainWriter {
  relayerAddress(): Address | null;
  simulateExecute(intent: Intent, signature: Hex): Promise<ChainSimulation>;
  submitExecute(intent: Intent, signature: Hex): Promise<Hex>;
}

export type ChainBindings = { reader: ChainReader | null; writer: ChainWriter | null };

type ChainGlobal = typeof globalThis & { __ageiChain?: ChainBindings };

const store = globalThis as ChainGlobal;

export function bindChain(bindings: Partial<ChainBindings>): void {
  const current = store.__ageiChain ?? { reader: null, writer: null };
  store.__ageiChain = {
    reader: bindings.reader === undefined ? current.reader : bindings.reader,
    writer: bindings.writer === undefined ? current.writer : bindings.writer,
  };
}

function ensureBound(): ChainBindings {
  if (store.__ageiChain === undefined) {
    bindChain(createDefaultChain());
  }
  return store.__ageiChain ?? { reader: null, writer: null };
}

export function getChainReader(): ChainReader | null {
  return ensureBound().reader;
}

export function getChainWriter(): ChainWriter | null {
  return ensureBound().writer;
}
