import { describe, expect, it } from "vitest";
import {
  type ActionGraph,
  type Address,
  type ConditionOperator,
  type TraceEvent,
  qieNameResolverGraph,
  toAddress,
  walletInsightGraph,
} from "@/lib/contracts";
import { ACCOUNT_A } from "./accounts";
import { type ChargeRequest, type EngineDeps, evaluateCondition, isBlockedHost, mockExecute, type PaymentOutcome } from "./engine";
import { createWorld } from "./presets";

const SAMPLE = toAddress("0x00000000000000000000000000000000000000a1");
const ZERO_BALANCE = toAddress("0x00000000000000000000000000000000000000b0");

function depsWith(overrides: Partial<EngineDeps> = {}): EngineDeps {
  const world = createWorld("fresh");
  return {
    world: () => world,
    now: () => Date.now(),
    pause: async () => undefined,
    fault: () => ({ code: "none", nodeType: "any" }),
    rpcUp: () => true,
    charge: async () => ({ kind: "failed", code: "internal_error", message: "unexpected charge" }),
    ...overrides,
  };
}

async function run(
  graph: ActionGraph,
  input: unknown,
  options: { mode?: "dry_run" | "paid"; deps?: Partial<EngineDeps>; approvals?: Record<string, `0x${string}`> } = {},
) {
  const events: TraceEvent[] = [];
  const result = await mockExecute(
    graph,
    input,
    { mode: options.mode ?? "dry_run", ownerAddress: ACCOUNT_A, approvals: options.approvals, deps: depsWith(options.deps) },
    (event) => events.push(event),
  );
  return { result, events };
}

function withNode(graph: ActionGraph, id: string, config: Record<string, unknown>): ActionGraph {
  const copy = structuredClone(graph);
  const found = copy.nodes.find((node) => node.id === id);
  if (!found) {
    throw new Error(`no node ${id}`);
  }
  found.config = config;
  return copy;
}

describe("mockExecute: Wallet Insight dry run", () => {
  it("walks the nodes in order and simulates the payment", async () => {
    const { result, events } = await run(walletInsightGraph(), { address: SAMPLE });
    expect(result.status).toBe("succeeded");
    expect(result.trace.map((run) => `${run.nodeId}:${run.status}`)).toEqual([
      "trigger:succeeded",
      "payment:succeeded",
      "wallet:succeeded",
      "check:succeeded",
      "respond_yes:succeeded",
      "respond_no:skipped",
    ]);
    const payment = result.trace.find((entry) => entry.nodeId === "payment");
    expect(payment?.simulated).toBe(true);
    expect(JSON.stringify(payment?.outputSummary)).toContain("Would charge 0.010000 QUSDC");
    expect(events.at(-1)?.type).toBe("done");
    expect(events.filter((event) => event.type === "node_started")).toHaveLength(5);
  });

  it("fills the Respond output from templates", async () => {
    const { result } = await run(walletInsightGraph(), { address: SAMPLE });
    expect(result.output).toMatchObject({ address: SAMPLE, verdict: "Active wallet: holds QUSDC" });
    expect((result.output as { qusdc: string }).qusdc).toMatch(/^\d+\.\d{6}$/);
  });

  it("takes the false branch for an address ending in 0 and skips the other Respond", async () => {
    const { result } = await run(walletInsightGraph(), { address: ZERO_BALANCE });
    expect(result.output).toMatchObject({ verdict: "No QUSDC found in this wallet", qusdc: "0.000000" });
    expect(result.trace.find((entry) => entry.nodeId === "respond_yes")?.status).toBe("skipped");
    expect(result.trace.find((entry) => entry.nodeId === "respond_no")?.status).toBe("succeeded");
  });

  it("does not emit a start event for skipped nodes", async () => {
    const { events } = await run(walletInsightGraph(), { address: ZERO_BALANCE });
    const started = events.filter((event) => event.type === "node_started").map((event) => event.nodeId);
    expect(started).not.toContain("respond_yes");
  });

  it("rejects a missing or malformed trigger input at the trigger node", async () => {
    const missing = await run(walletInsightGraph(), {});
    expect(missing.result.error).toMatchObject({ code: "validation_failed", nodeId: "trigger" });
    const malformed = await run(walletInsightGraph(), { address: "0x12" });
    expect(malformed.result.error?.code).toBe("validation_failed");
    expect(malformed.result.trace).toHaveLength(1);
  });
});

