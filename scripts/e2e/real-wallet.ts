// One real mainnet journey for wallet N from ~/.config/agei/real-wallets.json against the live app.
// Usage: tsx --env-file=.env.mainnet --tsconfig scripts/e2e/tsconfig.json scripts/e2e/real-wallet.ts <index>
// Resumable: progress is kept in ~/.config/agei/real-state.json so a rerun skips finished steps.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { privateKeyToAccount } from "viem/accounts";
import type { Address, Hex } from "viem";

process.env.QIE_NETWORK = "mainnet";
const BASE = (process.env.AGEI_E2E_BASE_URL ?? "https://qie-agei-mainnet.vercel.app").replace(/\/$/, "");
const DIR = join(homedir(), ".config", "agei");
const WALLETS = join(DIR, "real-wallets.json");
const STATE = join(DIR, "real-state.json");

type Obj = Record<string, unknown>;
type State = Record<string, { agentId?: string; agentKey?: string; delegate?: string; actionIds?: string[]; done?: string[]; txs?: { label: string; hash: string }[] }>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (m: string) => console.log(`[${new Date().toISOString()}] ${m}`);
function o(v: unknown, w: string): Obj {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error(`${w} is not an object`);
  return v as Obj;
}
function s(v: unknown, w: string): string {
  if (typeof v !== "string") throw new Error(`${w} is not a string`);
  return v;
}

