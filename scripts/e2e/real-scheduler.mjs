import { readFileSync, writeFileSync, existsSync, appendFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { homedir } from "node:os";
const D = `${homedir()}/.config/agei`;
const REPO = "/home/cn/Storage/Projects/Competition/Web3/Qie";
const SCHED = `${D}/schedule.json`;
const LOG = `${D}/scheduler.log`;
const log = (m) => appendFileSync(LOG, `[${new Date().toISOString()}] ${m}\n`);
const END = Date.parse("2026-11-30T21:00:00Z");
if (!existsSync(SCHED)) {
  const start = Date.now() + 15 * 60_000;
  const n = 24, minGap = 10 * 60_000;
  const span = END - start - n * minGap;
  const cuts = Array.from({ length: n }, () => Math.random() * span).sort((a, b) => a - b);
  const sched = cuts.map((c, k) => ({ i: k + 1, at: Math.round(start + c + k * minGap), done: false, tries: 0 }));
  writeFileSync(SCHED, JSON.stringify(sched, null, 1));
}
const run = (i) => new Promise((res) => {
  const p = spawn("packages/chain/node_modules/.bin/tsx", ["--env-file=.env.mainnet", "--tsconfig", "scripts/e2e/tsconfig.json", "scripts/e2e/real-wallet.ts", String(i)], { cwd: REPO, env: { ...process.env, NODE_OPTIONS: "--max-old-space-size=2048" } });
  p.stdout.on("data", (d) => log(`w${i} ${d.toString().trim()}`));
  p.stderr.on("data", (d) => log(`w${i} ERR ${d.toString().trim().slice(0, 400)}`));
  p.on("close", (c) => res(c === 0));
});
while (true) {
  const sched = JSON.parse(readFileSync(SCHED, "utf8"));
  const job = sched.find((j) => !j.done && j.tries < 3);
  if (!job) { log("all done"); break; }
  const wait = job.at - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, Math.min(wait, 60_000)));
  if (job.at > Date.now()) continue;
  log(`start wallet ${job.i}`);
  const ok = await run(job.i);
  job.tries += 1;
  if (ok) job.done = true; else job.at = Date.now() + 15 * 60_000;
  writeFileSync(SCHED, JSON.stringify(sched, null, 1));
  log(`wallet ${job.i} ${ok ? "ok" : "failed try " + job.tries}`);
}
