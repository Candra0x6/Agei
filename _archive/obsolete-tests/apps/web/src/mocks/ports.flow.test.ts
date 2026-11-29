import { beforeEach, describe, expect, it } from "vitest";
import {
  type Address,
  buildIntent,
  buildIntentTypedData,
  CHAIN,
  isPortError,
  MOCK_GATE,
  parseQusdc,
  PortError,
  type TraceEvent,
  TOKENS,
  walletInsightGraph,
} from "@/lib/contracts";
import type { Ports } from "@/lib/ports/types";
import { ACCOUNT_A, ACCOUNT_B } from "./accounts";
import { runAgent, type AgentLine } from "./agent";
import { createMockPorts } from "./create-mock-ports";
import { defaultScenario } from "./scenario";
import { getWorld, resetMock, setScenario, update } from "./store";
import { signPayment } from "./facilitator";
import { clock } from "./clock";

let ports: Ports;

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "no error";
  } catch (error) {
    return isPortError(error) ? error.code : "other";
  }
}

async function collect(iterable: AsyncIterable<TraceEvent>): Promise<TraceEvent[]> {
  const events: TraceEvent[] = [];
  for await (const event of iterable) {
    events.push(event);
  }
  return events;
}

async function signIn(account: Address) {
  update((world) => {
    world.wallet.activeAccount = account;
    world.wallet.connected = false;
  });
  await ports.wallet.connect();
  const { message } = await ports.api.auth.nonce(account);
  const signature = await ports.wallet.signMessage(message);
  await ports.api.auth.verify({ address: account, message, signature });
}

beforeEach(() => {
  resetMock("fresh");
  update((world) => {
    world.scenario = { ...defaultScenario, apiLatency: "instant", walletPrompt: "auto" };
  });
  ports = createMockPorts();
});

describe("wallet and session", () => {
  it("reports the install state, rejection and wrong network", async () => {
    setScenario({ walletProvider: "missing" });
    expect(ports.wallet.getState().status).toBe("no_provider");
    expect(await codeOf(ports.wallet.connect())).toBe("wallet_missing");
    setScenario({ walletProvider: "present", walletConnect: "reject" });
    expect(await codeOf(ports.wallet.connect())).toBe("wallet_rejected");
    setScenario({ walletConnect: "approve" });
    await ports.wallet.connect();
    expect(ports.wallet.getState()).toMatchObject({ status: "connected", address: ACCOUNT_A, chainId: CHAIN.id });
    update((world) => {
      world.wallet.chainId = 1;
    });
    expect(ports.wallet.getState().chainId).toBe(1);
    expect(await codeOf(ports.wallet.sendTransaction({ to: TOKENS.QUSDC.address, data: "0x", summary: { title: "x", lines: [] } }))).toBe("wrong_network");
    setScenario({ walletSwitchChain: "rejected" });
    expect(await codeOf(ports.wallet.switchChain())).toBe("wallet_rejected");
    setScenario({ walletSwitchChain: "works" });
    await ports.wallet.switchChain();
    expect(ports.wallet.getState().chainId).toBe(CHAIN.id);
  });

  it("notifies subscribers with a stable snapshot", async () => {
    const seen: string[] = [];
    const stop = ports.wallet.subscribe((state) => seen.push(state.status));
    expect(ports.wallet.getState()).toBe(ports.wallet.getState());
    await ports.wallet.connect();
    ports.wallet.disconnect();
    stop();
    expect(seen).toContain("connected");
    expect(seen.at(-1)).toBe("disconnected");
  });

  it("signs in with a verified message and signs out", async () => {
    expect(await ports.api.auth.session()).toBeNull();
    await signIn(ACCOUNT_A);
    expect(await ports.api.auth.session()).toEqual({ address: ACCOUNT_A });
    await ports.api.auth.logout();
    expect(await ports.api.auth.session()).toBeNull();
    expect(await codeOf(ports.api.actions.list())).toBe("unauthorized");
  });

  it("rejects a forged signature and an unsigned nonce", async () => {
    await ports.wallet.connect();
    const { message } = await ports.api.auth.nonce(ACCOUNT_A);
    expect(await codeOf(ports.api.auth.verify({ address: ACCOUNT_A, message, signature: `0x${"00".repeat(65)}` }))).toBe("unauthorized");
    expect(await ports.api.auth.session()).toBeNull();
  });

  it("drops the session when it expires", async () => {
    await signIn(ACCOUNT_A);
    update((world) => {
      const entry = world.sessions[ACCOUNT_A];
      if (entry) {
        entry.expiresAt = new Date(Date.now() - 1000).toISOString();
      }
    });
    expect(await codeOf(ports.api.actions.list())).toBe("unauthorized");
    expect(await ports.api.auth.session()).toBeNull();
  });
});