async function main(): Promise<void> {
  const chain = await import("@agei/chain");
  const shared = await import("@agei/shared");
  const idx = Number(process.argv[2]);
  const wallets = JSON.parse(readFileSync(WALLETS, "utf8")) as { i: number; address: Address; key: Hex }[];
  const me = wallets[idx];
  if (!me) throw new Error(`no wallet ${idx}`);
  const next = wallets[(idx + 1) % wallets.length]!;
  const owner = privateKeyToAccount(me.key);
  const ownerAddr = owner.address;
  const qusdc = shared.TOKENS.QUSDC.address;
  const wqie = shared.TOKENS.WQIE.address;
  const publicClient = chain.createQiePublicClient();
  const walletClient = chain.createQieWalletClient(owner);
  const state: State = existsSync(STATE) ? (JSON.parse(readFileSync(STATE, "utf8")) as State) : {};
  const st = (state[String(idx)] ??= { done: [], txs: [] });
  st.done ??= [];
  st.txs ??= [];
  const save = () => writeFileSync(STATE, JSON.stringify(state, null, 1), { mode: 0o600 });
  const done = (k: string) => st.done!.includes(k);
  const mark = (k: string) => {
    st.done!.push(k);
    save();
  };

  let cookie = "";
  async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: { origin: BASE, ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    let parsed: unknown = text;
    try {
      parsed = text.trim() === "" ? null : JSON.parse(text);
    } catch {
      /* keep text */
    }
    return { status: res.status, body: parsed, res };
  }
  const need = (r: { status: number; body: unknown }, status: number, w: string) => {
    if (r.status !== status) throw new Error(`${w}: HTTP ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
  };
  async function send(label: string, req: { to: Address; data: Hex }) {
    const hash = await walletClient.sendTransaction({ to: req.to, data: req.data });
    const receipt = await chain.waitForReceipt(publicClient, hash, { timeoutMs: 300_000 });
    if (receipt.status !== "success") throw new Error(`${label} reverted ${hash}`);
    st.txs!.push({ label, hash });
    save();
    log(`${label} ${shared.explorerTxUrl(hash)}`);
    return hash;
  }

  log(`wallet ${idx} ${ownerAddr}, next ${next.address}`);

  // 1 sign in
  const n = await call("POST", "/api/auth/nonce", { address: ownerAddr });
  need(n, 200, "nonce");
  const message = s(o(n.body, "nonce").message, "message");
  const signature = await owner.signMessage({ message });
  const v = await call("POST", "/api/auth/verify", { address: ownerAddr, message, signature });
  need(v, 204, "verify");
  cookie = (v.res.headers.getSetCookie()[0] ?? "").split(";")[0] ?? "";
  if (!cookie.startsWith("agei_session=")) throw new Error("no session cookie");

  // 2 integrations + approve
  if (!done("integrations")) {
    need(await call("POST", "/api/integrations/qie_wallet/connect", {}), 200, "connect qie_wallet");
    need(await call("POST", "/api/integrations/qusdc/connect", {}), 200, "connect qusdc");
    await send("approve 0.05 QUSDC", chain.buildApprove({ amount: shared.parseQusdc("0.05") }));
    let status = "";
    for (let i = 0; i < 10 && status !== "connected"; i += 1) {
      const rr = await call("POST", "/api/integrations/qusdc/refresh", {});
      need(rr, 200, "refresh qusdc");
      status = s(o(rr.body, "view").status, "status");
      if (status !== "connected") await sleep(3000);
    }
    if (status !== "connected") throw new Error(`qusdc ${status}`);
    need(await call("POST", "/api/integrations/qiedex/connect", {}), 200, "connect qiedex");
    mark("integrations");
  }

  // 3 actions
  if (!done("actions")) {
    st.actionIds = [];
    const specs = [
      { name: "Pay invoice", description: "Pay an invoice in QUSDC to an allowed recipient", graph: shared.payInvoiceGraph() },
      { name: "Swap to QIE", description: "Swap QUSDC to QIE on QIEDEX within the grant", graph: shared.swapToQieGraph() },
    ];
    for (const spec of specs) {
      const created = await call("POST", "/api/actions", { name: spec.name, description: spec.description });
      need(created, 201, `create ${spec.name}`);
      const action = o(created.body, "action");
      const id = s(action.id, "id");
      need(await call("PUT", `/api/actions/${id}/draft`, { graph: spec.graph, baseRevision: Number(action.revision ?? 0) }), 200, `draft ${spec.name}`);
      need(await call("POST", `/api/actions/${id}/publish`, {}), 200, `publish ${spec.name}`);
      st.actionIds.push(id);
    }
    mark("actions");
  }

  // 4 agent + grant
  if (!done("grant")) {
    const grant = {
      token: qusdc,
      perTxLimit: shared.parseQusdc("0.01").toString(),
      periodLimit: shared.parseQusdc("0.02").toString(),
      periodSeconds: 86_400,
      expiresAt: Math.floor(Date.now() / 1000) + 7 * 24 * 3600,
      templates: ["transfer", "swap"],
      recipients: [next.address],
      recipientAllowlistOn: true,
      assetsOut: [wqie],
      maxSlippageBps: 100,
    };
    const created = await call("POST", "/api/agents", { label: "Payments agent", delegateMode: "managed", allowedActionIds: st.actionIds, grant });
    need(created, 201, "create agent");
    const body = o(created.body, "created");
    const agent = o(body.agent, "agent");
    st.agentId = s(agent.id, "id");
    st.agentKey = s(body.key, "key");
    st.delegate = s(agent.delegateAddress, "delegate");
    save();
    await send("setGrant", chain.buildSetGrant({ agent: st.delegate as Address, grant: grant as never }));
    const synced = await call("POST", `/api/agents/${st.agentId}/sync`, {});
    need(synced, 200, "sync");
    if (o(synced.body, "synced").status !== "active") throw new Error(`agent status ${String(o(synced.body, "synced").status)}`);
    mark("grant");
  }

  // 5 agent calls over MCP
  const mcpPath = `/api/mcp/${ownerAddr.toLowerCase()}`;
  const auth = { authorization: `Bearer ${st.agentKey}` };
  async function tool(name: string, args: Obj, id: number): Promise<string> {
    const r = await call("POST", mcpPath, { jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }, auth);
    need(r, 200, `tools/call ${name}`);
    const result = o(o(r.body, "rpc").result, "result");
    const sc = o(result.structuredContent, "sc");
    if (result.isError === false) return s(sc.transaction, "transaction");
    const err = o(sc.error, "error");
    if (err.code === "settlement_pending") return s(err.transaction, "transaction");
    throw new Error(`${name} failed: ${JSON.stringify(sc).slice(0, 300)}`);
  }
  if (!done("pay")) {
    const hash = (await tool("pay_invoice", { to: next.address, amount: "0.005" }, 3)) as Hex;
    const rc = await chain.waitForReceipt(publicClient, hash, { timeoutMs: 300_000 });
    if (rc.status !== "success") throw new Error("pay_invoice reverted");
    st.txs!.push({ label: "pay_invoice 0.005", hash });
    log(`pay_invoice ${shared.explorerTxUrl(hash)}`);
    mark("pay");
  }
  if (!done("swap")) {
    const hash = (await tool("swap_to_qie", { amount: "0.005" }, 4)) as Hex;
    const rc = await chain.waitForReceipt(publicClient, hash, { timeoutMs: 300_000 });
    if (rc.status !== "success") throw new Error("swap reverted");
    st.txs!.push({ label: "swap_to_qie 0.005", hash });
    log(`swap_to_qie ${shared.explorerTxUrl(hash)}`);
    mark("swap");
  }
  log(`wallet ${idx} finished`);
}

main().catch((e) => {
  console.error(`FAILED: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