describe("mockExecute: validation and budget", () => {
  it("returns graph_invalid before running anything", async () => {
    const graph = structuredClone(walletInsightGraph());
    graph.nodes = graph.nodes.filter((node) => node.type !== "respond");
    graph.edges = graph.edges.filter((edge) => !edge.target.startsWith("respond"));
    const { result, events } = await run(graph, { address: SAMPLE });
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("graph_invalid");
    expect(result.trace).toEqual([]);
    expect(events).toHaveLength(1);
  });

  it("stops a graph with more than eight nodes with run_budget_exceeded", async () => {
    const graph = structuredClone(qieNameResolverGraph());
    let previous = "balances";
    const respondEdge = graph.edges.find((edge) => edge.target === "respond");
    graph.edges = graph.edges.filter((edge) => edge !== respondEdge);
    for (let index = 0; index < 5; index += 1) {
      const id = `extra${index}`;
      graph.nodes.push({ id, type: "qie_id", position: { x: 0, y: 0 }, config: { name: "alice.qie" } });
      graph.edges.push({ id: `x${index}`, source: previous, sourceHandle: "out", target: id, targetHandle: "in" });
      previous = id;
    }
    graph.edges.push({ id: "last", source: previous, sourceHandle: "out", target: "respond", targetHandle: "in" });
    expect(graph.nodes.length).toBeGreaterThan(8);
    const { result } = await run(graph, { name: "alice.qie" });
    expect(result.error?.code).toBe("run_budget_exceeded");
  });

  it("runs the free QIE Name Resolver", async () => {
    const { result } = await run(qieNameResolverGraph(), { name: "alice.qie" });
    expect(result.status).toBe("succeeded");
    expect(result.output).toMatchObject({ name: "alice.qie", address: ACCOUNT_A, registered: true });
    const unknown = await run(qieNameResolverGraph(), { name: "nobody.qie" });
    expect((unknown.result.output as { registered: boolean }).registered).toBe(false);
  });
});