describe("publisher flow: build, test, publish, connect", () => {
  it("creates, validates slugs, autosaves with revisions and detects conflicts", async () => {
    await signIn(ACCOUNT_A);
    expect(await codeOf(ports.api.actions.create({ name: "  ", description: "" }))).toBe("validation_failed");
    const action = await ports.api.actions.create({ name: "Wallet Insight", description: "demo" });
    expect(action).toMatchObject({ slug: "wallet-insight", status: "draft", revision: 1 });
    expect(await codeOf(ports.api.actions.create({ name: "Wallet insight", description: "" }))).toBe("validation_failed");
    const saved = await ports.api.actions.saveDraft(action.id, { graph: walletInsightGraph(), baseRevision: 1 });
    expect(saved.revision).toBe(2);
    expect((await ports.api.actions.get(action.id)).draftGraph.nodes).toHaveLength(6);
    try {
      await ports.api.actions.saveDraft(action.id, { graph: walletInsightGraph(), baseRevision: 1 });
      expect.unreachable();
    } catch (error) {
      expect(isPortError(error) && error.status).toBe(409);
      expect(isPortError(error) && error.details).toEqual({ currentRevision: 2 });
    }
    setScenario({ draftSave: "conflict" });
    expect(await codeOf(ports.api.actions.saveDraft(action.id, { graph: walletInsightGraph(), baseRevision: 2 }))).toBe("validation_failed");
    expect(getWorld().scenario.draftSave).toBe("ok");
  });

  it("hides actions from other owners", async () => {
    await signIn(ACCOUNT_A);
    const action = await ports.api.actions.create({ name: "Private One", description: "" });
    await signIn(ACCOUNT_B);
    expect(await codeOf(ports.api.actions.get(action.id))).toBe("not_found");
    expect(await ports.api.actions.list()).toEqual([]);
  });

  it("streams a dry run, records it, then publishes and connects", async () => {
    await signIn(ACCOUNT_A);
    const action = await ports.api.actions.create({ name: "Wallet Insight", description: "demo" });
    await ports.api.actions.saveDraft(action.id, { graph: walletInsightGraph(), baseRevision: 1 });
    const events = await collect(
      ports.api.test(action.id, { input: { address: "0x00000000000000000000000000000000000000a1" }, mode: "dry_run" }),
    );
    expect(events.at(-1)?.type).toBe("done");
    expect(events.filter((event) => event.type === "node_finished")).toHaveLength(6);
    const page = await ports.api.executions.list({});
    expect(page.items[0]).toMatchObject({ caller: "test", status: "succeeded", paid: false });
    const detail = await ports.api.executions.get(page.items[0]?.id ?? "");
    expect(detail.payment?.status).toBe("simulated");

    setScenario({ testRun: "rate_limited" });
    expect(await codeOf(collect(ports.api.test(action.id, { input: {}, mode: "dry_run" })))).toBe("rate_limited");
    setScenario({ testRun: "ok" });

    expect(await codeOf(ports.api.connections.create(action.id, { label: "Claude" }))).toBe("action_not_published");
    setScenario({ publish: "fails" });
    expect(await codeOf(ports.api.publish.publish(action.id))).toBe("internal_error");
    setScenario({ publish: "graph_invalid" });
    expect(await codeOf(ports.api.publish.publish(action.id))).toBe("graph_invalid");
    setScenario({ publish: "ok" });
    const version = await ports.api.publish.publish(action.id);
    expect(version).toMatchObject({ version: 1, toolName: "wallet_insight" });
    expect(version.pricing).toMatchObject({ amountAtomic: "10000", payTo: ACCOUNT_A });
    expect(version.inputSchema).toMatchObject({ required: ["address"] });

    const { connection, key } = await ports.api.connections.create(action.id, { label: "Claude Code" });
    expect(key).toMatch(/^qas_live_/);
    expect(connection.prefix).toBe(key.slice(0, 13));
    expect(JSON.stringify(getWorld())).not.toContain(key);

    const listed = await ports.mcp.listTools({ url: version.endpoints.mcpAction, key });
    expect(listed.tools).toHaveLength(1);
    expect(listed.tools[0]?.name).toBe("wallet_insight");
    expect(listed.tools[0]?.description).toMatch(/Price: 0\.010000 QUSDC per call on eip155:1990\./);

    expect(await codeOf(ports.mcp.listTools({ url: version.endpoints.mcpAction, key: "qas_live_nope" }))).toBe("unauthorized");
    expect(await codeOf(ports.mcp.listTools({ url: "https://example.org/mcp", key }))).toBe("network_error");

    await ports.api.publish.pause(action.id);
    expect((await ports.mcp.listTools({ url: version.endpoints.mcpAction, key })).tools).toEqual([]);
    await ports.api.publish.resume(action.id);
    const revoked = await ports.api.connections.revoke(connection.id);
    expect(revoked.state).toBe("revoked");
    try {
      await ports.mcp.listTools({ url: version.endpoints.mcpAction, key });
      expect.unreachable();
    } catch (error) {
      expect(isPortError(error) && error.details).toEqual({ reason: "revoked" });
    }
  });

  it("expires connection keys at their expiry and rotates keys on regenerate", async () => {
    await signIn(ACCOUNT_A);
    const action = await ports.api.actions.create({ name: "Resolver Two", description: "" });
    await ports.api.actions.saveDraft(action.id, { graph: walletInsightGraph(), baseRevision: 1 });
    const version = await ports.api.publish.publish(action.id);
    const created = await ports.api.connections.create(action.id, { label: "short", expiresAt: new Date(Date.now() + 60_000).toISOString() });
    setScenario({ clockOffsetMs: 3_600_000 });
    try {
      await ports.mcp.listTools({ url: version.endpoints.mcpAction, key: created.key });
      expect.unreachable();
    } catch (error) {
      expect(isPortError(error) && error.details).toEqual({ reason: "expired" });
    }
    setScenario({ clockOffsetMs: 0 });
    const next = await ports.api.connections.regenerate(created.connection.id);
    expect(next.key).not.toBe(created.key);
    expect(await codeOf(ports.mcp.listTools({ url: version.endpoints.mcpAction, key: created.key }))).toBe("unauthorized");
    expect((await ports.mcp.listTools({ url: version.endpoints.mcpAction, key: next.key })).tools).toHaveLength(1);
  });

  it("keeps secrets write-only and validates their names", async () => {
    await signIn(ACCOUNT_A);
    expect(await codeOf(ports.api.secrets.put("bad name", "x"))).toBe("validation_failed");
    await ports.api.secrets.put("API_KEY", "super-secret");
    const names = await ports.api.secrets.list();
    expect(names.map((entry) => entry.name)).toEqual(["API_KEY"]);
    expect(JSON.stringify(names)).not.toContain("super-secret");
    await ports.api.secrets.delete("API_KEY");
    expect(await ports.api.secrets.list()).toEqual([]);
  });
});

