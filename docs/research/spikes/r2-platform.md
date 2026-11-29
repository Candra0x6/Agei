# R2 platform spikes (R2-M0)

Date of all entries: 2026-11-20. Author: R2.

## S-R2-2: x402 codec, reuse `@x402/core` or hand-write

- Command: `npm view @x402/core version` returned 2.31.0 (the version approved in contracts.md section 12). The package was NOT installed and its types were NOT read.
- Result: the codec already exists as hand-written code in `packages/shared/src/x402.ts` (ported from `apps/web/src/lib/contracts/x402.ts`, about 130 lines): zod schemas for `PaymentRequirements`, `PaymentRequired`, `PaymentPayload`, `SettlementResponse`, `VerifyResponse`, and `encodeHeader`/`decodeHeader` (standard Base64 of UTF-8 JSON, zod-validated, `PortError` `validation_failed` on bad input).
- Reasons for keeping it hand-written: (1) the wire shape carries the custom scheme value `extra.assetTransferMethod: "qie-gate"` and a 12-field Intent payload that stock `@x402/evm` types do not model, so stock types would be wrapped or cast anyway; (2) `@agei/shared` must stay client-safe and tiny (zod plus viem for the ABI helpers only), and `@x402/core` pulls server-side dependencies; (3) the UI mock layer already builds against these exact schemas; (4) `network` is typed `eip155:${number}` (zod `templateLiteral`) and derived from the active network profile, which a stock type would pin to a literal.
- Decision: hand-written codec in `@agei/shared`. `@x402/core` is not a dependency. Revisit only if a stock client must be supported (not planned).

## S-R2-4: Vercel function limits and `maxDuration`

- Command: skill `vercel:vercel-functions` (Vercel docs as bundled, plugin 0.50.0), read 2026-11-20. The user's plan is unknown; both plans recorded.
- Result (Fluid Compute, default for new projects since 2025-04-23):

| | Hobby | Pro |
|---|---|---|
| Default duration | 300 s | 300 s |
| Maximum duration | 300 s | 800 s (1800 s extended beta, per function only) |
| Memory / CPU | 2 GB / 1 vCPU fixed | Standard 2 GB / 1 vCPU or Performance 4 GB / 2 vCPU |
| Regions | single | up to 3 |
| Request/response body | 4.5 MB | 4.5 MB |
| Bundle | 250 MB uncompressed | 250 MB uncompressed |

- Edge runtime is not used: the routes run on Node.js (`export const runtime = "nodejs"` per contracts.md section 8; the skill notes omitting it is equivalent). On Next.js 16.3+ edge is unsupported anyway.
- Decision: `export const maxDuration = 30` on MCP, REST, test, approval and executor routes. It is far below both plans' limits, so the plan question does not block. Rationale: challenge, verify, settle and run need about 3.6 s on mainnet but the testnet has irregular block production (confirmation timeout 90 s in the testnet profile), so settlement may exceed 30 s; the executor then returns `settlement_pending` with the hash and reconciles later by `resourceId` instead of holding the function. If a route must wait for a confirmation on testnet, raise that single route to 120 s (allowed on both plans). The engine run budget (25 s wall time) stays under the 30 s target.

## S-R2-5: PGlite plus Drizzle (not installed yet)

- Commands: `npm view @electric-sql/pglite version` 0.5.17; `npm view drizzle-orm version` 0.45.4; `npm view drizzle-kit version` 0.31.11; `npm view postgres version` 4.1.1 (2026-11-20).
- Intended packages, exact pins at R2-M1 install time (re-check with `npm view`): `@electric-sql/pglite@0.5.17`, `drizzle-orm@0.45.4` (driver `drizzle-orm/pglite` for dev, `drizzle-orm/postgres-js` for `DATABASE_URL`), `drizzle-kit@0.31.11` (dev), `postgres@4.1.1`. PGlite lives in `dependencies` of `@agei/server` because it is the dev and default driver, loaded by a dynamic import only when `DATABASE_URL` is unset.
- `pg_advisory_xact_lock` on PGlite: PGlite is the real PostgreSQL engine compiled to WASM, so the function exists and the statement succeeds. It runs as a single connection, so it cannot demonstrate cross-connection mutual exclusion. This was reasoned from how PGlite is built; it was NOT executed or confirmed against the PGlite docs in this milestone (no package installed, no network docs read). Decision: the relayer submit path calls `pg_advisory_xact_lock` unchanged on both drivers; exclusion is only meaningful on hosted Postgres. PGlite dev runs serialize anyway (single process, single connection). A real two-connection lock test needs a Docker Postgres and is deferred; verify in R2-M1 with a one-line `select pg_advisory_xact_lock(1)` on PGlite.
- Migrations: Drizzle generates plain SQL for Postgres; the same files apply on PGlite and hosted Postgres. Not tested yet.

### S-R2-5 result (R2-M1, 2026-11-20)

