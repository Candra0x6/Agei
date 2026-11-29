# 02 - Platform Backend (role R2)

Agent type: `general-purpose`. Rewritten 2026-11-20 for Agei. Deadline 23:59 CET 2026-11-30. This is the critical path: integrations, the engine, the executor, agents, approvals, MCP tools and x402 are all yours. Read "Standing rules" in `docs/handoffs/00-plan.md` section 15 first.

> TESTNET-FIRST ADDENDUM (2026-11-20, PM): read `docs/handoffs/backend-phase-brief.md` and `contracts.md` section 2a before this file. They override this file where they disagree: the network is the QIE testnet (chain 1983) with our own test equivalents behind a `NetworkProfile`; there is no fork and no mainnet broadcast; no test suites in this phase (only compile, deploy, `tsc`, and the testnet smoke script); P1 nodes return a typed "not enabled" error.

## Context - read first

1. `docs/handoffs/contracts.md` in full. Everything in it that is not a Gate internal is yours to implement or consume: sections 1 (layout; you own the workspace root), 3 and 4 (the Gate and the executor decision table you implement against), 5 (x402), 6 (integrations, nodes, adapters, engine seam), 7 (errors), 8 (HTTP API), 9 (MCP tools), 10 (data model), 11-15.
2. `docs/research/06-qiedex-and-integrations.md`: sections 1-5 (router, pool, fee, quoting, the API's limits), 7 (QIE ID interfaces), 9 (fallbacks).
3. `docs/research/02-x402-and-spend-permissions-on-qie.md` sections 1-4: why stock x402 cannot work with QUSDC, the original Gate design, the threats.
4. `docs/research/03-mcp-hosting-and-agent-connection.md`: protocol 2026-07-28, `mcp-handler` 2.x, bearer keys, engine limits, SSRF, risks. Where it describes per-action publishing and connection keys, `contracts.md` sections 8 and 9 supersede it.
5. `docs/research/04-builder-architecture-and-stack.md` sections 4 (graph and engine contract), 6 (auth and wallet flow), 7 (deployment, relayer nonce safety, RPC hygiene).
6. `docs/research/01-qie-chain-and-ecosystem.md` sections 2, 3, 5.
7. `docs/PRD.md` sections 6, 7, 8.
8. The frontend phase's code (finished 2026-11-20, on mocks) is your behavioural reference for the shapes the UI consumes: `apps/web/src/lib/contracts/**` (types, validator, catalogue, `agents.ts`, `dex.ts`, `gate.ts`, examples, money, x402 codec, error copy), `apps/web/src/lib/ports/types.ts`, and `apps/web/src/mocks/**` (mock engine, executor, Gate model, agents, approvals, facilitator, seeds). Read them; do not edit them (they are R3's). Port what you need into `@agei/shared` and evolve it to `contracts.md` v1.1. Also read `docs/handoffs/frontend-phase-shared-layer.md` and the section "UI v1.1 delta" below.
Next.js 16 differs from your training data. Before writing a route handler read the bundled docs in `apps/web/node_modules/next/dist/docs/` (the `next` package is not visible from the repository root in a monorepo) and use the `work:nextjs-app-router` skill.

## Tools - skills and MCP

Load by name before the work they cover:
- `mattpocock-skills:tdd`: engine, executor, approvals and facilitator are built test-first at their seams.
- `work:typescript-types`: zod-first types, validate at the boundary, derive types from schemas, illegal states unrepresentable (the graph, `ExecutionResult`, `ErrorCode`, `ExecutorResult`).
- `work:reuse-first`: inventory the workspace and the UI-phase contracts before adding a helper.
- `work:nextjs-app-router`, `vercel:nextjs`: route handlers, runtime, dynamic rendering.
- `vercel:vercel-functions`: read the CURRENT function duration and memory limits for the user's plan before choosing `maxDuration`; record numbers in your spike file.
- `vercel:env-vars`, `vercel:vercel-storage`: env conventions and the pooled Postgres connection on Vercel.
- `supabase:supabase-postgres-best-practices`: schema, indexes, pooled connections (Supabase is used only as Postgres, not for Auth).
- `security-review`, `code-review`, `review-edge-case-hunter`: run on the auth flow, key derivation, the executor, approvals and the facilitator before you report each done.
- `mattpocock-skills:diagnosing-bugs`: when a test fails for a reason you cannot explain in one sentence.
- MCP: `vercel` (deployment status, build and runtime logs) when debugging a preview deployment. No Supabase or Railway MCP is configured; do not assume one.
Avoid every Stellar and Solana skill, Privy, Reown, ERC-4337, Permit2, Hardhat.