describe("payer flow on the Gate", () => {
  it("approves, sets a policy and revokes through wallet transactions", async () => {
    await signIn(ACCOUNT_B);
    const delegate = "0x9d8c7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c" as const;
    const approve = ports.chain.buildApprove({ amount: parseQusdc("0.5") });
    expect((await ports.chain.simulate(approve, ACCOUNT_B)).ok).toBe(true);
    const { hash } = await ports.wallet.sendTransaction({ ...approve });
    expect(await ports.chain.waitForReceipt(hash)).toMatchObject({ status: "success" });
    const exposure = await ports.chain.readExposure({ owner: ACCOUNT_B, delegate, token: TOKENS.QUSDC.address });
    expect(exposure.allowance).toBe(500_000n);
    expect(exposure.policy).toBeNull();

    const invalid = ports.chain.buildSetPolicy({
      delegate,
      policy: { active: true, expiresAt: 0, perTxLimit: "20000", periodLimit: "30000", periodSeconds: 0, payeeAllowlistOn: false },
    });
    expect(await ports.chain.simulate(invalid, ACCOUNT_B)).toMatchObject({ ok: false, code: "invalid_policy" });

    const policy = ports.chain.buildSetPolicy({
      delegate,
      label: "Claude Code agent",
      policy: { active: true, expiresAt: Math.floor(Date.now() / 1000) + 86_400, perTxLimit: "20000", periodLimit: "30000", periodSeconds: 86_400, payeeAllowlistOn: true },
    });
    const payee = ports.chain.buildSetPayee({ delegate, payee: ACCOUNT_A, allowed: true });
    for (const request of [policy, payee]) {
      const sent = await ports.wallet.sendTransaction({ ...request });
      await ports.chain.waitForReceipt(sent.hash);
    }
    const views = await ports.chain.listPolicies(ACCOUNT_B);
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({ label: "Claude Code agent", status: "active", payees: [ACCOUNT_A], remainingInWindow: "30000" });

    const revoke = ports.chain.buildRevokePolicy({ delegate });
    const revoked = await ports.wallet.sendTransaction({ ...revoke });
    await ports.chain.waitForReceipt(revoked.hash);
    expect((await ports.chain.listPolicies(ACCOUNT_B))[0]?.status).toBe("revoked");
  });

  it("simulates approve against an empty wallet as insufficient_balance", async () => {
    update((world) => {
      world.balances[ACCOUNT_B] = { QIE: "0", QUSDC: "0", WQIE: "0" };
    });
    await signIn(ACCOUNT_B);
    const approve = ports.chain.buildApprove({ amount: 500_000n });
    expect(await ports.chain.simulate(approve, ACCOUNT_B)).toMatchObject({ ok: false, code: "insufficient_balance" });
  });

  it("reverts a transaction on request and confirms slowly", async () => {
    await signIn(ACCOUNT_B);
    setScenario({ walletTransactions: "revert" });
    const sent = await ports.wallet.sendTransaction({ ...ports.chain.buildApprove({ amount: 1n }) });
    expect(await ports.chain.waitForReceipt(sent.hash)).toMatchObject({ status: "reverted" });
    expect((await ports.chain.readExposure({ owner: ACCOUNT_B, delegate: ACCOUNT_A, token: TOKENS.QUSDC.address })).allowance).toBe(0n);
    setScenario({ walletTransactions: "reject" });
    expect(await codeOf(ports.wallet.sendTransaction({ ...ports.chain.buildApprove({ amount: 1n }) }))).toBe("wallet_rejected");
  });

  it("answers rpc_unavailable for every chain read when the RPC is down", async () => {
    setScenario({ rpc: "down" });
    expect(await codeOf(ports.chain.getBlockNumber())).toBe("rpc_unavailable");
    expect(await codeOf(ports.chain.readBalances(ACCOUNT_B))).toBe("rpc_unavailable");
    expect(await codeOf(ports.chain.listPolicies(ACCOUNT_B))).toBe("rpc_unavailable");
    expect(await codeOf(ports.chain.simulate(ports.chain.buildApprove({ amount: 1n }), ACCOUNT_B))).toBe("rpc_unavailable");
  });
});

