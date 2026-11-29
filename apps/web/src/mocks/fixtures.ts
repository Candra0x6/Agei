import {
  type Action,
  type ActionGraph,
  type Address,
  type ErrorCode,
  type ExecutionStatus,
  formatQie,
  formatQusdc,
  type Hex,
  isAddress,
  MOCK_GATE,
  MOCK_RELAYER,
  type NodeRun,
  topologicalOrder,
  TOKENS,
  toAddress,
  CHAIN,
} from "@/lib/contracts";
import { ACCOUNT_A, ACCOUNT_B } from "./accounts";
import { fakeHex, newId, nextCounter } from "./ids";
import type { ExecutionRecord, MockWorld } from "./state";

const DAY_MS = 86_400_000;

export const QIE_NAMES: Record<string, Address> = {
  "qie.qie": toAddress("0x172083f7f31f82e4b57ba8acf9822c72bb35b174"),
  "test.qie": toAddress("0x2220541bc5506e01be95bdc82297fbf061df132a"),
  "alice.qie": ACCOUNT_A,
  "wallet.qie": toAddress("0x00000000000000000000000000000000000000a1"),
};

export function resolveQieName(name: string): Address | null {
  return QIE_NAMES[name.trim().toLowerCase()] ?? null;
}

export function reverseLookup(address: string): string | null {
  const lowered = address.toLowerCase();
  return Object.entries(QIE_NAMES).find(([, candidate]) => candidate === lowered)?.[0] ?? null;
}

export type DerivedBalances = { QIE: bigint; QUSDC: bigint; WQIE: bigint };

export function balancesFor(world: MockWorld, address: string): DerivedBalances {
  if (!isAddress(address)) {
    return { QIE: 0n, QUSDC: 0n, WQIE: 0n };
  }
  const known = world.balances[address.toLowerCase()];
  if (known) {
    return { QIE: BigInt(known.QIE), QUSDC: BigInt(known.QUSDC), WQIE: BigInt(known.WQIE) };
  }
  const seed = Number.parseInt(address.slice(-4), 16);
  const endsInZero = address.toLowerCase().endsWith("0");
  return {
    QIE: BigInt(((seed % 50) + 1) * 100_000_000_000_000_000),
    QUSDC: endsInZero ? 0n : BigInt(1_000_000 + (seed % 40) * 250_000),
    WQIE: seed % 7 === 0 ? 0n : BigInt((seed % 9) * 1_000_000_000_000_000_000),
  };
}

export const MCP_FIXTURE_URL = "https://mcp.qie.digital/mcp";

export function apiFixture(url: URL): unknown {
  if (url.hostname === "mcp.qie.digital") {
    return { network: CHAIN.name, chainId: CHAIN.id, blockTime: "3.6s", source: "mock" };
  }
  if (url.pathname.includes("price")) {
    return { pair: "QUSDC/WQIE", price: "0.55", source: "mock" };
  }
  return { ok: true, path: url.pathname, items: [{ id: 1, name: "alpha" }, { id: 2, name: "beta" }], source: "mock" };
}

export function mcpFixture(world: MockWorld, tool: string, args: Record<string, unknown>): unknown {
  switch (tool) {
    case "qie_get_balances": {
      const address = typeof args.address === "string" ? args.address : "";
      const balances = balancesFor(world, address);
      return {
        address,
        balances: { QIE: formatQie(balances.QIE), QUSDC: formatQusdc(balances.QUSDC) },
        source: "mock",
      };
    }
    case "qie_resolve_name": {
      const name = typeof args.name === "string" ? args.name : "";
      return { name, address: resolveQieName(name), source: "mock" };
    }
    case "qie_reverse_lookup": {
      const address = typeof args.address === "string" ? args.address : "";
      return { address, name: reverseLookup(address), source: "mock" };
    }
    case "qie_get_tx_status": {
      const hash = typeof args.hash === "string" ? args.hash : "";
      return { hash, status: "success", blockNumber: world.blockNumber, source: "mock" };
    }
    case "qie_list_tokens":
      return {
        tokens: [
          { symbol: "QUSDC", address: TOKENS.QUSDC.address, decimals: 6 },
          { symbol: "WQIE", address: TOKENS.WQIE.address, decimals: 18 },
        ],
        source: "mock",
      };
    default:
      return { chainId: CHAIN.id, name: CHAIN.name, blockNumber: world.blockNumber, source: "mock" };
  }
}

function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

type SyntheticTraceArgs = {
  graph: ActionGraph;
  startedAt: number;
  yes: boolean;
  failAt?: { nodeId: string; code: ErrorCode };
  random: () => number;
  address: string;
};

function syntheticTrace(args: SyntheticTraceArgs): NodeRun[] {
  const runs: NodeRun[] = [];
  const active = new Set<string>(args.graph.nodes.filter((node) => node.type === "trigger").map((node) => node.id));
  let cursor = args.startedAt;
  const orderIds = topologicalOrder(args.graph) ?? args.graph.nodes.map((node) => node.id);
  const ordered = orderIds.flatMap((id) => args.graph.nodes.filter((node) => node.id === id));
  let failed = false;
  for (const node of ordered) {
    if (failed) {
      break;
    }
    if (!active.has(node.id)) {
      runs.push({
        nodeId: node.id,
        type: node.type,
        status: "skipped",
        startedAt: cursor,
        durationMs: 0,
        inputSummary: null,
        outputSummary: null,
      });
      continue;
    }
    const durationMs = 18 + Math.round(args.random() * 380);
    const isFailure = args.failAt?.nodeId === node.id;
    runs.push({
      nodeId: node.id,
      type: node.type,
      status: isFailure ? "failed" : "succeeded",
      startedAt: cursor,
      durationMs,
      inputSummary: { address: args.address },
      outputSummary: isFailure ? null : { ok: true },
      error: isFailure && args.failAt ? { code: args.failAt.code, message: "The step failed." } : undefined,
    });
    cursor += durationMs;
    if (isFailure) {
      failed = true;
      break;
    }
    for (const edge of args.graph.edges) {
      if (edge.source !== node.id) {
        continue;
      }
      if (node.type === "condition") {
        const handle = edge.sourceHandle ?? "true";
        if ((handle === "true") === args.yes) {
          active.add(edge.target);
        }
      } else {
        active.add(edge.target);
      }
    }
  }
  return runs;
}

