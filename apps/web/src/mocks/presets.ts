import {
  type Action,
  type ActionGraph,
  type Address,
  APPROVAL_TTL_SECONDS,
  type ErrorCode,
  type ExecutionSpec,
  type ExecutionStatus,
  CHAIN,
  MOCK_GATE,
  MOCK_RELAYER,
  type NodeRun,
  payInvoiceGraph,
  qieNameResolverGraph,
  slugify,
  specTitle,
  swapToQieGraph,
  TOKENS,
  toAddress,
  walletInsightGraph,
} from "@/lib/contracts";
import { ACCOUNT_A, ACCOUNT_B, INVOICE_RECIPIENT, TREASURY_DELEGATE } from "./accounts";
import { SEED_PAYERS, seedExecutions } from "./fixtures";
import { fakeHex, newId, sha256Hex } from "./ids";
import { createActionRecord, publishAction } from "./records";
import { defaultScenario } from "./scenario";
import { MOCK_SCHEMA_VERSION, type AgentRecord, type ApprovalRecord, type ExecutionRecord, type MockWorld, type PresetName } from "./state";
import { pushTx, setAllowance, setBalance } from "./gate-core";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const FIRST_BLOCK = 12_019_048;

export const EXTERNAL_DELEGATE_B: Address = toAddress("0x5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f7182");
export const CLAUDE_DELEGATE: Address = toAddress(fakeHex("preset:claude-code", 20));
export const RESEARCH_DELEGATE: Address = toAddress(fakeHex("preset:research", 20));

function baseWorld(preset: PresetName): MockWorld {
  return {
    schemaVersion: MOCK_SCHEMA_VERSION,
    preset,
    epoch: 0,
    wallet: { connected: false, chainId: CHAIN.id, activeAccount: ACCOUNT_A },
    session: { address: null },
    sessions: {},
    authNonces: {},
    actions: [],
    versions: [],
    integrations: {},
    agents: [],
    approvals: [],
    secrets: {},
    executions: [],
    challenges: [],
    grants: [],
    nonces: [],
    balances: {
      [ACCOUNT_A]: { QIE: "1000000000000000000", QUSDC: "2000000", WQIE: "0" },
      [ACCOUNT_B]: { QIE: "2500000000000000000", QUSDC: "5000000", WQIE: "0" },
    },
    allowances: {},
    txs: [],
    blockNumber: FIRST_BLOCK,
    counters: {},
    scenario: { ...defaultScenario },
  };
}

function priceCheckGraph(): ActionGraph {
  return {
    schemaVersion: 1,
    nodes: [
      {
        id: "trigger",
        type: "trigger",
        position: { x: 0, y: 120 },
        config: { inputs: [{ name: "pair", type: "string", required: true, description: "Trading pair" }] },
      },
      {
        id: "quote",
        type: "api_request",
        position: { x: 280, y: 120 },
        config: { method: "GET", url: "https://api.example.com/price", headers: {}, responseType: "json" },
      },
      {
        id: "respond",
        type: "respond",
        position: { x: 560, y: 120 },
        config: { fields: [{ name: "price", value: "{{quote.output.body.price}}" }] },
      },
    ],
    edges: [
      { id: "e1", source: "trigger", sourceHandle: "out", target: "quote", targetHandle: "in" },
      { id: "e2", source: "quote", sourceHandle: "out", target: "respond", targetHandle: "in" },
    ],
  };
}

function addPublishedAction(
  world: MockWorld,
  args: { name: string; description: string; graph: ActionGraph; nowMs: number; ageDays: number },
): Action {
  const createdMs = args.nowMs - args.ageDays * DAY_MS;
  const action = createActionRecord(world, {
    owner: ACCOUNT_A,
    name: args.name,
    description: args.description,
    slug: slugify(args.name),
    graph: args.graph,
    nowMs: createdMs,
  });
  publishAction(world, action, createdMs + 3_600_000);
  return action;
}

