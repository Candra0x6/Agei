import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const chainId = 1983;
const run = JSON.parse(readFileSync(join(root, "broadcast", "DeployTestnet.s.sol", String(chainId), "run-latest.json"), "utf8"));

const byName = (name) => run.transactions.find((tx) => tx.contractName === name && tx.transactionType === "CREATE");
const receiptOf = (hash) => run.receipts.find((r) => r.transactionHash === hash);
const need = (name) => {
  const tx = byName(name);
  if (!tx) throw new Error(`missing ${name} in broadcast`);
  return tx;
};

const gateTx = need("AgeiGate");
const qusdcTx = need("TestQUSDC");
const wqieTx = need("TestWQIE");
const factoryTx = need("TestV2Factory");
const routerTx = need("TestV2Router");
const pairTx = run.transactions.find((tx) => tx.function === "createPair(address,address)");
const pair = pairTx?.additionalContracts?.[0]?.address;
if (!pair) throw new Error("pair address not found in broadcast");

const checksum = (address) => execFileSync("cast", ["to-check-sum-address", address]).toString().trim();
const gateReceipt = receiptOf(gateTx.hash);
const blockOf = (hash) => Number(BigInt(receiptOf(hash).blockNumber));
const timestampMs = Number(run.timestamp);

const record = {
  chainId,
  gate: checksum(gateTx.contractAddress),
  router: checksum(routerTx.contractAddress),
  factory: checksum(factoryTx.contractAddress),
  pair: checksum(pair),
  qusdc: checksum(qusdcTx.contractAddress),
  wqie: checksum(wqieTx.contractAddress),
  deployTxHash: gateTx.hash,
  deployBlock: Number(BigInt(gateReceipt.blockNumber)),
  deployedAt: new Date(timestampMs).toISOString(),
};

const txs = run.transactions.map((tx) => ({
  name: tx.contractName ?? tx.function,
  hash: tx.hash,
  address: tx.contractAddress ? checksum(tx.contractAddress) : null,
  block: blockOf(tx.hash),
}));

writeFileSync(join(root, "deployments", "testnet.json"), JSON.stringify({ ...record, transactions: txs }, null, 2) + "\n");

const tsPath = join(root, "..", "packages", "shared", "src", "network", "deployments.ts");
if (existsSync(tsPath)) {
  const current = readFileSync(tsPath, "utf8");
  const body = [
    "{",
    "  testnet: {",
    ...Object.entries(record).map(([key, value]) => `    ${key}: ${typeof value === "number" ? value : JSON.stringify(value)},`),
    "  },",
    "  mainnet: null,",
    "}",
  ].join("\n");
  const next = current.replace(/export const DEPLOYMENTS: Deployments = [\s\S]*?;\s*$/, `export const DEPLOYMENTS: Deployments = ${body};\n`);
  if (next === current) throw new Error("DEPLOYMENTS line not found in deployments.ts");
  writeFileSync(tsPath, next);
  console.log("updated " + tsPath);
}
console.log(JSON.stringify(record, null, 2));