describe("the demo path with the mock agent (demo-ready preset)", () => {
  async function demoSetup() {
    resetMock("demo-ready");
    ports = createMockPorts();
    await signIn(ACCOUNT_A);
    const [action] = await ports.api.actions.list();
    const [connection] = await ports.api.connections.list(action?.id ?? "");
    const policy = getWorld().policies[0];
    if (!action || !connection || !policy) {
      throw new Error("preset is missing data");
    }
    const lines: AgentLine[] = [];
    const run = (repeat: 1 | 3) =>
      runAgent({
        connectionId: connection.id,
        payer: { kind: "delegate", owner: policy.owner, delegate: policy.delegate },
        tool: null,
        input: { address: "0x00000000000000000000000000000000000000a1" },
        repeat,
        onLine: (line) => lines.push(line),
      });
    return { action, connection, lines, run };
  }

  it("settles three calls then refuses the fourth with over_limit_period, then policy_revoked after revoke", async () => {
    const { run, lines } = await demoSetup();
    const balanceBefore = getWorld().balances[ACCOUNT_B]?.QUSDC;
    await run(3);
    expect(lines.filter((line) => line.text.startsWith("settled 0.010000 QUSDC tx 0x"))).toHaveLength(3);
    expect(lines.some((line) => line.text.startsWith("402 payment_required 0.010000 QUSDC"))).toBe(true);
    expect(lines.some((line) => line.text.startsWith("intent signed by"))).toBe(true);
    expect(getWorld().balances[ACCOUNT_B]?.QUSDC).toBe(String(Number(balanceBefore) - 30_000));
    lines.length = 0;
    await run(1);
    expect(lines.at(-1)?.kind).toBe("error");
    expect(lines.at(-1)?.text).toMatch(/^over_limit_period/);
    expect(getWorld().balances[ACCOUNT_B]?.QUSDC).toBe(String(Number(balanceBefore) - 30_000));

    await signIn(ACCOUNT_B);
    const delegate = getWorld().policies[0]?.delegate;
    if (!delegate) {
      throw new Error("no delegate");
    }
    const revoke = await ports.wallet.sendTransaction({ ...ports.chain.buildRevokePolicy({ delegate }) });
    await ports.chain.waitForReceipt(revoke.hash);
    lines.length = 0;
    await run(1);
    expect(lines.at(-1)?.text).toMatch(/^policy_revoked/);

    await signIn(ACCOUNT_A);
    const history = await ports.api.executions.list({});
    const statuses = history.items.slice(0, 5).map((item) => item.errorCode ?? item.status);
    expect(statuses.slice(0, 2)).toEqual(["policy_revoked", "over_limit_period"]);
    const settled = history.items.filter((item) => item.paid && item.txHash);
    expect(settled.length).toBeGreaterThanOrEqual(3);
    const analytics = await ports.api.analytics({ range: "7d" });
    expect(BigInt(analytics.revenueAtomic)).toBeGreaterThanOrEqual(30_000n);
    expect(JSON.stringify(getWorld())).not.toMatch(/PRIVATE|privateKey/i);
  });

  it("walks the F22/F21 branches: paused action and expired key", async () => {
    const { run, lines, action, connection } = await demoSetup();
    await ports.api.publish.pause(action.id);
    await run(1);
    expect(lines.at(-1)?.text).toMatch(/^tool_missing/);
    await ports.api.publish.resume(action.id);
    lines.length = 0;
    update((world) => {
      const record = world.connections.find((entry) => entry.id === connection.id);
      if (record) {
        record.expiresAt = new Date(Date.now() - 1000).toISOString();
      }
    });
    await run(1);
    expect(lines.at(-1)?.text).toMatch(/^unauthorized This key has expired/);
  });

  it("walks the x402 faults: replayed nonce once, then success; settlement_pending polls to success", async () => {
    const { run, lines } = await demoSetup();
    setScenario({ x402Fault: "replayed_nonce" });
    await run(1);
    expect(lines.at(-1)?.text).toMatch(/^replayed_nonce/);
    lines.length = 0;
    setScenario({ x402Fault: "settlement_pending" });
    await run(1);
    expect(lines.some((line) => line.text.startsWith("settlement_pending tx"))).toBe(true);
    expect(lines.some((line) => line.text.startsWith("settled 0.010000 QUSDC"))).toBe(true);
    const detail = getWorld().executions.filter((record) => record.caller === "mcp" && record.status === "succeeded");
    expect(detail.length).toBeGreaterThan(0);
  });

  it("makes a paid Test Console run through the wallet: 402, sign the Intent, settle, replay safely", async () => {
    await demoSetup();
    update((world) => {
      world.wallet.activeAccount = ACCOUNT_A;
      world.wallet.connected = true;
    });
    const [action] = await ports.api.actions.list();
    const id = action?.id ?? "";
    const input = { address: "0x00000000000000000000000000000000000000a1" };
    const first = await collect(ports.api.test(id, { input, mode: "paid" }));
    const done = first.at(-1);
    expect(done?.type === "done" && done.result.status).toBe("payment_required");
    const requirements = done?.type === "done" ? done.result.requirements : undefined;
    if (!requirements) {
      throw new Error("no requirements");
    }
    const intent = buildIntent({
      owner: ACCOUNT_A,
      delegate: ACCOUNT_A,
      payTo: requirements.payTo,
      amount: BigInt(requirements.amount),
      resourceId: requirements.extra.resourceId,
      validForSeconds: 120,
      nowSeconds: clock.nowSeconds(),
    });
    const signature = await ports.wallet.signTypedData(buildIntentTypedData(intent, MOCK_GATE.address));
    const payment = {
      x402Version: 2 as const,
      accepted: requirements,
      payload: { intent: { ...intent, amount: intent.amount.toString() }, signature },
    };
    const paid = await collect(ports.api.test(id, { input, mode: "paid", payment }));
    const result = paid.at(-1);
    expect(result?.type === "done" && result.result.status).toBe("succeeded");
    expect(result?.type === "done" && result.result.payment?.transaction).toMatch(/^0x[0-9a-f]{64}$/);
    const executionsAfterPaid = getWorld().executions.length;
    const balance = getWorld().balances[ACCOUNT_A]?.QUSDC;
    const again = await collect(ports.api.test(id, { input, mode: "paid", payment }));
    expect(again.at(-1)?.type).toBe("done");
    expect(getWorld().executions.length).toBe(executionsAfterPaid);
    expect(getWorld().balances[ACCOUNT_A]?.QUSDC).toBe(balance);
    void signPayment;
  });
});