function connectIntegrations(world: MockWorld, nowMs: number): void {
  const connectedAt = new Date(nowMs - 2 * DAY_MS).toISOString();
  world.integrations[ACCOUNT_A] = {
    qie_wallet: { connectedAt },
    qusdc: { connectedAt },
    qiedex: { connectedAt },
    qie_id: { connectedAt },
    http_x402: { connectedAt },
  };
}

type AgentSeed = {
  label: string;
  delegate: Address;
  delegateMode: AgentRecord["delegateMode"];
  actionIds: string[];
  perTx: string;
  period: string;
  recipients: Address[];
  expiresInSeconds: number;
  active: boolean;
  keyPrefix: string | null;
  spent?: { amount: string; agoMs: number };
  revokedKey?: boolean;
};

function addAgent(world: MockWorld, nowMs: number, seed: AgentSeed): AgentRecord {
  const nowSeconds = Math.floor(nowMs / 1000);
  const expiresAt = nowSeconds + seed.expiresInSeconds;
  const record: AgentRecord = {
    id: newId(world, "agt"),
    ownerAddress: ACCOUNT_A,
    label: seed.label,
    delegateMode: seed.delegateMode,
    delegateAddress: seed.delegate,
    keyHash: seed.keyPrefix === null ? null : sha256Hex(`agei_live_seed_${seed.label}_never_shown`),
    keyPrefix: seed.keyPrefix,
    keyExpiresAt: null,
    keyRevokedAt: seed.revokedKey ? new Date(nowMs - 3 * HOUR_MS).toISOString() : null,
    allowedActionIds: seed.actionIds,
    grant: {
      token: TOKENS.QUSDC.address,
      perTxLimit: seed.perTx,
      periodLimit: seed.period,
      periodSeconds: 86_400,
      expiresAt,
      templates: ["transfer", "swap"],
      recipients: seed.recipients,
      recipientAllowlistOn: true,
      assetsOut: [TOKENS.WQIE.address],
      maxSlippageBps: 50,
    },
    chainStatus: seed.active ? "active" : "revoked",
    lastUsedAt: new Date(nowMs - 2 * HOUR_MS).toISOString(),
    createdAt: new Date(nowMs - 3 * DAY_MS).toISOString(),
  };
  world.agents.push(record);
  world.grants.push({
    owner: ACCOUNT_A,
    agent: seed.delegate,
    token: TOKENS.QUSDC.address,
    grant: {
      active: seed.active,
      expiresAt,
      perTxLimit: seed.perTx,
      periodLimit: seed.period,
      periodSeconds: 86_400,
      templates: 3,
      recipientAllowlistOn: true,
      maxSlippageBps: 50,
    },
    recipients: [...seed.recipients],
    assetsOut: [TOKENS.WQIE.address],
    window: seed.spent
      ? { startedAt: Math.floor((nowMs - seed.spent.agoMs) / 1000), spent: seed.spent.amount }
      : null,
  });
  return record;
}

type AgentRunSeed = {
  world: MockWorld;
  action: Action;
  agent: AgentRecord;
  startedMs: number;
  spec: ExecutionSpec;
  status: ExecutionStatus;
  nodeId: string;
  errorCode?: ErrorCode;
  approvalId?: string;
  input: Record<string, unknown>;
};