export type SeedExecutionsArgs = {
  world: MockWorld;
  action: Action;
  count: number;
  spreadDays: number;
  seed: number;
  nowMs: number;
  paidAmountAtomic: string | null;
  payers: Address[];
};

export function seedExecutions(args: SeedExecutionsArgs): void {
  const { world, action, nowMs } = args;
  const random = lcg(args.seed);
  const graph = action.draftGraph;
  const nodeTypes = [...new Set(graph.nodes.map((node) => node.type))];
  const rows: ExecutionRecord[] = [];
  for (let index = 0; index < args.count; index += 1) {
    const offset = (args.spreadDays * DAY_MS * (index + random() * 0.8)) / args.count;
    const startedMs = Math.round(nowMs - offset - 60_000);
    const roll = random();
    const callerRoll = random();
    const caller: ExecutionRecord["caller"] = callerRoll < 0.1 ? "test" : callerRoll < 0.8 ? "mcp" : "rest";
    const address = `0x${fakeHex(`addr:${args.seed}:${index}`, 20).slice(2)}` as Address;
    const paidCall = args.paidAmountAtomic !== null && caller !== "test";
    let status: ExecutionStatus = "succeeded";
    let failAt: SyntheticTraceArgs["failAt"];
    let errorCode: ExecutionRecord["errorCode"] = null;
    if (roll > 0.92) {
      status = "failed";
      const failingNode = graph.nodes.find((node) => node.type === "qie_wallet");
      if (failingNode) {
        failAt = { nodeId: failingNode.id, code: "rpc_unavailable" };
        errorCode = "rpc_unavailable";
      }
    } else if (roll > 0.84 && paidCall) {
      status = "failed";
      errorCode = "over_limit_period";
    }
    const yes = random() > 0.22;
    const payer = args.payers[index % Math.max(args.payers.length, 1)] ?? null;
    const settled = paidCall && status === "succeeded" && payer !== null;
    const trace =
      errorCode === "over_limit_period"
        ? []
        : syntheticTrace({ graph, startedAt: startedMs, yes, failAt, random, address });
    const durationMs = trace.reduce((total, run) => total + run.durationMs, 0) + 40;
    const resourceId = fakeHex(`seed-resource:${args.seed}:${index}`, 32);
    const txHash: Hex | null = settled ? fakeHex(`seed-tx:${args.seed}:${index}`, 32) : null;
    if (txHash && payer) {
      world.txs.push({
        hash: txHash,
        kind: "execute",
        from: MOCK_RELAYER,
        to: MOCK_GATE.address,
        data: "0x",
        status: "success",
        blockNumber: world.blockNumber - Math.round((nowMs - startedMs) / 3600),
        summary: "Gate pay",
        confirmAt: startedMs,
        willRevert: false,
        revertReason: null,
        label: null,
      });
    }
    nextCounter(world, "seed-exec");
    rows.push({
      id: newId(world, "exe"),
      actionId: action.id,
      actionName: action.name,
      startedAt: new Date(startedMs).toISOString(),
      durationMs,
      status,
      caller,
      paid: settled,
      amountAtomic: paidCall ? args.paidAmountAtomic : null,
      payer: paidCall ? payer : null,
      txHash,
      errorCode,
      nodeTypes,
      agentId: null,
      agentLabel: null,
      via: settled ? "gate" : null,
      approvalId: null,
      summary: null,
      input: graph.nodes.some((node) => node.type === "trigger" && Object.keys(node.config).length > 0)
        ? { address }
        : {},
      output:
        status !== "succeeded"
          ? null
          : action.slug === "wallet-insight"
            ? { address, verdict: yes ? "Active wallet: holds QUSDC" : "No QUSDC found in this wallet" }
            : { address, ok: true },
      trace,
      payment:
        paidCall && payer && args.paidAmountAtomic
          ? {
              status: settled ? "settled" : "failed",
              amountAtomic: args.paidAmountAtomic,
              payer,
              payTo: action.ownerAddress,
              txHash,
              resourceId,
              network: CHAIN.caip2,
              blockNumber: settled ? world.blockNumber : null,
            }
          : caller === "test" && args.paidAmountAtomic
            ? {
                status: "simulated",
                amountAtomic: args.paidAmountAtomic,
                payer: action.ownerAddress,
                payTo: action.ownerAddress,
                txHash: null,
                resourceId,
                network: CHAIN.caip2,
                blockNumber: null,
              }
            : null,
      ownerAddress: action.ownerAddress,
      resourceId: paidCall ? resourceId : null,
    });
  }
  world.executions.push(...rows);
  world.executions.sort((left, right) => Date.parse(right.startedAt) - Date.parse(left.startedAt));
}

export const SEED_PAYERS: Address[] = [
  ACCOUNT_B,
  toAddress("0x4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f71"),
  toAddress("0x5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f7182"),
];