## Owned paths

- Root workspace files: `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml` (generated), `tsconfig.base.json`, `eslint.config.mjs`, Vitest config, `.gitignore`, `.nvmrc`, `.env.example` (they exist from the UI phase; you extend them).
- `packages/shared/**`, `packages/server/**` (including `packages/server/drizzle/**` migrations).
- `apps/web/src/app/api/**` (route handlers only; thin, they call `@agei/server`).
- `docs/research/spikes/r2-*.md`, `docs/reports/r2-*.md`.
Not yours: `apps/web/**` outside `src/app/api/**` (R3, including `apps/web/package.json`; when `apps/web` needs a workspace dependency such as `@agei/server`, ask the PM, who routes it to R3), `packages/chain/**` and `contracts/**` (R1), `examples/**`, `scripts/e2e/**`, CI, README (R4).

## Responsibilities

- The workspace packages and `@agei/shared` v1 (first, by 14:00 on 2026-11-21: R3 and R4 wait for it).
- Integrations: the catalogue, per-owner connections, status reads, the five adapters.
- The engine (pure `execute()`), node validation and the graph rules.
- Actions: autosave, publish (immutable versions with `requirements`), pause, resume, unpublish.
- Agents: managed delegate derivation, bearer keys, grant mirror, sync, revoke.
- The executor and the approval queue.
- MCP: the owner-level route, dynamic tool generation, built-in tools; the REST twin; the facilitator and the x402 provider flow.
- History, analytics numbers, reconciliation; Secrets (P1).

## Scope

### In scope
- Workspace root and the package stubs for `shared` and `server` (first deliverable, R2-M0).
- Zod schemas and DTOs in `@agei/shared`; x402 codec; error enum; the integration and component catalogue.
- The engine and the adapters for `qie_wallet`, `qusdc`, `qiedex` and `http_x402` (P0), `qie_id` (P1).
- Drizzle schema and migrations per `contracts.md` section 10; wallet sign-in; ownership checks; rate limits.
- The executor, relayer submit path with a Postgres advisory lock, idempotency by `resourceId`, approvals, the MCP and REST routes, the in-process facilitator.
### Out of scope
- Any UI, styling or React (R3). Contract code, ABI, typed-data builders, transaction builders, swap quote internals (R1: call them through `@agei/chain`). The agent CLI, e2e script, CI, README (R4).
- OAuth authorization server, SSE resumability, sessions, Redis, a second deployable, a message queue, multi-hop swaps, native QIE transfers, loops and long-running workflows, MCP carriage of x402 payloads, an MCP Connector node, an email system.

## Objectives

1. The demo path works end to end on the fork and then on mainnet: connect integrations, build and publish, create an agent with a grant, the agent transfers and swaps through the Gate, an over-cap call becomes an approval that the owner signs, revoke stops the agent, and a second wallet's agent pays a published action through x402.
2. The engine is pure, safe by construction (no `eval`, secrets by reference, SSRF guard when `api_request` ships) and tested at its seam.
3. The executor never moves funds outside the on-chain grant, never holds the owner's key, and never exposes a delegate key.

## Requirements

