// HTTP check of a deployed Agei web app: wallet sign-in with a throwaway key, then DB-backed reads.
// Usage: node scripts/e2e/staging-check.mjs https://qie-agei-testnet.vercel.app
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const base = (process.argv[2] ?? "").replace(/\/$/, "");
if (!base) {
  console.error("usage: node scripts/e2e/staging-check.mjs <base-url>");
  process.exit(2);
}

const account = privateKeyToAccount(generatePrivateKey());
let cookie = "";
let failed = 0;

async function call(method, path, body) {
  const started = Date.now();
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      origin: base,
      ...(cookie ? { cookie } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { res, status: res.status, json, ms: Date.now() - started };
}

function check(name, ok, detail) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${detail}`);
  if (!ok) failed += 1;
}

const nonce = await call("POST", "/api/auth/nonce", { address: account.address });
check("nonce issued", nonce.status === 200 && typeof nonce.json?.message === "string", `HTTP ${nonce.status} ${nonce.ms}ms`);

const message = nonce.json?.message ?? "";
const signature = await account.signMessage({ message });
const verify = await call("POST", "/api/auth/verify", { address: account.address, message, signature });
const setCookie = verify.res.headers.getSetCookie?.()[0] ?? "";
check("verify signature -> session cookie", verify.status === 204 && setCookie.startsWith("agei_session="), `HTTP ${verify.status} flags=${setCookie.split(";").slice(1).map((x) => x.trim().split("=")[0]).join(",")}`);
cookie = setCookie.split(";")[0] ?? "";

const replay = await call("POST", "/api/auth/verify", { address: account.address, message, signature });
check("nonce replay rejected", replay.status >= 400 && replay.status < 500, `HTTP ${replay.status}`);

const session = await call("GET", "/api/auth/session");
check("session returns owner", session.status === 200 && String(session.json?.address).toLowerCase() === account.address.toLowerCase(), `HTTP ${session.status}`);

for (const path of ["/api/agents", "/api/actions", "/api/approvals", "/api/executions", "/api/integrations", "/api/analytics"]) {
  const r = await call("GET", path);
  check(`GET ${path}`, r.status === 200, `HTTP ${r.status} ${r.ms}ms`);
}

const unauth = await fetch(`${base}/api/agents`);
check("unauthenticated /api/agents is 401", unauth.status === 401, `HTTP ${unauth.status}`);

const quote = await call("POST", "/api/dex/quote", { tokenIn: "QUSDC", tokenOut: "WQIE", amountInAtomic: "1000000" });
check("dex quote (on-chain read)", quote.status === 200 || quote.status === 401, `HTTP ${quote.status} ${quote.ms}ms ${JSON.stringify(quote.json).slice(0, 120)}`);

const logout = await call("POST", "/api/auth/logout");
check("logout", logout.status < 400, `HTTP ${logout.status}`);

console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
