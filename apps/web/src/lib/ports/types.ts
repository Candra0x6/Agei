import type {
  Action,
  ActionGraph,
  ActionSummary,
  ActionVersion,
  Address,
  Agent,
  AgentGrantParams,
  AgentPermissions,
  AgentSecret,
  AgentTool,
  Analytics,
  AnalyticsRange,
  Approval,
  ComponentDescriptor,
  CreateAgentArgs,
  ExecutionDetail,
  ExecutionPage,
  GrantState,
  Hex,
  IntegrationId,
  IntegrationsListing,
  IntegrationView,
  ListExecutionsFilters,
  PrepareApprovalResult,
  SimResult,
  SwapQuote,
  ToolCallResult,
  TraceEvent,
  TxRequest,
  TxSummary,
  TypedDataRequest,
} from "@/lib/contracts";

export type { TxRequest, TxSummary, TypedDataRequest, SimResult, GrantState };

export type Unsubscribe = () => void;

export type WalletStatus = "no_provider" | "disconnected" | "connecting" | "connected";

export type WalletProviderInfo = { id: string; name: string; icon?: string };

export type WalletState = {
  status: WalletStatus;
  address?: Address;
  chainId?: number;
  accounts: Address[];
  /** Wallets found in this browser. Only the live wallet fills these in. */
  providers?: WalletProviderInfo[];
  /** The wallet that connect will use, when one is chosen or QIE Wallet is present. */
  providerId?: string;
};

export type SendTransactionRequest = {
  to: Address;
  data: Hex;
  value?: bigint;
  summary: TxSummary;
};

export interface WalletPort {
  getState(): WalletState;
  subscribe(listener: (state: WalletState) => void): Unsubscribe;
  connect(): Promise<{ address: Address }>;
  switchChain(): Promise<void>;
  selectProvider?(id: string): void;
  signMessage(message: string): Promise<Hex>;
  signTypedData(request: TypedDataRequest): Promise<Hex>;
  sendTransaction(request: SendTransactionRequest): Promise<{ hash: Hex }>;
  disconnect(): void;
}

export type Balances = { QIE: bigint; QUSDC: bigint; WQIE: bigint };

export type Receipt = { status: "success" | "reverted"; blockNumber: bigint };

export type GateDeployment = { chainId: number; address: Address; isDeployed: boolean; mock: boolean };

export type SetGrantArgs = {
  agent: Address;
  grant: AgentGrantParams;
  label?: string;
};

export interface ChainPort {
  getBlockNumber(): Promise<bigint>;
  readBalances(address: Address): Promise<Balances>;
  readAllowance(args: { owner: Address; token?: Address }): Promise<bigint>;
  readGrant(args: { owner: Address; agent: Address; token?: Address }): Promise<GrantState>;
  buildApprove(args: { amount: bigint }): TxRequest;
  buildSetGrant(args: SetGrantArgs): TxRequest;
  buildRevokeGrant(args: { agent: Address }): TxRequest;
  buildRevokeAll(args: { agent: Address }): TxRequest;
  buildSetRecipient(args: { agent: Address; recipient: Address; allowed: boolean }): TxRequest;
  buildSetAssetOut(args: { agent: Address; asset: Address; allowed: boolean }): TxRequest;
  buildTransfer(args: { token: Address; to: Address; amount: bigint }): TxRequest;
  simulate(request: TxRequest, from: Address): Promise<SimResult>;
  waitForReceipt(hash: Hex): Promise<Receipt>;
  deployment: GateDeployment;
}

export type RunTestArgs = {
  input: unknown;
  mode: "dry_run";
  asAgentId?: string;
};

export type PatchAgentArgs = { label?: string; allowedActionIds?: string[] };

export interface ApiPort {
  auth: {
    nonce(address: Address): Promise<{ nonce: string; message: string }>;
    verify(args: { address: Address; message: string; signature: Hex }): Promise<void>;
    logout(): Promise<void>;
    session(): Promise<{ address: Address } | null>;
  };
  components(): Promise<ComponentDescriptor[]>;
  integrations: {
    list(): Promise<IntegrationsListing>;
    connect(id: IntegrationId): Promise<IntegrationView>;
    disconnect(id: IntegrationId): Promise<IntegrationView>;
    refresh(id: IntegrationId): Promise<IntegrationView>;
  };
  actions: {
    list(): Promise<ActionSummary[]>;
    create(args: { name: string; description: string }): Promise<Action>;
    get(id: string): Promise<Action>;
    saveDraft(id: string, args: { graph: ActionGraph; baseRevision: number }): Promise<{ revision: number }>;
    patch(id: string, args: { name?: string; description?: string }): Promise<Action>;
    duplicate(id: string): Promise<Action>;
    remove(id: string): Promise<void>;
  };
  test(id: string, args: RunTestArgs, signal?: AbortSignal): AsyncIterable<TraceEvent>;
  secrets: {
    list(): Promise<{ name: string; createdAt: string }[]>;
    put(name: string, value: string): Promise<void>;
    delete(name: string): Promise<void>;
  };
  publish: {
    publish(id: string): Promise<ActionVersion>;
    pause(id: string): Promise<Action>;
    resume(id: string): Promise<Action>;
    unpublish(id: string): Promise<Action>;
    versions(id: string): Promise<ActionVersion[]>;
  };
  agents: {
    list(): Promise<Agent[]>;
    create(args: CreateAgentArgs): Promise<AgentSecret>;
    patch(id: string, args: PatchAgentArgs): Promise<Agent>;
    permissions(id: string): Promise<AgentPermissions>;
    sync(id: string): Promise<Agent>;
    revoke(id: string): Promise<Agent>;
    regenerateKey(id: string): Promise<AgentSecret>;
    tools(id: string): Promise<ConnectionProbe>;
  };
  approvals: {
    list(status?: "pending" | "all"): Promise<Approval[]>;
    prepare(id: string): Promise<PrepareApprovalResult>;
    approve(id: string, args: { signature: Hex }): Promise<Approval>;
    reject(id: string): Promise<Approval>;
  };
  executions: {
    list(filters: ListExecutionsFilters): Promise<ExecutionPage>;
    get(id: string): Promise<ExecutionDetail>;
  };
  analytics(args: { actionId?: string; range: AnalyticsRange }): Promise<Analytics>;
  dex: {
    quote(args: { amountInAtomic: bigint; slippageBps?: number }): Promise<SwapQuote>;
  };
}

export type ToolListing = { tools: AgentTool[] };

export type ConnectionProbe = { url: string; tools: AgentTool[] };

export interface McpPort {
  listTools(args: { url: string; key: string }): Promise<ToolListing>;
  callTool(args: { url: string; key: string; tool: string; arguments: unknown }): Promise<ToolCallResult>;
}

export type Ports = { wallet: WalletPort; chain: ChainPort; api: ApiPort; mcp: McpPort };