function addAgentRun(seed: AgentRunSeed): ExecutionRecord {
  const { world, action, agent, spec, status } = seed;
  const amount = spec.template === "transfer" ? spec.amountAtomic : spec.amountInAtomic;
  const executed = status === "succeeded";
  const nodeType = spec.template === "transfer" ? "qusdc_transfer" : "qiedex_swap";
  const trace: NodeRun[] = [
    {
      nodeId: "trigger",
      type: "trigger",
      status: "succeeded",
      startedAt: seed.startedMs,
      durationMs: 12,
      inputSummary: seed.input,
      outputSummary: seed.input,
    },
    {
      nodeId: seed.nodeId,
      type: nodeType,
      status: executed ? "succeeded" : status === "pending_approval" ? "pending" : "failed",
      startedAt: seed.startedMs + 12,
      durationMs: 410,
      inputSummary: seed.input,
      outputSummary: executed ? { status: "executed" } : { message: specTitle(spec) },
      ...(seed.errorCode ? { error: { code: seed.errorCode, message: "The step was refused." } } : {}),
    },
  ];
  if (executed) {
    trace.push({
      nodeId: "respond",
      type: "respond",
      status: "succeeded",
      startedAt: seed.startedMs + 422,
      durationMs: 9,
      inputSummary: null,
      outputSummary: { status: "executed" },
    });
  }
  let txHash: ExecutionRecord["txHash"] = null;
  if (executed) {
    txHash = pushTx(world, {
      kind: "execute",
      from: MOCK_RELAYER,
      to: MOCK_GATE.address,
      data: "0x",
      status: "success",
      summary: spec.template === "swap" ? "Gate swap" : "Gate transfer",
      confirmAt: seed.startedMs,
    }).hash;
  }
  const record: ExecutionRecord = {
    id: newId(world, "exe"),
    actionId: action.id,
    actionName: action.name,
    startedAt: new Date(seed.startedMs).toISOString(),
    durationMs: trace.reduce((total, run) => total + run.durationMs, 0),
    status,
    caller: "mcp",
    paid: false,
    amountAtomic: amount.toString(),
    payer: null,
    txHash,
    errorCode: seed.errorCode ?? null,
    nodeTypes: [...new Set(trace.map((run) => run.type))],
    agentId: agent.id,
    agentLabel: agent.label,
    via: executed ? "gate" : null,
    approvalId: seed.approvalId ?? null,
    summary: specTitle(spec),
    input: seed.input,
    output: executed ? { status: "executed", transaction: txHash } : null,
    trace,
    payment: null,
    ownerAddress: ACCOUNT_A,
    resourceId: null,
  };
  world.executions.push(record);
  world.executions.sort((left, right) => Date.parse(right.startedAt) - Date.parse(left.startedAt));
  return record;
}

function addPendingApproval(
  world: MockWorld,
  args: { action: Action; agent: AgentRecord; nowMs: number; spec: Extract<ExecutionSpec, { template: "transfer" }>; ageMs: number },
): ApprovalRecord {
  const createdMs = args.nowMs - args.ageMs;
  const execution = addAgentRun({
    world,
    action: args.action,
    agent: args.agent,
    startedMs: createdMs,
    spec: args.spec,
    status: "pending_approval",
    nodeId: "pay",
    input: { to: args.spec.recipient, amount: "0.20" },
  });
  const record: ApprovalRecord = {
    id: newId(world, "apr"),
    agentId: args.agent.id,
    agentLabel: args.agent.label,
    actionId: args.action.id,
    actionName: args.action.name,
    executionId: execution.id,
    template: "transfer",
    reason: "over_limit_per_tx",
    summary: {
      title: specTitle(args.spec),
      lines: [
        { label: "Agent", value: args.agent.label },
        { label: "Action", value: args.action.name },
        { label: "Amount", value: "0.20 QUSDC" },
        { label: "To", value: "0x91AF…3C0D" },
        { label: "Why you are asked", value: "Above the per-call cap of 0.05 QUSDC" },
      ],
    },
    token: TOKENS.QUSDC.address,
    amountAtomic: args.spec.amountAtomic.toString(),
    recipient: args.spec.recipient,
    assetOut: null,
    minOutAtomic: null,
    status: "pending",
    errorCode: null,
    txHash: null,
    via: null,
    createdAt: new Date(createdMs).toISOString(),
    expiresAt: new Date(createdMs + APPROVAL_TTL_SECONDS * 1000).toISOString(),
    decidedAt: null,
    perTxLimitAtomic: args.agent.grant.perTxLimit,
    remainingInWindowAtomic: "80000",
    ownerAddress: ACCOUNT_A,
    nodeId: "pay",
    nonce: fakeHex(`seed-nonce:${args.agent.id}`, 32),
    resourceId: fakeHex(`seed-resource:${execution.id}`, 32),
    validAfter: null,
    validBefore: null,
    signature: null,
  };
  execution.approvalId = record.id;
  world.approvals.push(record);
  return record;
}