describe("mockExecute: node behaviours", () => {
  const apiGraph = (url: string, headers: Record<string, string> = {}): ActionGraph => ({
    schemaVersion: 1,
    nodes: [
      { id: "trigger", type: "trigger", position: { x: 0, y: 0 }, config: { inputs: [] } },
      { id: "call", type: "api_request", position: { x: 0, y: 0 }, config: { method: "GET", url, headers, responseType: "json" } },
      { id: "respond", type: "respond", position: { x: 0, y: 0 }, config: { fields: [{ name: "status", value: "{{call.output.status}}" }] } },
    ],
    edges: [
      { id: "a", source: "trigger", sourceHandle: "out", target: "call", targetHandle: "in" },
      { id: "b", source: "call", sourceHandle: "out", target: "respond", targetHandle: "in" },
    ],
  });

  it("returns fixture JSON for the known hosts", async () => {
    const { result } = await run(apiGraph("https://api.example.com/items"), {});
    expect(result.status).toBe("succeeded");
    expect(result.output).toEqual({ status: 200 });
  });

  it("fails hosts ending in .fail with upstream_http_error", async () => {
    const { result } = await run(apiGraph("https://broken.fail/x"), {});
    expect(result.error).toMatchObject({ code: "upstream_http_error", nodeId: "call" });
  });

  it("blocks private addresses, localhost and plain http", async () => {
    for (const url of ["https://127.0.0.1/x", "https://10.1.2.3/x", "https://192.168.0.5/", "https://localhost/x", "http://api.example.com/x"]) {
      const { result } = await run(apiGraph(url), {});
      expect(result.error?.code, url).toBe("ssrf_blocked");
    }
    expect(isBlockedHost("172.20.0.1")).toBe(true);
    expect(isBlockedHost("172.32.0.1")).toBe(false);
    expect(isBlockedHost("api.example.com")).toBe(false);
  });

  it("reports secret_missing for an undefined secret and redacts defined ones", async () => {
    const missing = await run(apiGraph("https://api.example.com/x", { Authorization: "Bearer {{secret.API_KEY}}" }), {});
    expect(missing.result.error?.code).toBe("secret_missing");
    const world = createWorld("fresh");
    world.secrets[ACCOUNT_A] = { API_KEY: { value: "top-secret-value", createdAt: new Date().toISOString() } };
    const defined = await run(apiGraph("https://api.example.com/x", { Authorization: "Bearer {{secret.API_KEY}}" }), {}, { deps: { world: () => world } });
    expect(defined.result.status).toBe("succeeded");
    const serialised = JSON.stringify(defined.events);
    expect(serialised).not.toContain("top-secret-value");
    expect(serialised).toContain("«secret:API_KEY»");
  });

  it("reports rpc_unavailable when the RPC is down", async () => {
    const { result } = await run(walletInsightGraph(), { address: SAMPLE }, { deps: { rpcUp: () => false } });
    expect(result.error).toMatchObject({ code: "rpc_unavailable", nodeId: "wallet" });
  });

  it("knows only the QIE MCP server and its six tools", async () => {
    const graph = withNode(qieNameResolverGraph(), "balances", { url: "https://other.example/mcp", tool: "qie_get_balances", arguments: {} });
    const wrongServer = await run(graph, { name: "alice.qie" });
    expect(wrongServer.result.error?.code).toBe("upstream_mcp_error");
    const wrongTool = await run(
      withNode(qieNameResolverGraph(), "balances", { url: "https://mcp.qie.digital/mcp", tool: "nope", arguments: {} }),
      { name: "alice.qie" },
    );
    expect(wrongTool.result.error?.code).toBe("upstream_mcp_error");
  });

  it("marks a token transfer as an approval-required simulated step and completes it once approved", async () => {
    const graph: ActionGraph = {
      schemaVersion: 1,
      nodes: [
        { id: "trigger", type: "trigger", position: { x: 0, y: 0 }, config: { inputs: [] } },
        { id: "send", type: "token_transfer", position: { x: 0, y: 0 }, config: { token: "QUSDC", to: SAMPLE, amount: "1.5" } },
        { id: "respond", type: "respond", position: { x: 0, y: 0 }, config: { fields: [{ name: "tx", value: "{{send.output.transaction}}" }] } },
      ],
      edges: [
        { id: "a", source: "trigger", sourceHandle: "out", target: "send", targetHandle: "in" },
        { id: "b", source: "send", sourceHandle: "out", target: "respond", targetHandle: "in" },
      ],
    };
    const first = await run(graph, {});
    const sendRun = first.result.trace.find((entry) => entry.nodeId === "send");
    expect(sendRun?.simulated).toBe(true);
    expect(JSON.stringify(sendRun?.outputSummary)).toContain("Would transfer 1.500000 QUSDC");
    const hash = `0x${"cd".repeat(32)}` as const;
    const second = await run(graph, {}, { approvals: { send: hash } });
    expect(second.result.trace.find((entry) => entry.nodeId === "send")?.simulated).toBeUndefined();
    expect(second.result.output).toEqual({ tx: hash });
  });

  it("flags thin liquidity on large quotes", async () => {
    const graph = (amountIn: string): ActionGraph => ({
      schemaVersion: 1,
      nodes: [
        { id: "trigger", type: "trigger", position: { x: 0, y: 0 }, config: { inputs: [] } },
        { id: "quote", type: "dex_swap_quote", position: { x: 0, y: 0 }, config: { tokenIn: "QUSDC", tokenOut: "WQIE", amountIn, slippageBps: 50 } },
        { id: "respond", type: "respond", position: { x: 0, y: 0 }, config: { fields: [{ name: "thin", value: "{{quote.output.thinLiquidity}}" }] } },
      ],
      edges: [
        { id: "a", source: "trigger", sourceHandle: "out", target: "quote", targetHandle: "in" },
        { id: "b", source: "quote", sourceHandle: "out", target: "respond", targetHandle: "in" },
      ],
    });
    expect((await run(graph("2"), {})).result.output).toEqual({ thin: false });
    expect((await run(graph("6"), {})).result.output).toEqual({ thin: true });
  });
});

