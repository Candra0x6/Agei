# R3-live-2 report: live mode finished (chain port, agents, approvals, history, dex, mcp)

Date: 2026-11-20. Role: R3 (Frontend), milestone 2. Result: `tsc --noEmit` in `apps/web` shows no error under `src/`; the only errors are the 32 stale generated `.next/types` entries (known). tsc ran twice (the first run only to count errors), no lint, build, tests or dev server. Port 3100 was down, so no read-only GET.

## What changed
- `lib/ports/live/chain.ts` (new): `ChainPort` over `@agei/chain`. Lazy viem public client from the profile (`createQiePublicClient`). Reads: `getBlockNumber`, `readBalances`, `readAllowance`, `readGrant` (on-chain snapshot plus recipients and output assets taken from the server's `Agent.grant`, matched by delegate address, because the Gate cannot enumerate its allowlists). Builders are the `@agei/chain` ones, so the summary shown before the wallet prompt comes from them. `simulate` and `waitForReceipt` are the `@agei/chain` functions; a receipt timeout becomes `settlement_pending`, raw RPC failures become `rpc_unavailable`. `deployment` is the profile gate (`mock: false`).
- `lib/ports/live/{agents,approvals,history,mcp}.ts` (new): agents (list, create `{ agent, key }`, patch, permissions, sync, revoke, regenerate-key, tools), approvals (list, prepare, approve, reject), executions (list with filters, get), analytics, `POST /api/dex/quote`, MCP over JSON-RPC (`tools/list`, `tools/call`). All responses validated with the `@agei/shared` zod schemas.
- Approve with a still-pending result: if the approve response is `pending` with a `txHash`, the adapter polls `GET /api/approvals?status=all` every 2 s for up to 100 s and returns the settled Approval; past that it throws `settlement_pending`.
- Typed data: the wallet port already JSON-stringifies `message`; decimal strings go through `eth_signTypedData_v4` unchanged.
- `lib/ports/index.ts`: live mode now builds wallet, chain, api and mcp entirely from live adapters. Every `// TEMPORARY` line is gone; `fallback-session.ts` (mock session seeding and the `agei.live-fallback.v1` persist key) is deleted and `api.ts` no longer touches the mock store.
- Secrets (P1): live `secrets` rejects with the same "Secrets is not enabled on this deployment yet." (`validation_failed`); `duplicate` and `remove` for actions are unchanged.
- MCP URL: `McpStatus` and `KeyStage` use `Agent.mcpUrl` (new `url` prop on `KeyStage`, passed from the create and permissions sheets); `mcpUrlFor` is removed. Mock mode shows the same value because the mock `agentView` already sets `mcpUrl`.
- Test connection: new `api.agents.tools(id)` (`GET /api/agents/:id/tools`) replaces the mock-only `probeConnection` import in the monitor dashboard; the mock implements it with `probeConnection`. `ConnectionProbe` moved to `lib/ports/types.ts`.
- Banner: `components/monitor/live-status-banner.tsx` (live mode only) shows (1) the profile is not ready (missing gate or tokens), (2) the server network differs from the app network, (3) the wallet is connected but there is no server session, with a Sign in button. The server network is learned from the `Chain: <name> <id>` line of the nonce message; `auth.nonce` also throws `wrong_network` with a clear message when it differs, so sign-in stops before a signature is requested (`lib/ports/live/server-network.ts`).

## Flow order (unchanged, now live)
Create: POST /api/agents (delegate address) -> wallet `setGrant` -> POST sync. Edit: `setGrant` plus `setRecipient/setAssetOut(false)` removals -> sync. Revoke: POST revoke -> wallet `revokeAll` -> sync. Approvals: prepare -> wallet `signTypedData` -> approve. Wallet rejection and RPC errors reach the UI as `wallet_rejected` and `rpc_unavailable` and use the existing copy.

## Network configuration
Both `NEXT_PUBLIC_QIE_NETWORK` (client) and `QIE_NETWORK` (server) default to `testnet` in `selectedNetwork` (`@agei/shared`), so leaving both empty gives chain 1983. Names to list in `.env.example` (R2's file): `QIE_NETWORK`, `NEXT_PUBLIC_QIE_NETWORK` (both already present in the root `.env.example`). Caveat: in the browser only `NEXT_PUBLIC_*` values exist, so server-side overrides `QIE_RPC_URLS`, `QIE_CHAIN_ID`, `GATE_ADDRESS` and the token and router overrides do not reach the client; the client uses the deployments record. Use the same network and do not override addresses on the server only.

## Deviations
1. Added `agents.tools` to `ApiPort` (the contract has the route, the port lacked it).
2. `readGrant` lists come from the server agent list, not from events in the browser (no `getLogs` scans from the browser).
3. `waitForReceipt` timeout throws `settlement_pending` (the mock threw `rpc_unavailable`).
4. The live chain builders throw `internal_error` ("AgeiGate is not ready") if the profile has no gate; `buildRevokeAll` runs during render in the revoke dialog, so a deployment without a gate would surface that in the error boundary. The banner explains it first.
5. `McpPort` is implemented (JSON-RPC fetch with the bearer) but nothing in the UI calls it; the Test connection button uses `agents.tools`, because the key is never kept.

## Ports still falling back to mock
None. Secrets is unimplemented (P1) and rejects with the "not enabled" error; it does not touch the mock.

## Not tested
A real QIE Wallet popup flow (connect, switch, `eth_sendTransaction`, `eth_signTypedData_v4` with decimal strings), browser CORS for the QIE RPC endpoints from the page (viem calls them directly), a real round trip of every route (no dev server), zod strictness against real payloads (a mismatch surfaces as `internal_error` with details), polling after a slow approve, `GET /api/agents/:id/tools` against the real route, the banner states visually, and mock mode in a browser after these edits.

## Manual check list (testnet)
1. Both env names unset or `testnet`; start the dev server on 3100 with the testnet env and `NEXT_PUBLIC_AGEI_MODE=live`.
2. Open /monitor, connect the QIE Wallet on QIE Testnet (1983), sign in. No banner should show; with the wallet connected but signed out the "No Agei session" banner shows.
3. Approve QUSDC from the allowance dialog and confirm the allowance updates.
4. Add an agent (managed), continue to wallet, sign `setGrant`; confirm the card goes `active` after sync. Reject the wallet prompt once to see the rejection copy.
5. Copy the Claude Code command from the key stage (URL must be the server's `mcpUrl`), run it in Claude Code, press Test connection.
6. Trigger a call over the cap, open the approval, sign it in the wallet; confirm the approval turns `executed` with a tx hash (also wait through a slow confirmation).
7. Revoke the agent: key revoked first, then the wallet `revokeAll`, then the card shows revoked.