function transfer(amountAtomic: bigint, recipient: Address = INVOICE_RECIPIENT): ExecutionSpec {
  return { template: "transfer", token: TOKENS.QUSDC.address, recipient, amountAtomic };
}

function swap(amountInAtomic: bigint, minOutAtomic: bigint): ExecutionSpec {
  return { template: "swap", token: TOKENS.QUSDC.address, assetOut: TOKENS.WQIE.address, amountInAtomic, minOutAtomic };
}

function seedDemo(world: MockWorld, nowMs: number): { payInvoice: Action; swapToQie: Action; treasury: AgentRecord } {
  connectIntegrations(world, nowMs);
  setAllowance(world, ACCOUNT_A, TOKENS.QUSDC.address, MOCK_GATE.address, 500_000n);
  setBalance(world, ACCOUNT_A, "WQIE", 312_085_344_288_148_201n);
  const payInvoice = addPublishedAction(world, {
    name: "Pay invoice",
    description: "Sends QUSDC to a recipient from your wallet, inside the agent's limits.",
    graph: payInvoiceGraph(),
    nowMs,
    ageDays: 3,
  });
  const swapToQie = addPublishedAction(world, {
    name: "Swap to QIE",
    description: "Swaps QUSDC for WQIE on QIEDEX, inside the agent's limits.",
    graph: swapToQieGraph(),
    nowMs,
    ageDays: 3,
  });
  const treasury = addAgent(world, nowMs, {
    label: "Treasury bot",
    delegate: TREASURY_DELEGATE,
    delegateMode: "managed",
    actionIds: [payInvoice.id, swapToQie.id],
    perTx: "50000",
    period: "100000",
    recipients: [INVOICE_RECIPIENT],
    expiresInSeconds: 7 * 86_400,
    active: true,
    keyPrefix: "agei_live_tr01",
    spent: { amount: "20000", agoMs: HOUR_MS },
  });
  addAgentRun({
    world,
    action: payInvoice,
    agent: treasury,
    startedMs: nowMs - 30 * HOUR_MS,
    spec: transfer(30_000n),
    status: "succeeded",
    nodeId: "pay",
    input: { to: INVOICE_RECIPIENT, amount: "0.03" },
  });
  addAgentRun({
    world,
    action: swapToQie,
    agent: treasury,
    startedMs: nowMs - 28 * HOUR_MS,
    spec: swap(50_000n, 311_000_000_000_000_000n),
    status: "succeeded",
    nodeId: "swap",
    input: { amount: "0.05" },
  });
  addAgentRun({
    world,
    action: payInvoice,
    agent: treasury,
    startedMs: nowMs - 26 * HOUR_MS,
    spec: transfer(30_000n, toAddress("0x3b7e1c9a5d2f4e6a8c0b1d3f5a7c9e2b4d6f8a1c")),
    status: "rejected",
    errorCode: "payee_not_allowed",
    nodeId: "pay",
    input: { to: "0x3b7e1c9a5d2f4e6a8c0b1d3f5a7c9e2b4d6f8a1c", amount: "0.03" },
  });
  addAgentRun({
    world,
    action: payInvoice,
    agent: treasury,
    startedMs: nowMs - HOUR_MS,
    spec: transfer(20_000n),
    status: "succeeded",
    nodeId: "pay",
    input: { to: INVOICE_RECIPIENT, amount: "0.02" },
  });
  addPendingApproval(world, {
    action: payInvoice,
    agent: treasury,
    nowMs,
    spec: { template: "transfer", token: TOKENS.QUSDC.address, recipient: INVOICE_RECIPIENT, amountAtomic: 200_000n },
    ageMs: 12 * 60_000,
  });
  return { payInvoice, swapToQie, treasury };
}

