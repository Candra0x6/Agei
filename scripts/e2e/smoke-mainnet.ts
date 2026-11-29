import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { privateKeyToAccount } from "viem/accounts";
import { encodeAbiParameters, keccak256, pad, type Address, type Hex } from "viem";

const SCRATCH = "/tmp/claude-1000/-home-cn-Projects-Competition-Web3-Qie/83addfb4-bf88-4474-a87f-0ee6d6d02ce4/scratchpad";
const RUN_ID = `${Date.now()}`;
const DB_DIR = join(process.env.AGEI_E2E_SCRATCH ?? SCRATCH, `e2e-pglite-${RUN_ID}`);
mkdirSync(DB_DIR, { recursive: true });
process.env.AGEI_PGLITE_DIR = DB_DIR;
process.env.QIE_NETWORK = "mainnet";
process.env.NODE_OPTIONS ??= "--max-old-space-size=2048";
const REMOTE = process.env.AGEI_E2E_BASE_URL?.replace(/\/$/, "");
const BASE = REMOTE ?? "http://localhost:3199";
process.env.APP_BASE_URL = BASE;

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function obj(value: unknown, what: string): Obj {
  if (!isObj(value)) {
    throw new Error(`${what} is not an object`);
  }
  return value;
}
function arr(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`${what} is not an array`);
  }
  return value;
}
function str(value: unknown, what: string): string {
  if (typeof value !== "string") {
    throw new Error(`${what} is not a string`);
  }
  return value;
}
function hex(value: unknown, what: string): Hex {
  const text = str(value, what);
  if (!/^0x[0-9a-fA-F]+$/.test(text)) {
    throw new Error(`${what} is not hex`);
  }
  return text as Hex;
}

const started = Date.now();
const results: { n: string; name: string; ok: boolean; evidence: string }[] = [];
const txLinks: { label: string; hash: Hex }[] = [];
const TX_WAIT_MS = 1_500_000;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function log(line: string) {
  console.log(`[${((Date.now() - started) / 1000).toFixed(1).padStart(6)}s] ${line}`);
}

function short(error: unknown): string {
  const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return text.replace(/\s+/g, " ").slice(0, 400);
}

class Step {
  constructor(
    readonly n: string,
    readonly name: string,
  ) {}
  facts: string[] = [];
  fact(text: string) {
    this.facts.push(text);
    log(`      ${text}`);
  }
}

async function step(n: string, name: string, body: (s: Step) => Promise<void>): Promise<boolean> {
  const s = new Step(n, name);
  log(`STEP ${n} ${name}`);
  try {
    await body(s);
    results.push({ n, name, ok: true, evidence: s.facts.join("; ") });
    log(`PASS ${n} ${name}`);
    return true;
  } catch (error) {
    results.push({ n, name, ok: false, evidence: `${short(error)} | ${s.facts.join("; ")}` });
    log(`FAIL ${n} ${name}: ${short(error)}`);
    return false;
  }
}

function check(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`assertion failed: ${message}`);
  }
}

async function retry<T>(label: string, attempts: number, fn: () => Promise<T>): Promise<T> {
  let last: unknown;
  for (let i = 1; i <= attempts; i += 1) {
    try {
      return await fn();
    } catch (error) {
      last = error;
      log(`      retry ${label} ${i}/${attempts}: ${short(error)}`);
      await sleep(2000 * i);
    }
  }
  throw last;
}

