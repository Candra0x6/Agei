import type {
  Address,
  ExecutionSpec,
  ExecutorDecision,
  ExecutorResult,
  Hex,
  PaymentPayload,
  PaymentRequirements,
  SettlementResponse,
  VerifyResponse,
  Caip2,
} from "@agei/shared";

export type HttpRequest = {
  url: string;
  method: "GET" | "POST";
  headers: Record<string, string>;
  body?: string;
  timeoutMs: number;
};

export type HttpResponse = { status: number; headers: Record<string, string>; body: string };

export type ExecutorContext = {
  ownerAddress: Address;
  agentId: string | null;
  executionId: string;
  nodeId: string;
};

export type FacilitatorSupported = {
  x402Version: 2;
  scheme: "exact";
  network: Caip2;
  asset: Address;
  assetTransferMethod: "qie-gate";
  gate: Address | null;
};

export type RpcPort = {
  getBalance(address: Address): Promise<bigint>;
  erc20Balance(token: Address, address: Address): Promise<bigint>;
  call(request: { to: Address; data: Hex }): Promise<Hex>;
};

export type HttpPort = {
  fetch(request: HttpRequest): Promise<HttpResponse>;
  resolve(host: string): Promise<string[]>;
};

export type DexPort = {
  quote(request: {
    tokenIn: Address;
    tokenOut: Address;
    amountIn: bigint;
  }): Promise<{ amountOut: bigint; priceImpactBps: number; thinLiquidity: boolean }>;
};

export type QieIdPort = { resolve(name: string): Promise<{ address: Address | null }> };

export type ExecutorPort = {
  submit(spec: ExecutionSpec, context: ExecutorContext): Promise<ExecutorResult>;
  simulate(spec: ExecutionSpec, context: ExecutorContext): Promise<ExecutorDecision>;
};

export type X402ClientPort = {
  pay(request: {
    url: string;
    method: "GET" | "POST";
    body?: string;
    maxAmount: bigint;
    context: ExecutorContext;
  }): Promise<{ status: number; body: string; paid: { amountAtomic: bigint; transaction: Hex } }>;
};

export type FacilitatorPort = {
  verify(payload: PaymentPayload, requirements: PaymentRequirements): Promise<VerifyResponse>;
  settle(payload: PaymentPayload, requirements: PaymentRequirements): Promise<SettlementResponse>;
  supported(): Promise<FacilitatorSupported>;
};

export type ClockPort = { now(): number };

export type SecretsPort = { get(name: string): Promise<string | undefined> };

export type Ports = {
  rpc: RpcPort;
  http: HttpPort;
  dex: DexPort;
  qieId: QieIdPort;
  executor: ExecutorPort;
  x402Client: X402ClientPort;
  facilitator: FacilitatorPort;
  clock: ClockPort;
  secrets: SecretsPort;
};
