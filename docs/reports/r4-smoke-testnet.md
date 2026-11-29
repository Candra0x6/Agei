# R4-lite report: end-to-end smoke on QIE testnet (chain 1983)

Date: 2026-11-20. Script: `scripts/e2e/smoke-testnet.ts` (+ `scripts/e2e/tsconfig.json`, `scripts/e2e/README.md`). Result of the final run: 8 of 8 steps PASS, exit code 0, 38.8 s wall time. `tsc --noEmit` on the script (2 GB heap) and on `@agei/chain` after the fix: clean. No secret was printed; no mainnet transaction; the user's dev server and `.data/pglite` were not touched (fresh PGlite directory per run under the scratchpad).

## How to run

```
NODE_OPTIONS=--max-old-space-size=2048 packages/chain/node_modules/.bin/tsx --env-file=.env.testnet --tsconfig scripts/e2e/tsconfig.json scripts/e2e/smoke-testnet.ts
```

The script imports `@agei/server` handler functions and calls them with real `Request` objects (cookie, Origin header), plus `handleMcp` for MCP JSON-RPC. `scripts/e2e/tsconfig.json` maps `@agei/*` and `viem` by path, so no install and no workspace change is needed. Root script `e2e:testnet` is R2's to add (not done).

## Fixes made (waiver)

1. File `packages/chain/src/chain.ts` (`createQieTransport`). Cause: viem 2.58 prepares every transaction with `eth_fillTransaction` first and uses the gas it returns. The QIE testnet nodes answer `eth_fillTransaction` with the bare intrinsic gas (21596 for an `approve`, which needs 46331), so every transaction sent through `@agei/chain` clients ran out of gas and reverted on chain (observed twice with the owner `approve`, gasUsed 21596, status 0). This would also have broken the relayer's `execute` submission and any wallet-fallback path built on these clients. `eth_estimateGas` on the same nodes is correct. Fix: the transport wrapper throws `MethodNotSupportedRpcError` for `eth_fillTransaction`, so viem marks it unsupported and falls back to the individual `estimateGas`, fee and nonce calls. Verified: prepared gas 46331, and all later transactions of the run mined with status 1. Security rules untouched.

No other backend defect needed a fix.

## Observations (not fixed)

- Block cadence is very irregular. First attempt: the chain produced no block for about 16 minutes (head stuck at 9864093 from 08:02 to about 08:18 UTC) while an owner transaction sat pending. Fourth run: 16 blocks in 391 s (24 s per block average, a 4-minute wait for the `setGrant`). Final run: 9 blocks in 36 s (about 4 s per block). A 120 s confirmation timeout is not enough during a stall; the script waits up to 25 minutes for its own owner transactions. The server's executor path (`waitForExecution`, `profile.confirmationTimeoutMs`) was not stressed with a stall, so `settlement_pending` is still untested.
- Flaky mirror in `sync`: in run 4 the `sync` response after `setGrant` listed the recipient (`recipients ["0x48cc..."]`), in the final run it answered `active` with `recipients []` although the on-chain allowlist was set (the transfer to that recipient later succeeded, the Gate enforces the real list). Likely cause: the fallback RPC served `getLogs` from a node a block behind the node that served `grantOf`. The mirror is not the source of truth, but the UI would show an empty recipient list until the next `sync`. Suggest R2 re-reads events up to the receipt block or re-syncs after a short delay; not changed because the cause is not proven and the fix touches the sync design.
- `POST /api/agents/:id/revoke` returns the agent with `status: "active"` and `keyState: "revoked"` until the owner's `revokeAll` is synced (as designed in contracts.md section 8).
- The tool name of an action comes from the slug, so action names must be exactly "Pay invoice" and "Swap to QIE" to give `pay_invoice` and `swap_to_qie`.

## Untested by this smoke

`settlement_pending` on a confirmation timeout and its reconciliation; the facilitator and paid x402 flow (settle, idempotent replay); `external` delegate mode; `regenerate-key`; REST twin `/api/a/...` with an agent key; `swap` over-cap approval (only transfer was queued); `approval_queue_full` (5 open); approval expiry; window roll-over and `over_limit_period` after several calls; a recipient outside the allowlist (`payee_not_allowed`) and other decision-table rejections on chain; slippage floor revert; concurrent executions and relayer nonce handling; the `postgres` driver; the real HTTP server, Next/Turbopack bundle and the 120 s `maxDuration`; the QIE Wallet typed-data path (the owner signature here is a local viem account); `readGrantEvents` range halving; mainnet anything.

## Evidence of each step (final run)