async function main(): Promise<void> {
  const server = await import("@agei/server");
  const chain = await import("@agei/chain");
  const shared = await import("@agei/shared");

  const ownerKey = process.env.OWNER_PRIVATE_KEY;
  const relayerAddressEnv = process.env.RELAYER_ADDRESS;
  if (!ownerKey || !relayerAddressEnv) {
    throw new Error("OWNER_PRIVATE_KEY and RELAYER_ADDRESS must be loaded from .env.mainnet");
  }
  const owner = privateKeyToAccount(ownerKey as Hex);
  const ownerAddr = owner.address;
  const recipient = relayerAddressEnv as Address;
  const profile = shared.getProfile();
  const gate = chain.requireGate();
  const qusdc = shared.TOKENS.QUSDC.address;
  const wqie = shared.TOKENS.WQIE.address;
  const publicClient = chain.createQiePublicClient();
  const walletClient = chain.createQieWalletClient(owner);
  const tx = (hash: Hex) => shared.explorerTxUrl(hash);

  log(`network ${profile.name} chain ${profile.chainId}; gate ${gate}; owner ${ownerAddr}; recipient ${recipient}`);
  log(`throwaway PGlite dir ${DB_DIR}`);

  const headStart = await publicClient.getBlock();
  const headStartAt = Date.now();
  log(`head block ${headStart.number} at chain time ${new Date(Number(headStart.timestamp) * 1000).toISOString()}`);

  async function ownerSend(label: string, req: { to: Address; data: Hex }): Promise<Hex> {
    const hash = await retry(`send ${label}`, 3, () => walletClient.sendTransaction({ to: req.to, data: req.data }));
    log(`      ${label} sent ${tx(hash)}`);
    const receipt = await chain.waitForReceipt(publicClient, hash, { timeoutMs: TX_WAIT_MS });
    check(receipt.status === "success", `${label} receipt ${receipt.status}`);
    txLinks.push({ label, hash });
    log(`      ${label} mined in block ${receipt.status === "success" ? receipt.blockNumber : "?"}`);
    return hash;
  }

  let cookie = "";
  async function call(
    handler: (request: Request) => Promise<Response>,
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<{ status: number; body: unknown; res: Response }> {
    const init: RequestInit = {
      method,
      headers: {
        origin: BASE,
        ...(cookie ? { cookie } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    };
    const res = REMOTE ? await fetch(`${BASE}${path}`, init) : await handler(new Request(`${BASE}${path}`, init));
    const text = await res.text();
    let parsed: unknown = null;
    if (text.trim() !== "") {
      try {
        parsed = JSON.parse(text) as unknown;
      } catch {
        parsed = text;
      }
    }
    return { status: res.status, body: parsed, res };
  }

  function expect(r: { status: number; body: unknown }, status: number, what: string) {
    if (r.status !== status) {
      throw new Error(`${what}: HTTP ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
    }
  }

  const mcpUrlPath = `/api/mcp/${ownerAddr.toLowerCase()}`;
  async function mcp(key: string, method: string, params: Obj, id: number) {
    return call((req) => server.handleMcp(req, ownerAddr.toLowerCase()), "POST", mcpUrlPath, { jsonrpc: "2.0", id, method, params }, {
      authorization: `Bearer ${key}`,
    });
  }
  async function mcpTool(key: string, name: string, args: Obj, id: number): Promise<{ result: Obj; status: number }> {
    const r = await mcp(key, "tools/call", { name, arguments: args }, id);
    expect(r, 200, `tools/call ${name}`);
    return { result: obj(obj(r.body, "rpc").result, "rpc.result"), status: r.status };
  }

  function movedHash(result: Obj, s: Step): Hex {
    const sc = obj(result.structuredContent, "structuredContent");
    if (result.isError === false) {
      return hex(sc.transaction, "transaction");
    }
    const err = obj(sc.error, "error");
    check(err.code === "settlement_pending", `isError ${JSON.stringify(sc).slice(0, 300)}`);
    s.fact(`NOTE server returned settlement_pending after its confirmation wait; hash ${String(err.transaction)}; waiting for the receipt myself`);
    return hex(err.transaction, "transaction");
  }

  const balanceOf = (token: Address, who: Address) => chain.readTokenBalance(publicClient, token, who);
  const fmtQ = (v: bigint) => shared.formatQusdc(v);
  const fmtW = (v: bigint) => shared.formatWqie(v);

  const nonceLabel = RUN_ID;

  let agentId = "";
  let agentKey = "";
  let delegate: Address = "0x0000000000000000000000000000000000000000";
  const actionIds: string[] = [];

  const s1 = await step("1", "connect: sign in with nonce and personal_sign", async (s) => {
    const n = await call(server.authNonceHandler, "POST", "/api/auth/nonce", { address: ownerAddr });
    expect(n, 200, "nonce");
    const message = str(obj(n.body, "nonce").message, "message");
    const signature = await owner.signMessage({ message });
    const v = await call(server.authVerifyHandler, "POST", "/api/auth/verify", { address: ownerAddr, message, signature });
    expect(v, 204, "verify");
    const setCookie = v.res.headers.getSetCookie()[0];
    if (setCookie === undefined || !setCookie.startsWith("agei_session=")) {
      throw new Error("session cookie not issued");
    }
    cookie = setCookie.split(";")[0] ?? "";
    s.fact(`nonce ${str(obj(n.body, "nonce").nonce, "nonce").slice(0, 8)}... run ${nonceLabel}; cookie flags: ${setCookie.split(";").slice(1).map((x) => x.trim().split("=")[0]).join(",")}`);
    const me = await call(server.authSessionHandler, "GET", "/api/auth/session");
    expect(me, 200, "session");
    check(str(obj(me.body, "session").address, "address").toLowerCase() === ownerAddr.toLowerCase(), "session address equals owner");
    s.fact(`session address ${ownerAddr}`);
  });

  const s2 = s1 && (await step("2", "integrations: qie_wallet, qusdc (approve 0.20), qiedex", async (s) => {
    const w = await call((r) => server.connectIntegrationHandler(r, "qie_wallet"), "POST", "/api/integrations/qie_wallet/connect", {});
    expect(w, 200, "connect qie_wallet");
    s.fact(`qie_wallet ${str(obj(w.body, "view").status, "status")}`);
    const approveAmount = shared.parseQusdc("0.20");
    const approveTx = chain.buildApprove({ amount: approveAmount });
    const c = await call((r) => server.connectIntegrationHandler(r, "qusdc"), "POST", "/api/integrations/qusdc/connect", {});
    expect(c, 200, "connect qusdc");
    s.fact(`qusdc before approve: ${str(obj(c.body, "view").status, "status")}`);
    await ownerSend("approve 0.20 QUSDC", approveTx);
    let status = "";
    for (let i = 0; i < 8 && status !== "connected"; i += 1) {
      const rr = await call((r) => server.refreshIntegrationHandler(r, "qusdc"), "POST", "/api/integrations/qusdc/refresh", {});
      expect(rr, 200, "refresh qusdc");
      status = str(obj(rr.body, "view").status, "status");
      if (status !== "connected") {
        await sleep(3000);
      }
    }
    check(status === "connected", `qusdc status ${status}`);
    s.fact(`qusdc after approve: ${status}`);
    const allowance = await chain.readAllowance(publicClient, { owner: ownerAddr });
    check(allowance === approveAmount, `allowance ${fmtQ(allowance)}`);
    s.fact(`on-chain allowance to Gate ${fmtQ(allowance)} QUSDC`);
    const d = await call((r) => server.connectIntegrationHandler(r, "qiedex"), "POST", "/api/integrations/qiedex/connect", {});
    expect(d, 200, "connect qiedex");
    check(str(obj(d.body, "view").status, "status") === "connected", "qiedex connected");
    s.fact("qiedex connected");
  }));

  const s3 = s2 && (await step("3", "build and publish pay_invoice and swap_to_qie; dry run each", async (s) => {
    const specs = [
      { name: "Pay invoice", slug: "pay_invoice", graph: shared.payInvoiceGraph(), input: { to: recipient, amount: "0.01" } },
      { name: "Swap to QIE", slug: "swap_to_qie", graph: shared.swapToQieGraph(), input: { amount: "0.02" } },
    ];
    for (const spec of specs) {
      const created = await call(server.createActionHandler, "POST", "/api/actions", { name: spec.name, description: `Smoke ${spec.slug}` });
      expect(created, 201, `create ${spec.slug}`);
      const action = obj(created.body, "action");
      const id = str(action.id, "id");
      const draft = await call((r) => server.saveDraftHandler(r, id), "PUT", `/api/actions/${id}/draft`, {
        graph: spec.graph,
        baseRevision: Number(action.revision ?? 0),
      });
      expect(draft, 200, `draft ${spec.slug}`);
      const test = await call((r) => server.testActionHandler(r, id), "POST", `/api/actions/${id}/test`, { input: spec.input, mode: "dry_run" });
      expect(test, 200, `test ${spec.slug}`);
      const lines = String(test.body).trim().split("\n").map((l) => obj(JSON.parse(l) as unknown, "trace line"));
      const done = lines.find((l) => l.type === "done");
      check(done !== undefined, "trace ends with done");
      const result = obj(obj(done, "done").result, "result");
      check(result.status === "succeeded", `dry run ${spec.slug} status ${String(result.status)} ${JSON.stringify(result.error ?? null)}`);
      const trace = arr(result.trace, "trace").map((t) => obj(t, "node"));
      const simulated = trace.filter((t) => t.simulated === true).length;
      check(simulated >= 1, "write node simulated");
      s.fact(`${spec.slug} dry run succeeded, nodes ${trace.map((t) => `${String(t.nodeId)}:${String(t.status)}`).join(",")}, simulated ${simulated}`);
      const pub = await call((r) => server.publishActionHandler(r, id), "POST", `/api/actions/${id}/publish`, {});
      expect(pub, 200, `publish ${spec.slug}`);
      const version = obj(pub.body, "version");
      s.fact(`${spec.slug} published v${String(version.version)} tool ${String(version.toolName)}`);
      check(version.toolName === spec.slug, `tool name ${String(version.toolName)}`);
      actionIds.push(id);
    }
  }));

  const s4 = s3 && (await step("4", "set grant: create agent, setGrant tx, sync, permissions", async (s) => {
    const expiresAt = Math.floor(Date.now() / 1000) + 24 * 3600;
    const grant = {
      token: qusdc,
      perTxLimit: shared.parseQusdc("0.02").toString(),
      periodLimit: shared.parseQusdc("0.05").toString(),
      periodSeconds: 86_400,
      expiresAt,
      templates: ["transfer", "swap"],
      recipients: [recipient],
      recipientAllowlistOn: true,
      assetsOut: [wqie],
      maxSlippageBps: 50,
    };
    const created = await call(server.createAgentHandler, "POST", "/api/agents", {
      label: `Smoke agent ${nonceLabel}`,
      delegateMode: "managed",
      allowedActionIds: actionIds,
      grant,
    });
    expect(created, 201, "create agent");
    const body = obj(created.body, "created");
    const agent = obj(body.agent, "agent");
    agentId = str(agent.id, "id");
    agentKey = str(body.key, "key");
    delegate = str(agent.delegateAddress, "delegate") as Address;
    check(agent.status === "pending_chain", `status ${String(agent.status)}`);
    s.fact(`agent ${agentId} delegate ${delegate} status pending_chain, key shown once (prefix ${str(agent.keyPrefix, "prefix")})`);
    const req = chain.buildSetGrant({ agent: delegate, grant: grant as never });
    await ownerSend("setGrant", req);
    const synced = await call((r) => server.syncAgentHandler(r, agentId), "POST", `/api/agents/${agentId}/sync`, {});
    expect(synced, 200, "sync");
    const agentAfter = obj(synced.body, "synced");
    check(agentAfter.status === "active", `agent status ${String(agentAfter.status)}`);
    s.fact(`sync -> ${String(agentAfter.status)}, recipients ${JSON.stringify(obj(agentAfter.grant, "grant").recipients)}`);
    const perm = await call((r) => server.agentPermissionsHandler(r, agentId), "GET", `/api/agents/${agentId}/permissions`);
    expect(perm, 200, "permissions");
    const p = obj(perm.body, "permissions");
    check(str(p.allowanceAtomic, "allowance") === shared.parseQusdc("0.20").toString(), `allowance ${String(p.allowanceAtomic)}`);
    check(str(p.remainingInWindowAtomic, "remaining") === shared.parseQusdc("0.05").toString(), `remaining ${String(p.remainingInWindowAtomic)}`);
    s.fact(`permissions: allowance ${fmtQ(BigInt(str(p.allowanceAtomic, "a")))}, remaining ${fmtQ(BigInt(str(p.remainingInWindowAtomic, "r")))}, balance ${fmtQ(BigInt(str(p.balanceAtomic, "b")))}`);
  }));

  const executionIdOf = async (actionName: string): Promise<string> => {
    const list = await call(server.listExecutionsHandler, "GET", "/api/executions?limit=50");
    expect(list, 200, "executions");
    const items = arr(obj(list.body, "list").items, "items").map((i) => obj(i, "item"));
    const hit = items.find((i) => String(i.actionName ?? "").includes(actionName) && i.caller === "mcp");
    check(hit !== undefined, `execution for ${actionName} listed`);
    return str(obj(hit, "hit").id, "execution id");
  };

  const s5 = s4 && (await step("5", "MCP tools/list and a transfer through the Gate within limits", async (s) => {
    const init = await mcp(agentKey, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "e2e", version: "0" } }, 1);
    expect(init, 200, "initialize");
    const list = await mcp(agentKey, "tools/list", {}, 2);
    expect(list, 200, "tools/list");
    const tools = arr(obj(obj(list.body, "rpc").result, "result").tools, "tools").map((t) => str(obj(t, "tool").name, "name"));
    s.fact(`tools: ${tools.join(", ")}`);
    for (const need of ["pay_invoice", "swap_to_qie", "agei_get_permissions", "agei_check_approval"]) {
      check(tools.includes(need), `tool ${need} listed`);
    }
    check(tools.length === 4, `exactly 4 tools, got ${tools.length}`);
    const before = await balanceOf(qusdc, recipient);
    const { result } = await mcpTool(agentKey, "pay_invoice", { to: recipient, amount: "0.01" }, 3);
    const hash = movedHash(result, s);
    txLinks.push({ label: "pay_invoice 0.01 (Gate)", hash });
    s.fact(`status ${String(result.isError === false ? obj(result.structuredContent, "sc").status : "settlement_pending")} tx ${tx(hash)}`);
    const receipt = await chain.waitForReceipt(publicClient, hash, { timeoutMs: TX_WAIT_MS });
    if (receipt.status !== "success") {
      throw new Error(`receipt ${receipt.status}`);
    }
    const event = chain.readExecutedEvent(receipt.receipt);
    check(event !== null, "Executed event present");
    const after = await balanceOf(qusdc, recipient);
    check(after - before === shared.parseQusdc("0.01"), `recipient delta ${fmtQ(after - before)}`);
    s.fact(`recipient QUSDC ${fmtQ(before)} -> ${fmtQ(after)} (+${fmtQ(after - before)})`);
    const executionId = await executionIdOf("Pay invoice");
    const expected = keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "string" }], [pad(`0x${executionId.replaceAll("-", "")}` as Hex), "pay"]));
    check(event !== null && event.resourceId.toLowerCase() === expected.toLowerCase(), `resourceId ${event?.resourceId} vs ${expected}`);
    check(event !== null && event.agent.toLowerCase() === delegate.toLowerCase() && event.owner.toLowerCase() === ownerAddr.toLowerCase(), "event owner and agent");
    s.fact(`Executed event: agent=delegate, owner ok, amount ${fmtQ(event?.amount ?? 0n)}, resourceId ${event?.resourceId.slice(0, 18)}... matches keccak(executionId, "pay")`);
  }));

  const s6 = s4 && (await step("6", "swap through the Gate within limits", async (s) => {
    const amountIn = shared.parseQusdc("0.02");
    const quote = await chain.quoteSwap(publicClient, { tokenIn: qusdc, tokenOut: wqie, amountIn, slippageBps: 50 });
    const gateQBefore = await balanceOf(qusdc, gate);
    const gateWBefore = await balanceOf(wqie, gate);
    const wBefore = await balanceOf(wqie, ownerAddr);
    const { result } = await mcpTool(agentKey, "swap_to_qie", { amount: "0.02" }, 4);
    const hash = movedHash(result, s);
    txLinks.push({ label: "swap_to_qie 0.02 (Gate)", hash });
    s.fact(`status ${String(result.isError === false ? obj(result.structuredContent, "sc").status : "settlement_pending")} tx ${tx(hash)}`);
    const receipt = await chain.waitForReceipt(publicClient, hash, { timeoutMs: TX_WAIT_MS });
    if (receipt.status !== "success") {
      throw new Error(`receipt ${receipt.status}`);
    }
    const event = chain.readExecutedEvent(receipt.receipt);
    check(event !== null, "Executed event present");
    const wAfter = await balanceOf(wqie, ownerAddr);
    const delta = wAfter - wBefore;
    const minOut = chain.minOutFor(quote.amountOut, 50);
    check(delta >= minOut, `delta ${fmtW(delta)} below minOut ${fmtW(minOut)}`);
    check(event !== null && event.amountOut === delta, `event amountOut ${event?.amountOut} vs delta ${delta}`);
    s.fact(`owner WQIE ${fmtW(wBefore)} -> ${fmtW(wAfter)} (+${fmtW(delta)}); pre-quote ${fmtW(quote.amountOut)}, minOut ${fmtW(minOut)}`);
    const gateQAfter = await balanceOf(qusdc, gate);
    const gateWAfter = await balanceOf(wqie, gate);
    check(gateQAfter === gateQBefore && gateWAfter === gateWBefore, "Gate balances unchanged");
    check(gateQAfter === 0n && gateWAfter === 0n, `Gate holds QUSDC ${gateQAfter} WQIE ${gateWAfter}`);
    s.fact(`Gate residue: QUSDC ${fmtQ(gateQAfter)}, WQIE ${fmtW(gateWAfter)}`);
  }));

  const s6b = s4 && (await step("6b", "REST twin, non-allowlisted recipient, two concurrent transfers", async (s) => {
    const rest = (input: Obj) =>
      call((r) => server.handleRest(r, ownerAddr.toLowerCase(), "pay-invoice"), "POST", `/api/a/${ownerAddr.toLowerCase()}/pay-invoice`, input, {
        authorization: `Bearer ${agentKey}`,
      });
    const noAuth = await call((r) => server.handleRest(r, ownerAddr.toLowerCase(), "pay-invoice"), "POST", `/api/a/${ownerAddr.toLowerCase()}/pay-invoice`, { to: recipient, amount: "0.01" });
    check(noAuth.status === 401, `REST without key HTTP ${noAuth.status}`);
    s.fact("REST without key -> 401");
    const before = await balanceOf(qusdc, recipient);
    const ok = await rest({ to: recipient, amount: "0.002" });
    expect(ok, 200, "REST pay_invoice");
    const okHash = hex(obj(ok.body, "rest").transaction, "transaction");
    txLinks.push({ label: "REST pay_invoice 0.002 (Gate)", hash: okHash });
    const okReceipt = await chain.waitForReceipt(publicClient, okHash, { timeoutMs: TX_WAIT_MS });
    check(okReceipt.status === "success", "REST tx receipt");
    check((await balanceOf(qusdc, recipient)) - before === shared.parseQusdc("0.002"), "REST recipient delta 0.002");
    s.fact(`REST transfer 0.002 mined ${tx(okHash)}`);
    const stranger = "0x000000000000000000000000000000000000dEaD";
    const bad = await rest({ to: stranger, amount: "0.01" });
    check(bad.status >= 400 || obj(bad.body, "bad").status === "pending_approval", `non-allowlisted HTTP ${bad.status} ${JSON.stringify(bad.body).slice(0, 200)}`);
    s.fact(`non-allowlisted recipient -> HTTP ${bad.status} ${JSON.stringify(bad.body).slice(0, 160)}`);
    const mid = await balanceOf(qusdc, recipient);
    const [a, b] = await Promise.all([rest({ to: recipient, amount: "0.002" }), rest({ to: recipient, amount: "0.002" })]);
    s.fact(`concurrent statuses ${a.status}, ${b.status}`);
    const hashes: Hex[] = [];
    for (const r of [a, b]) {
      const body = obj(r.body, "concurrent");
      const h = typeof body.transaction === "string" ? hex(body.transaction, "tx") : null;
      check(h !== null, `concurrent response without tx: HTTP ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`);
      if (h !== null) hashes.push(h);
    }
    check(new Set(hashes.map((h) => h.toLowerCase())).size === 2, "two distinct tx hashes");
    for (const h of hashes) {
      const rc = await chain.waitForReceipt(publicClient, h, { timeoutMs: TX_WAIT_MS });
      check(rc.status === "success", `concurrent receipt ${h}`);
      txLinks.push({ label: "concurrent REST pay_invoice 0.002", hash: h });
    }
    check((await balanceOf(qusdc, recipient)) - mid === shared.parseQusdc("0.004"), "concurrent recipient delta 0.004");
    s.fact(`both concurrent transfers mined; recipient +0.004`);
  }));

  const s7 = s4 && (await step("7", "over cap: pending approval, owner signs and approves; second one rejected", async (s) => {
    const before = await balanceOf(qusdc, recipient);
    const { result } = await mcpTool(agentKey, "pay_invoice", { to: recipient, amount: "0.04" }, 5);
    check(result.isError === false, `isError ${String(result.isError)}`);
    const sc = obj(result.structuredContent, "structuredContent");
    check(sc.status === "pending_approval", `status ${String(sc.status)} ${JSON.stringify(sc)}`);
    const approvalId = str(sc.approvalId, "approvalId");
    s.fact(`pending_approval id ${approvalId}`);
    const pending = await call(server.listApprovalsHandler, "GET", "/api/approvals?status=pending");
    expect(pending, 200, "approvals");
    const items = arr(pending.body, "approvals");
    check(items.length === 1, `pending approvals ${items.length}`);
    s.fact(`exactly one pending approval, reason ${String(obj(items[0], "a").reason)}`);
    const check1 = await mcpTool(agentKey, "agei_check_approval", { approvalId }, 6);
    s.fact(`agei_check_approval -> ${JSON.stringify(obj(check1.result.structuredContent, "sc").status ?? obj(check1.result.structuredContent, "sc"))}`);
    const prep = await call((r) => server.prepareApprovalHandler(r, approvalId), "POST", `/api/approvals/${approvalId}/prepare`, {});
    expect(prep, 200, "prepare");
    const typed = obj(obj(prep.body, "prep").typedData, "typedData");
    const types = obj(typed.types, "types");
    const fields = arr(types.Intent, "Intent type").map((f) => obj(f, "field"));
    const message = { ...obj(typed.message, "message") };
    for (const f of fields) {
      const name = str(f.name, "name");
      if (str(f.type, "type").startsWith("uint") && typeof message[name] === "string") {
        message[name] = BigInt(message[name] as string);
      }
    }
    const domain = { ...obj(typed.domain, "domain") };
    type TypedArgs = Parameters<typeof owner.signTypedData>[0];
    const signature = await owner.signTypedData({
      domain: domain as TypedArgs["domain"],
      types: types as Record<string, { name: string; type: string }[]>,
      primaryType: "Intent",
      message,
    } as TypedArgs);
    s.fact(`owner signed Intent typed data (agent field = owner ${String(message.agent)})`);
    const approved = await call((r) => server.approveApprovalHandler(r, approvalId), "POST", `/api/approvals/${approvalId}/approve`, { signature });
    expect(approved, 200, "approve");
    let a = obj(approved.body, "approval");
    for (let i = 0; i < 150 && a.status === "pending" && a.txHash; i += 1) {
      if (i === 0) {
        s.fact(`NOTE approve returned pending with tx ${String(a.txHash)}; polling approvals`);
      }
      await sleep(10_000);
      const all = await call(server.listApprovalsHandler, "GET", "/api/approvals?status=all");
      a = obj(arr(all.body, "approvals").map((x) => obj(x, "a")).find((x) => x.id === approvalId), "approval");
    }
    check(a.status === "executed", `approval status ${String(a.status)} ${String(a.errorCode)}`);
    const hash = hex(a.txHash, "txHash");
    txLinks.push({ label: "pay_invoice 0.04 (owner-approved)", hash });
    const after = await balanceOf(qusdc, recipient);
    check(after - before === shared.parseQusdc("0.04"), `recipient delta ${fmtQ(after - before)}`);
    s.fact(`approval executed tx ${tx(hash)}; recipient +${fmtQ(after - before)} QUSDC`);

    const beforeReject = await balanceOf(qusdc, recipient);
    const second = await mcpTool(agentKey, "pay_invoice", { to: recipient, amount: "0.04" }, 7);
    const sc2 = obj(second.result.structuredContent, "sc2");
    check(sc2.status === "pending_approval", `second status ${String(sc2.status)}`);
    const id2 = str(sc2.approvalId, "approvalId2");
    const rej = await call((r) => server.rejectApprovalHandler(r, id2), "POST", `/api/approvals/${id2}/reject`, {});
    expect(rej, 200, "reject");
    check(obj(rej.body, "rej").status === "rejected", `reject status ${String(obj(rej.body, "rej").status)}`);
    await sleep(3000);
    const afterReject = await balanceOf(qusdc, recipient);
    check(afterReject === beforeReject, "recipient balance unchanged after reject");
    const open = await call(server.listApprovalsHandler, "GET", "/api/approvals?status=pending");
    check(arr(open.body, "approvals").length === 0, "no pending approvals left");
    s.fact(`second over-cap rejected, recipient balance unchanged (${fmtQ(afterReject)}), no pending approvals left`);
  }));

  await step("8", "revoke: off-chain key, revokeAll tx, sync, old key gets 401", async (s) => {
    check(agentId !== "", "agent exists (step 4)");
    const rv = await call((r) => server.revokeAgentHandler(r, agentId), "POST", `/api/agents/${agentId}/revoke`, {});
    expect(rv, 200, "revoke");
    s.fact(`revoke -> status ${String(obj(rv.body, "agent").status)} keyState ${String(obj(rv.body, "agent").keyState)}`);
    await ownerSend("revokeAll(delegate)", chain.buildRevokeAll({ agent: delegate }));
    const synced = await call((r) => server.syncAgentHandler(r, agentId), "POST", `/api/agents/${agentId}/sync`, {});
    expect(synced, 200, "sync");
    check(obj(synced.body, "agent").status === "revoked", `status ${String(obj(synced.body, "agent").status)}`);
    s.fact("sync -> revoked");
    const old = await mcp(agentKey, "tools/list", {}, 8);
    check(old.status === 401, `old key HTTP ${old.status}`);
    s.fact(`old key tools/list -> HTTP ${old.status} ${JSON.stringify(old.body).slice(0, 120)}`);
    const grant = await chain.readGrant(publicClient, { owner: ownerAddr, agent: delegate });
    check(grant.grant === null, "grant inactive on chain");
    s.fact("on-chain grant inactive");
  });

  void s5;
  void s6;
  void s7;
  void s2;

  const headEnd = await publicClient.getBlock();
  const elapsedS = (Date.now() - headStartAt) / 1000;
  const blocks = Number(headEnd.number - headStart.number);
  log(`block cadence: ${blocks} blocks in ${elapsedS.toFixed(0)} s wall = ${(elapsedS / Math.max(blocks, 1)).toFixed(2)} s/block (head ${headStart.number} -> ${headEnd.number}; chain clock advanced ${Number(headEnd.timestamp - headStart.timestamp)} s)`);
  log("---- SUMMARY ----");
  for (const r of results) {
    log(`${r.ok ? "PASS" : "FAIL"}  step ${r.n}  ${r.name}`);
  }
  log("---- EXECUTED TRANSACTIONS ----");
  for (const t of txLinks) {
    log(`${t.label}: ${tx(t.hash)}`);
  }
  log(`total wall time ${((Date.now() - started) / 1000).toFixed(1)} s`);
  process.exitCode = results.every((r) => r.ok) && results.length === 8 ? 0 : 1;
}

main().then(
  () => process.exit(process.exitCode ?? 0),
  (error: unknown) => {
    console.log(`FATAL ${short(error)}`);
    process.exit(2);
  },
);
