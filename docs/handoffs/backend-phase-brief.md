# Backend and contracts phase - common brief (read first, every agent)

PM, 2026-11-20. The user (Candra) said "go" to the backend and smart-contract phase. This file overrides `00-plan.md`, `01-contracts-chain.md` and `02-platform-backend.md` wherever they disagree; otherwise those files and `contracts.md` (v1.2) stay the source of truth. Repository: `/home/cn/Projects/Competition/Web3/Qie`.

## 1. What changed against the written plan

1. TESTNET FIRST. Network = QIE testnet, chain id 1983. Read `contracts.md` section 2a in full: facts, our test equivalents (`TestQUSDC`, `TestWQIE`, a minimal Uniswap V2 factory, pair and router), the `NetworkProfile` model and the testnet-to-mainnet switch checklist. No fork, no mainnet. Mainnet constants stay in the `mainnet` profile and are never broadcast to.
2. NO TESTS NOW. No Vitest or Foundry suites, no TDD. Verification is only: `forge build` is clean, the deploy script runs on testnet, one `tsc --noEmit` per package at the end of each role (2 GB heap), and the end-to-end smoke script (`scripts/e2e/smoke-testnet.ts`). Write code so it is testable later (pure functions, ports), and do not delete the seams the plan names. Each report lists what was NOT tested.
3. Postgres: embedded PGlite for dev, hosted Postgres by config: `DATABASE_URL` set means the `postgres` driver; unset means PGlite persisted at `AGEI_PGLITE_DIR` (default `.data/pglite`). The hosted provider (Supabase, Vercel Marketplace, other) is an open question for the user; do not choose one.
4. Scope for this phase: P0 only. The P1 nodes `qie_id`, `api_request`, `x402_call` stay in the catalogue (the UI shows them) but their server handlers return the typed error `validation_failed` with the message "<Node name> is not enabled on this deployment yet". Secrets API, HTTP facilitator wrappers, duplicate/delete, dry-run-as-agent are P1: skip.
5. Waiver: while the backend roles run, R2 may edit `apps/web/package.json` (workspace dependencies only) and `apps/web/next.config.ts` (`serverExternalPackages`, `transpilePackages`, nothing else). No R3 agent runs at the same time. R3's live-wiring pass comes after R2 reports.
6. Brand and spelling: "Agei". Package rename `@qie/web` to `@agei/web` is NOT done; dev command stays `pnpm --filter @qie/web dev -p 3100`; root scripts use path filters (`--filter ./apps/web`).

## 2. Secrets and funds (hard rules)

- Throwaway testnet keys exist in `/home/cn/Projects/Competition/Web3/Qie/.env.testnet` (gitignored by `.env.*`, mode 600). Variables: `DEPLOYER_PRIVATE_KEY`, `RELAYER_PRIVATE_KEY`, `OWNER_PRIVATE_KEY`, `AGENT_PRIVATE_KEY`, `*_ADDRESS` twins, `MASTER_KEY`, `SESSION_SECRET`. This overrides the older "never touch `.env*`" rule for exactly this file and exactly this use: scripts and processes LOAD it (`node --env-file=/home/cn/Projects/Competition/Web3/Qie/.env.testnet`, `tsx --env-file=...`, `set -a; . .env.testnet; set +a` inside one shell command, `forge script ... --private-key "$DEPLOYER_PRIVATE_KEY"`). Never `cat`, `echo`, print, log, write into a report or commit any value from it, and never copy it. Report only PUBLIC addresses. Never write a key into a source file, a doc, a test fixture or a response body.
- Deployer address `0x13e468d288a15486cD6365B6fb74Edb0568d0604`, relayer `0x48cC7e660E51c798ceF891E8270e75B8c202f981`, owner (smoke owner) `0x8c30394213Db5383a0E5139FE8D56ae8125DA552`, agent (smoke external delegate) `0xf59E999E40962fA22E4d8dca1035D7F1E2c3D64f`. The PM funds them from the public faucet (2 test QIE each per 24 h; the deploy script tops up relayer and owner from the deployer if needed). If the deployer has no balance when you need it, stop that branch and report; do not look for another faucet and never bypass any captcha, login or email.
- No mainnet transaction of any kind. A read-only call to a mainnet RPC is allowed.
- `.env.example` (committed) holds names with empty values only.

## 3. Machine rules (the user's laptop, about 15 GB RAM, under memory pressure)

- At most 2 implementer agents run at once. No anvil fork is needed (testnet is remote).
- Builds: `safebuild forge build` or `forge build -j 2`, `safebuild pnpm ...`; `export NODE_OPTIONS=--max-old-space-size=2048` for every Node, tsc, tsx or pnpm command. One `pnpm install` at a time (`pgrep -x pnpm` first). Do not run `next build`. Do not start, stop or restart the Next dev server (the user runs it on port 3100); do not run `next dev` yourself. Do not use `screen-nav`. No browser automation unless your handoff says so.
- Typecheck once per package at the end of the role, not after every edit.
- Never run `git add`, `git commit`, `git push`, `git init`, `git stash`, or a destructive git command.

## 4. Standing rules

English everywhere. No comments in code (Solidity included); the single exception is `// TEMPORARY — <what>; delete with <what>`. TypeScript strict: no `any`, no `@ts-ignore`, no `!` to hide a real nullable. No dependency outside `contracts.md` section 12 without asking the PM (report instead). Server Components by default. Next.js 16: read `apps/web/AGENTS.md` and the bundled docs in `apps/web/node_modules/next/dist/docs/` before touching any Next code. Write only inside your Owned paths; report cross-role needs and `contracts.md` changes instead of diverging. Use the installed skills your handoff names. If you hit a blocker that needs the user, stop that branch, finish what does not depend on it, and report it first in your final message.

## 5. Order and ownership in this phase

| Wave | Agent | Task | Owns |
|---|---|---|---|
| 1 | A: R2-M0 | root workspace, `@agei/shared` ported from `apps/web/src/lib/contracts/**` with the network profile concept | root files, `packages/shared/**`, `packages/server` stub |
| 1 | B: R1-M1 | Foundry project, `AgeiGate`, test equivalents, deploy script on testnet, spike results | `contracts/**`, `docs/research/spikes/r1-*.md` |
| 2 | B2: R1-M2 | `@agei/chain` | `packages/chain/**` |
| 2 | A2: R2-M1 | Drizzle schema and migrations, auth, integrations, components, actions API, engine and read adapters | `packages/server/**`, `apps/web/src/app/api/**` |
| 3 | A3: R2-M2 | executor, agents, approvals, MCP route, REST twin, facilitator and x402 provider, history | same |
| 4 | D: R4-lite | `scripts/e2e/smoke-testnet.ts`, run it, report the output | `scripts/e2e/**` |
| 4 | E: R3 | live wiring in `apps/web` behind `NEXT_PUBLIC_AGEI_MODE=live` | `apps/web/**` except `src/app/api/**` |

The PM reads each report and the files before releasing the next wave.