| Step | Result | Evidence |
|---|---|---|
| 1 connect | PASS | nonce and personal_sign, 204 and cookie `agei_session` (HttpOnly), session address equals the owner |
| 2 integrations | PASS | qie_wallet, qusdc `connected` after the owner `approve(Gate, 0.50)` and refresh, on-chain allowance 0.500000, qiedex connected |
| 3 actions | PASS | both created, drafted, dry-run (write node `simulated`), published v1, tool names `pay_invoice`, `swap_to_qie` |
| 4 grant | PASS | agent `pending_chain`, `setGrant` mined, sync `active`, permissions allowance 0.50 and remaining 0.10 |
| 5 transfer | PASS | tools/list = 2 actions + 2 built-ins; 0.03 QUSDC executed, recipient +0.03, Executed event resourceId = keccak(executionId, "pay") |
| 6 swap | PASS | 0.05 QUSDC to WQIE executed, owner WQIE +0.3120 (minOut 0.3105, equals the event `amountOut`), Gate QUSDC and WQIE balances 0 |
| 7 over cap | PASS | 0.20 gives `pending_approval` (reason `over_limit_per_tx`), exactly one pending approval, owner signs typed data, approve gives executed with tx, recipient +0.20; second 0.20 rejected by the owner, balance unchanged, none pending |
| 8 revoke | PASS | key revoked off-chain, `revokeAll` mined, sync `revoked`, old key gets HTTP 401 unauthorized, on-chain grant inactive |

## Full console output of the final run (public data only)