- Installed and pinned: `@electric-sql/pglite@0.5.17`, `drizzle-orm@0.45.4`, `drizzle-kit@0.31.11` (dev), `postgres@4.1.1`, `jose@6.2.18`, `tsx@4.23.15` (dev). One `pnpm install`; pnpm added `@electric-sql/pglite@0.5.17` to `minimumReleaseAgeExclude` by itself (release-age gate), and wrote an `allowBuilds` placeholder for `esbuild` (drizzle-kit and tsx dependency) that made every `pnpm run` fail its deps check until it was set to `false` (esbuild resolves its prebuilt platform package, tsx and drizzle-kit run without the postinstall).
- `pg_advisory_xact_lock` on PGlite: EXECUTED on PGlite 0.5.17 (PostgreSQL engine in WASM). `select pg_advisory_xact_lock(42)` inside `begin` succeeds, `pg_try_advisory_xact_lock(42)` in the same session returns `true` (the lock is re-entrant for the holder, as in Postgres), and the call also succeeds inside `db.transaction`. PGlite is a single connection, so it cannot demonstrate cross-connection exclusion; mutual exclusion is real only on hosted Postgres. Decision: no table-row fallback is needed. `withOwnerLock(key, fn)` (`packages/server/src/db/lock.ts`) opens a transaction, runs `pg_advisory_xact_lock(hashtextextended(key, 0))` and hands the transaction to `fn`; a driver switch would be a change in that one function. Gotcha for R2-M2: inside `fn` use ONLY the `tx` argument. On PGlite a query issued through the shared `getDb()` while the transaction holds the connection waits for it and would deadlock.
- Drizzle plus PGlite: `drizzle-orm/pglite` and `drizzle-orm/postgres-js` both satisfy `PgDatabase<PgQueryResultHKT, typeof schema>`, so repositories are written once against `Db`. The migrator of each driver applied `drizzle/0000_init.sql` on a fresh PGlite directory and a second open applied nothing (idempotent). The hosted `postgres` driver path was NOT exercised (no `DATABASE_URL`).
- PGlite on disk is single-process: two processes must not open the same directory at the same time (Next dev and a script share the directory only one after the other).

## S-R2-1: `mcp-handler` 2.4.0 or a hand-written JSON-RPC route (R2-M2, 2026-11-20)

- Commands: `npm view mcp-handler version` = 2.4.0, `npm view @modelcontextprotocol/server version` = 2.4.0 (also 1.32.2 for the old `sdk` name, not used). `npm pack mcp-handler@2.4.0` into the scratchpad and read `dist/index.d.ts` (nothing installed in the repository).
- Findings: `createMcpHandler(initializeServer: (server: McpServer) => void, options)` returns `(request: Request) => Response`. The init callback receives only the server, not the request, so a per-request tool list computed from the bearer would need an `AsyncLocalStorage` side channel plus `withMcpAuth`. The package needs `next`, `@vercel/otel`, `@opentelemetry/api` and `@modelcontextprotocol/server` as peers and ships a CLI (`chalk`, `commander`) and experimental webhook/subscription machinery we do not use.
- Decision: hand-written handler in `packages/server/src/mcp/handler.ts` (about 250 lines including tool results): `initialize` (echoes a supported `protocolVersion`, else 2025-06-18), `notifications/*` (202), `ping`, `tools/list` (computed on every call from the agent row, `ttlMs: 0`, `cacheScope: "private"`), `tools/call`. No MCP dependency was added; `@modelcontextprotocol/*` stay unused in R2 (R4 uses the client in `agent-cli`). Reasons: deterministic per-request tools without a context hack, fewer dependencies, exact control of the typed results and of 401 before any tool is listed. The wire format follows the JSON response mode of streamable HTTP (a single `application/json` response, no SSE, GET and DELETE answer 405).
- Not verified: a real MCP client (Claude Code, the TypeScript client) against the route; only raw JSON-RPC requests were sent to the handler function.

## S-R2-7 result: managed delegate key (R2-M2, 2026-11-20)

- Derivation as built (`packages/server/src/keys/delegate-key.ts`): `hkdf-sha256(ikm = MASTER_KEY bytes, salt = ownerAddressBytes(20) || utf8(agentId), info = "agei/delegate/v1", 32 bytes)`; if the value is 0 or at or above the secp256k1 order, retry with `info = "agei/delegate/v1/<attempt>"` (up to 16 attempts, never reached in practice). Deterministic for one (owner, agentId), different per agent (checked).
- Signing: `signIntentWithAccount` from `@agei/chain` with the derived `PrivateKeyAccount`. Checked against the deployed testnet Gate with a read-only `eth_call` of `execute` through `simulateExecute`: the derived key's signature passes the signature check and stops at the grant check (`policy_revoked`, no grant exists yet); a tampered intent gives `invalid_signature`. No transaction was sent. The full on-chain acceptance (with a grant) is for agent D's smoke.