### Spikes (first, P0 unless tagged; write command, date and outcome to `docs/research/spikes/r2-platform.md`)
- S-R2-1: `mcp-handler@2.4.0` with `@modelcontextprotocol/server@2.4.0` in `packages/server` and an `apps/web` route: compiles, answers `initialize`/`tools/list`/`tools/call`; how the tool context exposes `authInfo`; whether a tool list can be computed per request from the bearer (dynamic tools); whether 2025-era and 2026-07-28 clients are both served. Decision and fallback: if the library cannot compute tools per request, write the JSON-RPC handler directly on the route (about 200 lines).
- S-R2-2: read `node_modules/@x402/core` types; reuse its codec or hand-write about 150 lines in `@agei/shared`. Record the reason.
- S-R2-4: current Vercel function limits for the user's plan (ask the PM what plan); choose `maxDuration` (target 30 s: challenge, verify, settle about 3.6 s, run).
- S-R2-5: the test database: PGlite with Drizzle for route and repository tests; migrations apply on PGlite and on a real Postgres; whether PGlite supports `pg_advisory_xact_lock` (else test the lock on Docker Postgres).
- S-R2-6 (P1): reading the QIE MCP server with `@modelcontextprotocol/client@2.4.0` (it answers protocol 2025-06-18; confirm the client negotiates down); record the real `qie_resolve_name` output (research 06 section 7 has the shape).
- S-R2-7: HKDF derivation of a secp256k1 key from `MASTER_KEY`, owner address and agent id (rejection sampling), signing the Intent with `@agei/chain` `signIntentWithAccount`, and the Gate accepting it on the fork. Record the derivation parameters (`contracts.md` section 4).

### Shared package (P0, R2-M0)
`@agei/shared` v1 per `contracts.md` sections 5-10: error enum and `errorStatus`, `errorCopy` (plain-English messages shared by server and UI), node types and configs, `validateGraph` with the new rules, the integration and component catalogue (`IntegrationDescriptor`, `ComponentDescriptor` with `integration` and `moves`), DTOs (`Action`, `ActionVersion` with `requirements`, `Agent`, `AgentPermissions`, `Approval`, `IntegrationView`, `ExecutionSummary` and `ExecutionDetail` extended), the x402 codec. Port from `apps/web/src/lib/contracts/**` and keep the existing export names where they still mean the same thing so R3's swap is mechanical. R3 consumes this package on the same day.

### Engine (P0) - test seam: `execute(graph, input, ports)`
Implement the seam in `contracts.md` section 6. One table-driven Vitest suite at the seam covers: every node happy and unhappy path; template resolution (closed namespaces `trigger`, node outputs, `secret`; unresolved reference is `template_unresolved`; no `eval`, no prototype access); condition branching with skipped nodes traced; per-node timeout, wall-time, node-count and payload budgets each giving its typed error; graph validation including `payment_after_work`, `write_node_limit`, `work_after_write`, `payment_with_write`, `integration_not_connected`; redaction (a secret value never appears in `trace`, `output`, errors); the executor outcomes (executed, `pending_approval` stops the run and downstream nodes do not run, rejected with each code); the paid path (no node runs before settlement; `payment_required` with `requirements`; `settlement_pending` surfaces the transaction); the QIE Wallet node with a fake `rpc` port (official WQIE only); the QIEDEX quote with a fake `dex` port; dry-run mode (write nodes return `simulated: true` and never call `executor.submit`).

### Integrations and adapters (P0)
`GET /api/integrations`, `connect`, `disconnect`, `refresh`, `GET /api/components` per `contracts.md` sections 6 and 8. The `qusdc` status reads the on-chain allowance to the Gate (`readExposure`); `connected` when above zero. Adapters: `qie-wallet` (RPC reads of QIE, QUSDC, WQIE), `qusdc` (the Transfer template through the executor), `qiedex` (quote from `quoteSwap`, with the QIEDEX API as optional enrichment behind a 2 s timeout and a small per-instance cache; swap through the executor), `http-x402` (`x402_payment`; `api_request` and `x402_call` are P1). `qie-id` (P1): the QIE MCP `qie_resolve_name` first, `resolveQieId` second; `address: null` for unregistered names; Trust Score is always `{ available: false, reason: "not available on QIE yet" }`, never a number.

### Executor and approvals (P0)
Implement the decision table of `contracts.md` section 4 exactly, with each outcome covered by a test (against the fork where it is a chain outcome). Managed delegate keys: derive per `contracts.md` section 4, never store, never log, never return; only the address is stored. Build the Intent with `@agei/chain`, sign, `simulateExecute`, submit from the relayer (`RELAYER_PRIVATE_KEY` read from `process.env` in exactly one module, never logged, never in a response) under a Postgres advisory lock, wait 1 confirmation, read the `Executed` event; on timeout return `settlement_pending` and reconcile by `resourceId`. Approvals: create on over-cap; at most 5 open per agent; `prepare` fixes `validAfter = now - 60` and `validBefore = now + 600` and returns the typed data (`agent = owner`); `approve` verifies that the signature recovers to the owner and that the owner is the session address, re-checks allowance and balance, simulates, submits, records the transaction, completes the Execution with `approvedByOwner: true`; `reject`; expiry on read. A test proves: owner B cannot read, prepare, approve or reject owner A's approval; a signature from the wrong account is refused; an approved intent cannot be replayed.