```
[   2.2s] network testnet chain 1983; gate 0x9138a9acc463e9d33490d983472749a223c04a3f; owner 0x8c30394213Db5383a0E5139FE8D56ae8125DA552; recipient 0x48cC7e660E51c798ceF891E8270e75B8c202f981
[   2.2s] throwaway PGlite dir /tmp/claude-1000/-home-cn-Projects-Competition-Web3-Qie/83addfb4-bf88-4474-a87f-0ee6d6d02ce4/scratchpad/e2e-pglite-1795163585105
[   2.5s] head block 9864214 at chain time 2026-11-20T08:32:59.000Z
[   2.5s] STEP 1 connect: sign in with nonce and personal_sign
[   6.2s]       nonce 1622a889... run 1795163585105; cookie flags: Path,HttpOnly,SameSite,Max-Age
[   6.2s]       session address 0x8c30394213Db5383a0E5139FE8D56ae8125DA552
[   6.2s] PASS 1 connect: sign in with nonce and personal_sign
[   6.2s] STEP 2 integrations: qie_wallet, qusdc (approve 0.50), qiedex
[   6.3s]       qie_wallet connected
[   6.6s]       qusdc before approve: connected
[   6.9s]       approve 0.50 QUSDC sent https://testnet.qie.digital/tx/0xe30e95add48852619226ab3bb8ad6a6bf45fad2017855ef997eeb9b66ad044f9
[  11.9s]       approve 0.50 QUSDC mined in block 9864217
[  12.0s]       qusdc after approve: connected
[  12.1s]       on-chain allowance to Gate 0.500000 QUSDC
[  12.2s]       qiedex connected
[  12.2s] PASS 2 integrations: qie_wallet, qusdc (approve 0.50), qiedex
[  12.2s] STEP 3 build and publish pay_invoice and swap_to_qie; dry run each
[  12.4s]       pay_invoice dry run succeeded, nodes trigger:succeeded,pay:succeeded,respond:succeeded, simulated 1
[  12.5s]       pay_invoice published v1 tool pay_invoice
[  12.8s]       swap_to_qie dry run succeeded, nodes trigger:succeeded,swap:succeeded,respond:succeeded, simulated 1
[  12.9s]       swap_to_qie published v1 tool swap_to_qie
[  12.9s] PASS 3 build and publish pay_invoice and swap_to_qie; dry run each
[  12.9s] STEP 4 set grant: create agent, setGrant tx, sync, permissions
[  13.0s]       agent c613ee76-d02b-4479-aeab-8e675ff0bdac delegate 0xd4c3b52e52d77fcfca0b6533b642b7720e17a149 status pending_chain, key shown once (prefix agei_live_kMam)
[  13.4s]       setGrant sent https://testnet.qie.digital/tx/0x13761440ffddfcae9c69d74c7aafaf6d555f24a3cf116fc8f20806ad603b0810
[  16.7s]       setGrant mined in block 9864218
[  17.0s]       sync -> active, recipients []
[  17.1s]       permissions: allowance 0.500000, remaining 0.100000, balance 999.720000
[  17.1s] PASS 4 set grant: create agent, setGrant tx, sync, permissions
[  17.1s] STEP 5 MCP tools/list and a transfer through the Gate within limits
[  17.1s]       tools: agei_check_approval, agei_get_permissions, pay_invoice, swap_to_qie
[  21.3s]       status executed tx https://testnet.qie.digital/tx/0xafdcdffee2e1d65aedb5044435caf328bb1f4f8202c6f273a4cd58db5ab690c5
[  21.4s]       recipient QUSDC 0.230000 -> 0.260000 (+0.030000)
[  21.4s]       Executed event: agent=delegate, owner ok, amount 0.030000, resourceId 0xa24adcdf18e68731... matches keccak(executionId, "pay")
[  21.4s] PASS 5 MCP tools/list and a transfer through the Gate within limits
[  21.4s] STEP 6 swap through the Gate within limits
[  26.5s]       status executed tx https://testnet.qie.digital/tx/0x626633e5f4e145131279e0cd0ff02adbf6639ca7d36e8708b47dfd3e6bdccb43
[  26.6s]       owner WQIE 0.3120 -> 0.6241 (+0.3120); pre-quote 0.3120, minOut 0.3105
[  26.8s]       Gate residue: QUSDC 0.000000, WQIE 0.0000
[  26.8s] PASS 6 swap through the Gate within limits
[  26.8s] STEP 7 over cap: pending approval, owner signs and approves; second one rejected
[  27.3s]       pending_approval id 68438c0d-85cb-4e32-ab11-1fec4fb33a1b
[  27.3s]       exactly one pending approval, reason over_limit_per_tx
[  27.3s]       agei_check_approval -> "pending"
[  27.4s]       owner signed Intent typed data (agent field = owner 0x8c30394213db5383a0e5139fe8d56ae8125da552)
[  29.7s]       approval executed tx https://testnet.qie.digital/tx/0xff7c3ecf23cb5e267511e2adcb279c5e37672e9c1eb28955e3b25949b4eb702d; recipient +0.200000 QUSDC
[  33.1s]       second over-cap rejected, recipient balance unchanged (0.460000), no pending approvals left
[  33.1s] PASS 7 over cap: pending approval, owner signs and approves; second one rejected
[  33.1s] STEP 8 revoke: off-chain key, revokeAll tx, sync, old key gets 401
[  33.1s]       revoke -> status active keyState revoked
[  33.3s]       revokeAll(delegate) sent https://testnet.qie.digital/tx/0xad99bc00b3316f74f4edb0896dc193bb6c1fa426b786586664ca2ea681f050b5
[  38.2s]       revokeAll(delegate) mined in block 9864223
[  38.7s]       sync -> revoked
[  38.7s]       old key tools/list -> HTTP 401 {"error":{"code":"unauthorized","message":"This key was revoked."}}
[  38.8s]       on-chain grant inactive
[  38.8s] PASS 8 revoke: off-chain key, revokeAll tx, sync, old key gets 401
[  38.8s] block cadence: 9 blocks in 36 s wall = 4.04 s/block (head 9864214 -> 9864223; chain clock advanced 39 s)
[  38.8s] ---- SUMMARY ----
[  38.8s] PASS  step 1  connect: sign in with nonce and personal_sign
[  38.8s] PASS  step 2  integrations: qie_wallet, qusdc (approve 0.50), qiedex
[  38.8s] PASS  step 3  build and publish pay_invoice and swap_to_qie; dry run each
[  38.8s] PASS  step 4  set grant: create agent, setGrant tx, sync, permissions
[  38.8s] PASS  step 5  MCP tools/list and a transfer through the Gate within limits
[  38.8s] PASS  step 6  swap through the Gate within limits
[  38.8s] PASS  step 7  over cap: pending approval, owner signs and approves; second one rejected
[  38.8s] PASS  step 8  revoke: off-chain key, revokeAll tx, sync, old key gets 401
[  38.8s] ---- EXECUTED TRANSACTIONS ----
[  38.8s] approve 0.50 QUSDC: https://testnet.qie.digital/tx/0xe30e95add48852619226ab3bb8ad6a6bf45fad2017855ef997eeb9b66ad044f9
[  38.8s] setGrant: https://testnet.qie.digital/tx/0x13761440ffddfcae9c69d74c7aafaf6d555f24a3cf116fc8f20806ad603b0810
[  38.8s] pay_invoice 0.03 (Gate): https://testnet.qie.digital/tx/0xafdcdffee2e1d65aedb5044435caf328bb1f4f8202c6f273a4cd58db5ab690c5
[  38.8s] swap_to_qie 0.05 (Gate): https://testnet.qie.digital/tx/0x626633e5f4e145131279e0cd0ff02adbf6639ca7d36e8708b47dfd3e6bdccb43
[  38.8s] pay_invoice 0.20 (owner-approved): https://testnet.qie.digital/tx/0xff7c3ecf23cb5e267511e2adcb279c5e37672e9c1eb28955e3b25949b4eb702d
[  38.8s] revokeAll(delegate): https://testnet.qie.digital/tx/0xad99bc00b3316f74f4edb0896dc193bb6c1fa426b786586664ca2ea681f050b5
[  38.8s] total wall time 38.8 s
```