function seedBusy(world: MockWorld, nowMs: number, demo: { payInvoice: Action; swapToQie: Action }): void {
  const insight = addPublishedAction(world, {
    name: "Wallet Insight",
    description: "Reads the QIE, QUSDC and WQIE balances of a wallet and says whether it holds QUSDC.",
    graph: walletInsightGraph(),
    nowMs,
    ageDays: 32,
  });
  seedExecutions({
    world,
    action: insight,
    count: 34,
    spreadDays: 30,
    seed: 11,
    nowMs,
    paidAmountAtomic: "10000",
    payers: SEED_PAYERS,
  });
  const resolver = addPublishedAction(world, {
    name: "QIE Name Resolver",
    description: "Resolves a .qie name to an address and returns whether it is registered.",
    graph: qieNameResolverGraph(),
    nowMs,
    ageDays: 28,
  });
  seedExecutions({
    world,
    action: resolver,
    count: 18,
    spreadDays: 28,
    seed: 23,
    nowMs,
    paidAmountAtomic: null,
    payers: [],
  });
  const price = addPublishedAction(world, {
    name: "Token Price Check",
    description: "Returns the latest QUSDC to WQIE price from a public API.",
    graph: priceCheckGraph(),
    nowMs,
    ageDays: 20,
  });
  price.status = "paused";
  seedExecutions({
    world,
    action: price,
    count: 8,
    spreadDays: 20,
    seed: 37,
    nowMs,
    paidAmountAtomic: null,
    payers: [],
  });
  const claude = addAgent(world, nowMs, {
    label: "Claude Code",
    delegate: CLAUDE_DELEGATE,
    delegateMode: "managed",
    actionIds: [demo.payInvoice.id],
    perTx: "20000",
    period: "60000",
    recipients: [INVOICE_RECIPIENT],
    expiresInSeconds: 2 * 86_400,
    active: true,
    keyPrefix: "agei_live_cc02",
  });
  const research = addAgent(world, nowMs, {
    label: "Research agent",
    delegate: RESEARCH_DELEGATE,
    delegateMode: "external",
    actionIds: [demo.swapToQie.id],
    perTx: "30000",
    period: "90000",
    recipients: [],
    expiresInSeconds: 86_400,
    active: false,
    keyPrefix: null,
  });
  addAgentRun({
    world,
    action: demo.payInvoice,
    agent: claude,
    startedMs: nowMs - 5 * HOUR_MS,
    spec: transfer(15_000n),
    status: "succeeded",
    nodeId: "pay",
    input: { to: INVOICE_RECIPIENT, amount: "0.015" },
  });
  addAgentRun({
    world,
    action: demo.swapToQie,
    agent: research,
    startedMs: nowMs - 9 * HOUR_MS,
    spec: swap(30_000n, 186_000_000_000_000_000n),
    status: "rejected",
    errorCode: "policy_revoked",
    nodeId: "swap",
    input: { amount: "0.03" },
  });
  world.grants.push({
    owner: ACCOUNT_B,
    agent: EXTERNAL_DELEGATE_B,
    token: TOKENS.QUSDC.address,
    grant: {
      active: true,
      expiresAt: Math.floor(nowMs / 1000) + 86_400,
      perTxLimit: "20000",
      periodLimit: "50000",
      periodSeconds: 86_400,
      templates: 1,
      recipientAllowlistOn: true,
      maxSlippageBps: 50,
    },
    recipients: [ACCOUNT_A],
    assetsOut: [],
    window: null,
  });
  setAllowance(world, ACCOUNT_B, TOKENS.QUSDC.address, MOCK_GATE.address, 500_000n);
}

export function createWorld(preset: PresetName, nowMs: number = Date.now()): MockWorld {
  const world = baseWorld(preset);
  if (preset === "fresh") {
    return world;
  }
  const demo = seedDemo(world, nowMs);
  if (preset === "busy") {
    seedBusy(world, nowMs, demo);
  }
  return world;
}