describe("history, analytics and library", () => {
  it("paginates history with cursors and filters", async () => {
    resetMock("busy");
    ports = createMockPorts();
    await signIn(ACCOUNT_A);
    const first = await ports.api.executions.list({ limit: 25 });
    expect(first.items).toHaveLength(25);
    expect(first.nextCursor).toBeDefined();
    const second = await ports.api.executions.list({ limit: 25, cursor: first.nextCursor });
    expect(second.items[0]?.id).not.toBe(first.items[0]?.id);
    const ids = new Set([...first.items, ...second.items].map((item) => item.id));
    expect(ids.size).toBe(first.items.length + second.items.length);
    const failed = await ports.api.executions.list({ status: "failed" });
    expect(failed.items.every((item) => item.status === "failed")).toBe(true);
    setScenario({ historyList: "fails" });
    expect(await codeOf(ports.api.executions.list({}))).toBe("internal_error");
    setScenario({ historyList: "ok", failNextRequest: true });
    expect(await codeOf(ports.api.actions.list())).toBe("internal_error");
    expect((await ports.api.actions.list()).length).toBe(3);
    const analytics = await ports.api.analytics({ range: "30d" });
    expect(analytics.series).toHaveLength(30);
    expect(analytics.calls).toBeGreaterThan(20);
    expect(analytics.successRate).toBeGreaterThan(0.5);
    const week = await ports.api.analytics({ range: "7d" });
    expect(week.series).toHaveLength(7);
    expect(week.calls).toBeLessThan(analytics.calls);
  });

  it("creates drafts from templates and duplicates with unique slugs", async () => {
    await signIn(ACCOUNT_A);
    const library = await ports.api.library.list();
    expect(library.templates.map((template) => template.name)).toEqual(["Wallet Insight", "QIE Name Resolver"]);
    const first = await ports.api.library.useTemplate(library.templates[0]?.id ?? "");
    const second = await ports.api.library.useTemplate(library.templates[0]?.id ?? "");
    expect(first.slug).toBe("wallet-insight");
    expect(second.slug).toBe("wallet-insight-2");
    expect(first.draftGraph.nodes.length).toBe(6);
    const copy = await ports.api.actions.duplicate(first.id);
    expect(copy.name).toBe("Wallet Insight (copy)");
    expect(copy.status).toBe("draft");
  });

  it("returns the components catalog with all ten available", async () => {
    await signIn(ACCOUNT_A);
    const components = await ports.api.components();
    expect(components).toHaveLength(10);
    expect(components.every((component) => component.available)).toBe(true);
    expect(components.map((component) => component.type).slice(0, 2)).toEqual(["trigger", "respond"]);
    expect(components.find((component) => component.type === "token_transfer")?.permission).toBe("Requires an owner approval for the transfer");
  });
});