### Agents (P0)
`POST/GET/PATCH /api/agents`, `sync`, `revoke`, `regenerate-key`, `GET /api/agents/:id/permissions` per `contracts.md` section 8. Keys `agei_live_<32 random bytes base64url>`, SHA-256 at rest, constant-time compare, optional expiry, `lastUsedAt` on use, revoke effective on the next call. `sync` reads the chain (`grantOf`, allowlists, `remainingInWindow`) and mirrors it; the database never decides enforcement. A revoked key or a grant not active on chain is refused before any tool runs.

### MCP and REST (P0)
`POST /api/mcp/:ownerKey`: bearer required; GET and DELETE 405; generated tools per `contracts.md` section 9 (sorted, deterministic, description lines from the agent's own grant, annotations), the two built-in tools, results for success, typed error and pending approval; rate limit 60 per minute per key; body cap 256 KB; both transports call the same executor and engine. `POST /api/a/:ownerKey/:actionSlug` per section 8 (paid actions speak x402 and need no bearer; free ones need an allowed agent key; a fund-moving action answers 202 on `pending_approval`).

### Facilitator, x402 provider and idempotency (P0)
`verify`, `settle`, `supported` per `contracts.md` section 5 (Intent v1, `kind 0` only, hygiene checks). Challenge table with unique `resourceId`; the same `resourceId` twice returns the recorded result and never runs or charges twice (a test sends the same payload twice and from two concurrent requests and shows one `Executed` event and one Execution); the lookalike WQIE is rejected as `unsupported_token`; each payment-outcome error code of section 7 has a test that triggers it against the fork.

### History (P0) and the rest
`GET /api/executions` (with `agentId`), `GET /api/executions/:id`, `GET /api/analytics`: rows for every run (test, REST, MCP) with caller, agent, status, node usage, payment status, `via`, transaction hash; a redaction test proving secrets, bearer keys and private values never appear in any response; pending payments and approvals reconciled against the chain when read.
- Actions: `PUT /api/actions/:id/draft` with `baseRevision`; the graph validated on write; publish refuses on `validateGraph` failure and on an unconnected integration; `requirements` derived from the graph; editing the draft never touches a published version.
- Test run: NDJSON stream, `dry_run` only.
- P1: Secrets (AES-256-GCM, names only returned), `api_request` with the SSRF guard (https only; resolve DNS through `ports.http.resolve`; reject private, loopback, link-local, unique-local, multicast, carrier-grade NAT, documentation and cloud-metadata ranges for IPv4 and IPv6 including IPv4-mapped; connect to the resolved address; redirect cap 3 with the check repeated; 1 MB response cap; decimal, octal and hex literals, `localhost` aliases, `@` userinfo tricks and redirects to private addresses each a named test), `x402_call`, `qie_id`, duplicate and delete actions, the HTTP facilitator wrappers, dry run as a given agent.

### UI v1.1 delta (2026-11-20: the UI was built first on mocks; the backend adapts to it)
Read `docs/handoffs/frontend-phase-brief.md` and `frontend-phase-shared-layer.md` (the map of the finished UI layer) and `contracts.md` "Changelog v1.1". The executable reference of every shape is `apps/web/src/lib/contracts/**`, `apps/web/src/lib/ports/types.ts` and `apps/web/src/mocks/**` (mock Gate model `gate-core.ts`, executor and agents in `api.ts`, `engine.ts`, `monitor-sim.ts`, DEX math `lib/contracts/dex.ts`, seeds `presets.ts`). Port, do not edit. Concretely:
- P0 `@agei/shared`: port `lib/contracts/**` with the same export names (`R3` swaps its folder for re-exports the day you publish). New exports the UI already uses: `INTEGRATIONS`, `COMING_SOON`, `integrationForNode`, `missingRequirements`, `withLocks`, `canAddNode` (with the write-node refusal), `requirementsOfGraph`, `Agent`, `AgentGrantParams`, `AgentPermissions`, `Approval`, `AgentTool`, `SwapQuote`, `ExecutionSpec`, `ExecutorResult`, `ExecutorDecision`, `approvalReasonCopy`, `specTitle`, `quoteQusdcToWqie` and the pool math (`amountOutFor`, `minOutFor`, `priceImpactBpsFor`), the error copy table. The four graph problems (`write_node_limit`, `work_after_write`, `payment_with_write`, `integration_not_connected`) are already implemented with human messages: keep the codes and messages.
- P0 routes the UI needs beyond v1: `POST /api/dex/quote` (public, per-IP limit, from `quoteSwap`), `GET /api/agents/:id/tools` (session; same computation as `tools/list`), `GET /api/components` public with `locked` entries.
- P0 behaviour the UI depends on: dry-run write nodes return the real output shape with `status: "simulated"` and `transaction: null`; `prepare` refuses with `no_allowance` or `insufficient_balance` before signing; `pending_chain` agents can regenerate their key and cannot call tools until `sync` sees an active grant; `sync` rebuilds recipient and asset lists from Gate events; `Agent.mcpUrl`; `Approval` cap snapshot fields; `ExecutionSummary.approvalId` and `summary`; `approval_queue_full` only when the call would otherwise queue.
- Seed parity: the demo path of `docs/ui-flow.md` (preset `demo-ready`: five integrations connected, allowance 0.50, actions `pay_invoice` and `swap_to_qie`, agent "Treasury bot" with 0.05 per call, 0.10 per day, one allowlisted recipient, WQIE allowed, one pending approval of 0.20 QUSDC) must be reproducible on the fork by `scripts/e2e` (R4) through your API; it is the acceptance script for the live demo. Wallet Insight (paid) is the second published action only in the `busy` preset.

### Test seam summary
Engine seam and the executor and facilitator against the anvil fork (Vitest with `pnpm fork:up` running; fork-dependent suites live in `packages/server/test/fork/` and are skipped with a clear message when the fork is absent). Route handlers tested with PGlite at the boundary for ownership and secrecy. No tests of internals, no mocks of your own modules.

## Dependencies

- First: nothing. R2-M0 is the first thing anywhere (due 2026-11-21 14:00): R3 swaps its contracts folder to `@agei/shared` and R4 and R1 need `packages/*` in the workspace.
- From R1: `@agei/chain` (`simulateExecute`, `submitExecute`, `decodeGateError`, `readExposure`, `readGrant`, `quoteSwap`, `resolveQieId`, `signIntentWithAccount`, token constants), `pnpm fork:up` and `pnpm fork:fund`, the Gate ABI at the freeze (2026-11-22 18:00), the deployed address after 2026-11-23. Until the mainnet deployment exists, develop against a fork-deployed Gate through `GATE_ADDRESS`.
- From R3: nothing blocks you. R3 consumes your DTOs and routes; until a route lands it runs on mocks built from `contracts.md`.
- From the user: the Vercel project and `DATABASE_URL`, `SESSION_SECRET`, `MASTER_KEY`, `RELAYER_PRIVATE_KEY` set in Vercel (never visible to you); the plan tier.
- Feeds: R3 (DTOs, routes, catalogue), R4 (REST twin and MCP route for `agent-cli`, the facilitator for review, routes for `pnpm e2e:fork`).

## Constraints

- No comments in code (only the one-line `// TEMPORARY — <what>; delete with <what>`).
- TypeScript strict, no `any`, no `@ts-ignore`, no non-null assertion to hide a nullable. Zod at every boundary; derive types from schemas.
- Server code is stateless between requests; any in-memory cache must be safe to lose. No background workers: reconciliation happens on read or on the next call.
- Never read, write or echo `.env*` or any key. Delegate keys exist only in memory for the duration of one signing call. The relayer holds gas money only and is never the deployer key. Local development uses anvil test keys.
- Pin exact versions; the lockfile is generated. Dependencies only from `contracts.md` section 12; installs one at a time (`pgrep -x pnpm`).
- Do not touch R3's paths; if the UI needs a field you do not expose, change `contracts.md` through the PM, not the DTO silently.
- Do not weaken a security rule to make a test pass. No unauthenticated route besides the ones listed in `contracts.md` section 8.
- Never `git add`, commit or push, and never `git init` again (the repository was initialised on 2026-11-20; the user commits). Memory: one Next dev server at a time across all roles and the user's server on 3100 is theirs; you test with Vitest and route-handler calls; run `pnpm build` at most once per milestone (builds are auto-throttled).
- Each milestone report lists what was verified and how, what failed, and requested `contracts.md` changes.

## Deliverables

R2-M0 (2026-11-21 14:00, P0): `pnpm-workspace.yaml` with `packages/*` and `examples/*`, the root `package.json` scripts of `contracts.md` section 14 (use path filters such as `--filter ./apps/web`; the package rename `@qie/web` and root `qie-agent-studio` to `@agei/web` and `agei` is a separate later step the user will request, and the dev command stays `pnpm --filter @qie/web dev -p 3100` until then), `packages/shared` v1 and a `packages/server` stub that typecheck, `.env.example` with the names of section 13, `docs/research/spikes/r2-platform.md` with S-R2-1, S-R2-2, S-R2-4, S-R2-5.
R2-M1 (2026-11-22, P0): Drizzle schema and migrations; auth; integrations and components API; actions API with publish validation; engine core and the P0 adapters' reads (`qie_wallet`, `qiedex_quote`); the engine suite; the ownership test.
R2-M2 (2026-11-23, P0): executor (decision table, delegate derivation, relayer path against the fork Gate), agents API, approvals API, MCP route with generated tools and the built-ins, publish and versions; S-R2-7; MCP Inspector lists the tools (record the result; the Claude Code step may need the user: record the exact command and what the user should see).
R2-M3 (2026-11-25, P0): facilitator and x402 provider (REST), challenge and idempotency, typed-error tests, executor against the mainnet Gate once deployed; the fork integration suite green; first real mainnet transfer and swap done by the user's agent.
R2-M4 (2026-11-26, P0): History and analytics numbers, reconciliation, the redaction test, human-readable error messages across the demo path.
R2-M5 (P1, only after the PM confirms the P0 demo path is green on mainnet): `qie_id`, `x402_call`, `api_request` with the SSRF suite and Secrets, duplicate and delete, HTTP facilitator wrappers, dry run as a given agent. Order by judging value: `qie_id` first.

## Acceptance criteria

1. `pnpm typecheck`, `pnpm lint` and `pnpm test` pass from the root; output pasted in the report.
2. The engine suite covers every item under Engine; the redaction test fails if a secret string appears anywhere in a result.
3. The ownership test passes: owner B cannot read or modify owner A's actions, versions, agents, approvals, integration connections, secrets or executions through any route (list every route tried in the test name).
4. Publish creates an immutable version: a test edits the draft after publish and asserts the version bytes and the `tools/list` output did not change.
5. `tools/list` through `POST /api/mcp/:ownerKey` with a valid agent key lists exactly the agent's allowed published actions plus the two built-ins, with the money lines drawn from that agent's grant; a wrong, expired or revoked key gets 401 `unauthorized`; an action not in `allowedActionIds` is absent; the MCP Inspector lists them (record the result).
6. On the fork: a managed agent's Transfer within caps executes and `Executed` shows the right `resourceId`; a Swap executes with `amountOut >= minOut`; an over-per-call and an over-daily call return `pending_approval` and create exactly one Approval each; approving with the owner's signature executes and completes the Execution; rejecting executes nothing; a revoked grant, an expired grant, a missing template, a disallowed recipient, a disallowed asset, no allowance and insufficient balance each return their typed code and move nothing.
7. No downstream node runs after a write node goes pending (a test asserts the trace).
8. On the fork: an unpaid call to a paid action returns 402 whose `PAYMENT-REQUIRED` decodes to the shape of `contracts.md` section 5; a signed Intent from `signIntentWithAccount` settles; one `Executed` event and one Execution exist; the same payload sent twice and concurrently never runs or charges twice; each payment-outcome error code is demonstrated once.
9. No secret, bearer key, delegate key, private key or `MASTER_KEY` value appears in any History response, trace or log line (the test greps its own output for sentinel values).
10. `docs/research/spikes/r2-platform.md` records S-R2-1, 2, 4, 5, 7 (and 6 if run) with command, date, result and the decisions taken.
11. Every endpoint in `contracts.md` section 8 marked P0 exists with the documented request and response; deviations are listed in the report and have a PM-approved `contracts.md` change.
