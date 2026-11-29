# R3-live-1 report: shared contracts re-export, testnet profile in the UI, live adapters

Date: 2026-11-20. Role: R3 (Frontend), milestone 1. Result: `tsc --noEmit` in `apps/web` shows no error under `src/`. The only errors are stale generated `.next/types/validator.ts` entries (known, not mine). tsc ran twice, not once: the first run exposed a type error in the mock, the second confirmed the fix.

## What changed

### G1: `@agei/shared` is the single source
- `apps/web/src/lib/contracts/index.ts` is now `export * from "@agei/shared"` plus `export * from "@agei/shared/network"` (shared's index does not export the network module, so `getProfile`, `NETWORK_PROFILES`, `explorerTxUrl`, `explorerAddressUrl` come from the subpath). All 19 duplicated files were deleted. Nothing imported a `lib/contracts/<file>` subpath, so no import changed.
- The six test files moved to `_archive/obsolete-tests/web-contracts/` (they import `./x` and no longer run there).
- Shared is a superset of the old copy. Differences that matter: chain constants are getters over the profile (`CHAIN.id` is 1983 on testnet, `CHAIN.name` is "QIE Testnet"), `Agent.mcpUrl` is required, `x402` network is any `eip155:<n>`.
- One call-site adaptation: `mocks/agent-records.ts` `agentView` now sets `mcpUrl` (`MOCK_STUDIO_ORIGIN/api/mcp/<owner>`). UI code still derives the URL with `mcpUrlFor`; switching it to `agent.mcpUrl` belongs to the agents wiring.
- `apps/web/package.json` gains `@agei/chain` (`workspace:*`). Nothing imports it yet.

### Network profile in the UI (mock mode unchanged in behaviour)
Every hard-coded 1990, "QIE Mainnet" and `eip155:1990` literal in `src/` now derives from `CHAIN` (profile): landing live-feed and ledger vocabulary, sign-in copy, network banner, revoke dialog, tx-flow and wallet-action errors, and the mocks (calls, engine, fixtures, approvals, integrations, records, wallet). `GateDeployment.chainId` is `number`. The mock chain's displayed Gate address is the profile gate (testnet deployment) when it exists, flagged `mock: true`; the allowance dialog says "(simulated on this device)" in that case and keeps "(mock, not deployed yet)" when the profile has no gate. Mock internals (typed-data domain, calldata) still use `MOCK_GATE`. The chain pill, wrong-network banner and explorer links already read `CHAIN` and the profile, so they now say Testnet 1983 by default.

### Live adapters (`apps/web/src/lib/ports/live/**`, new)
- `api-error.ts`: `ApiError extends PortError`. Maps `{ error: { code, message, details } }` to a `PortError` with the server code (unknown code falls back by HTTP status), keeps `status` and `details`, so `describeError` and the builder store's 409 handling (`details.currentRevision`) work unchanged. Fetch failures become `network_error`; `AbortError` passes through.
- `http.ts`: `credentials: "include"`, `cache: "no-store"`, base `NEXT_PUBLIC_APP_BASE_URL` (optional, default same origin) plus `/api`. Every JSON response is validated with the `@agei/shared` zod schema.
- `api.ts`: auth (nonce, verify 204, logout, session where 401 means `null`), components, integrations (list, connect, disconnect, refresh), actions (list, create, get, saveDraft PUT with `baseRevision`, patch), publish (publish, pause, resume, unpublish, versions), and `test`, an async generator that reads the NDJSON stream, validates each line with `traceEventSchema`, yields the same `TraceEvent`s as the mock, honours the abort signal, and errors if the stream ends without `done`.
- `wallet.ts`: a real injected-wallet `WalletPort` (needed for sign-in): EIP-6963 discovery (`me.qiewallet` preferred, then `window.qie`, then `window.ethereum`), `eth_requestAccounts`, `personal_sign` (hex), `eth_signTypedData_v4`, `eth_sendTransaction`, `accountsChanged` (empty list means disconnected) and `chainChanged`. `switchChain` calls `wallet_switchEthereumChain` and on 4902 `wallet_addEthereumChain` with chain id, name, RPC list and explorer from the profile.
- `fallback-session.ts`: see Deviations 2 and 3.
- `lib/ports/index.ts`: `createPorts()` returns mock ports unless `NEXT_PUBLIC_AGEI_MODE=live`; `ApiError` is re-exported.

## Deviations
1. A live `WalletPort` was added although the task listed only API adapters: without it nobody can `personal_sign` in live mode.
2. Live mode keeps the mock world as the fallback backend, and the mock API requires a mock session. After a real sign-in (and when `session()` finds a cookie) the live auth adapter seeds the mock world with a session for the same address; logout or 401 clears it. Fallback ports therefore start from an empty world for that address.
3. `prepareMockFallback()` switches the mock store's persist key to `agei.live-fallback.v1` in live mode so the real address never overwrites a mock-mode world under `qas.mock.v1`.
4. Chain fallback: `buildApprove`, `buildSetGrant`, `buildRevokeGrant`, `buildRevokeAll`, `buildSetRecipient`, `buildSetAssetOut` and `buildTransfer` throw `not_wired` in live mode. Reason: the mock builders target the fake `MOCK_GATE`, and the live wallet would send that to the real testnet. Reads and `simulate` stay mock.
5. `duplicate` and `remove` (P1, no routes) reject with `validation_failed` "... is not enabled on this deployment yet." instead of falling back.
6. `pnpm exec tsc` triggered pnpm's workspace link step once, which linked `@agei/chain` into `apps/web/node_modules`. The lockfile at the root may have changed; a root `pnpm install` is needed anyway for CI with `--frozen-lockfile`.
7. The `@agei/chain` dependency is declared but unused, so `transpilePackages` in `next.config.ts` is not extended yet.

## Still on mock in live mode (one `// TEMPORARY` line each in `lib/ports/index.ts`)
chain (reads, simulate, receipts; writes blocked), agents, approvals, executions and history, analytics, dex quote, secrets, mcp.

## Not tested
Nothing was run in a browser; the dev server on port 3100 was down, so no read-only curl either. Not exercised: the live wallet against a real QIE Wallet (discovery timing, 4902 add-chain path, `personal_sign` hex encoding accepted by the wallet), the full sign-in round trip against the routes, NDJSON parsing against the real stream (chunk boundaries), the 409 conflict path end to end, publish and versions DTO parsing (a strict zod mismatch surfaces as `internal_error` with `details`), reduced-motion and layout (no visual change was made), mock mode in a browser after the string changes. No lint, no build, no tests.

## What R2 must provide next
- Routes for agents (list, create, patch, permissions, sync, revoke, regenerate-key, tools), approvals (list, prepare, approve, reject), executions and analytics, `POST /api/dex/quote`, MCP route, and secrets if P1 lands. Each swaps one fallback line.
- A live `ChainPort` source: either `@agei/chain` reads imported in the browser or server routes for balances, allowance and grant state. Needs a decision from the PM: the `QIE_NETWORK` (server) and `NEXT_PUBLIC_QIE_NETWORK` (client) must select the same network, otherwise the UI and the API disagree on chain id and addresses.
- `Origin` check note: same-origin `fetch` sends it, so no change needed unless the app is served behind a different public origin than the request origin; then set `APP_BASE_URL` consistently.