describe("store reset and persistence shape", () => {
  it("wipes data on resetMock and keeps the scenario but not the clock offset", async () => {
    await signIn(ACCOUNT_A);
    await ports.api.actions.create({ name: "To be wiped", description: "" });
    setScenario({ rpc: "down", clockOffsetMs: 5000 });
    resetMock("fresh");
    const world = getWorld();
    expect(world.actions).toEqual([]);
    expect(world.session.address).toBeNull();
    expect(world.scenario.rpc).toBe("down");
    expect(world.scenario.clockOffsetMs).toBe(0);
    resetMock("demo-ready");
    expect(getWorld().actions).toHaveLength(1);
    expect(getWorld().actions[0]?.status).toBe("published");
    expect(getWorld().preset).toBe("demo-ready");
  });

  it("uses PortError for the live switch", async () => {
    const error = new PortError("not_wired", "Live adapters arrive in Phase 2");
    expect(error.code).toBe("not_wired");
  });
});

describe("persisted world validation", () => {
  it("accepts every preset and a world that has been used", async () => {
    const { mockWorldSchema } = await import("./state");
    const { createWorld } = await import("./presets");
    for (const preset of ["fresh", "demo-ready", "busy"] as const) {
      const result = mockWorldSchema.safeParse(createWorld(preset));
      expect(result.success, preset).toBe(true);
    }
    resetMock("demo-ready");
    ports = createMockPorts();
    await signIn(ACCOUNT_A);
    const [action] = await ports.api.actions.list();
    await collect(ports.api.test(action?.id ?? "", { input: { address: "0x00000000000000000000000000000000000000a1" }, mode: "dry_run" }));
    expect(mockWorldSchema.safeParse(getWorld()).success).toBe(true);
  });

  it("rejects a world with the wrong schema version", async () => {
    const { mockWorldSchema } = await import("./state");
    expect(mockWorldSchema.safeParse({ ...getWorld(), schemaVersion: 0 }).success).toBe(false);
  });
});