describe("evaluateCondition", () => {
  const cases: [ConditionOperator, string | undefined, string | undefined, boolean][] = [
    ["eq", "5", "5.0", true],
    ["eq", "abc", "abd", false],
    ["neq", "a", "b", true],
    ["gt", "10", "9", true],
    ["gt", "0", "0", false],
    ["gte", "0", "0", true],
    ["lt", "1", "2", true],
    ["lte", "2", "2", true],
    ["lte", "3", "2", false],
    ["contains", "hello world", "lo w", true],
    ["contains", "hello", "xyz", false],
    ["exists", "0", undefined, true],
    ["exists", "", undefined, false],
    ["exists", undefined, undefined, false],
    ["gt", "100000000000000000000", "99999999999999999999", true],
  ];

  it.each(cases)("%s(%s, %s) is %s", (operator, left, right, expected) => {
    expect(evaluateCondition(operator, left, right)).toBe(expected);
  });
});

describe("mockExecute: forced faults", () => {
  it("fails the first node of the chosen type with the forced code", async () => {
    const { result } = await run(walletInsightGraph(), { address: SAMPLE }, {
      deps: { fault: () => ({ code: "upstream_http_error", nodeType: "qie_wallet" }) },
    });
    expect(result.error).toMatchObject({ code: "upstream_http_error", nodeId: "wallet" });
    expect(result.trace.map((entry) => entry.nodeId)).toEqual(["trigger", "payment", "wallet"]);
  });

  it("targets the first working node for the any option", async () => {
    const { result } = await run(walletInsightGraph(), { address: SAMPLE }, {
      deps: { fault: () => ({ code: "node_timeout", nodeType: "any" }) },
    });
    expect(result.error).toMatchObject({ code: "node_timeout", nodeId: "payment" });
  });
});

describe("mockExecute: paid runs", () => {
  const owner: Address = ACCOUNT_A;
  const requirements = {
    scheme: "exact",
    network: "eip155:1990",
    asset: "0x3f43da82ec9a4f5285f10faf1f26eca7319e5da5",
    amount: "10000",
    payTo: owner,
    maxTimeoutSeconds: 120,
    extra: {
      assetTransferMethod: "qie-gate",
      gate: "0x6a1e0c4b8d2f5a7391c4e6b8d0f2a4c6e8b0d2f4",
      name: "QieAgentGate",
      version: "1",
      resourceId: `0x${"aa".repeat(32)}`,
    },
  } as const;

  it("stops at the payment node when the caller has not paid and starts nothing after it", async () => {
    const charged: ChargeRequest[] = [];
    const { result, events } = await run(walletInsightGraph(), { address: SAMPLE }, {
      mode: "paid",
      deps: {
        charge: async (request) => {
          charged.push(request);
          return { kind: "needs_payment", requirements };
        },
      },
    });
    expect(result.status).toBe("payment_required");
    expect(result.requirements?.extra.resourceId).toBe(requirements.extra.resourceId);
    expect(charged).toEqual([{ nodeId: "payment", amountAtomic: "10000", payTo: owner }]);
    const started = events.filter((event) => event.type === "node_started").map((event) => event.nodeId);
    expect(started).toEqual(["trigger", "payment"]);
  });

  it.each<[string, PaymentOutcome, string]>([
    ["pending", { kind: "pending", transaction: `0x${"ee".repeat(32)}` }, "settlement_pending"],
    ["failed", { kind: "failed", code: "over_limit_period", message: "limit" }, "over_limit_period"],
  ])("never starts a node after a %s payment", async (_label, outcome, code) => {
    const { result } = await run(walletInsightGraph(), { address: SAMPLE }, {
      mode: "paid",
      deps: { charge: async () => outcome },
    });
    expect(result.error?.code).toBe(code);
    expect(result.trace.map((entry) => entry.nodeId)).toEqual(["trigger", "payment"]);
    expect(result.trace.some((entry) => entry.nodeId === "wallet")).toBe(false);
  });

  it("runs every node after a settled payment and reports the settlement", async () => {
    const transaction = `0x${"12".repeat(32)}` as const;
    const { result } = await run(walletInsightGraph(), { address: SAMPLE }, {
      mode: "paid",
      deps: {
        charge: async () => ({
          kind: "settled",
          payer: owner,
          response: { success: true, transaction, network: "eip155:1990", payer: owner, amount: "10000" },
        }),
      },
    });
    expect(result.status).toBe("succeeded");
    expect(result.payment).toMatchObject({ success: true, transaction });
    expect(result.trace.find((entry) => entry.nodeId === "payment")?.simulated).toBeUndefined();
  });
});
