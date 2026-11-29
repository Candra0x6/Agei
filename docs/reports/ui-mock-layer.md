# Mock layer: Phase 2 handover (agent S2)

Written 2026-11-19. Covers `apps/web/src/lib/{config.ts,contracts,ports,hooks,queries}`, `apps/web/src/mocks`, `apps/web/src/app/providers.tsx`. Spec: `docs/handoffs/03b-mock-layer-spec.md`.

## 1. Verification (real output, run under the heavy lock)

| Command | Result |
|---|---|
| `pnpm --filter @qie/web test` | 13 files, 168 tests passed |
| `pnpm --filter @qie/web typecheck` (`next typegen && tsc --noEmit`) | clean |
| `pnpm --filter @qie/web lint` (`eslint .`, whole app) | clean |
| `next build` | not run (not allowed for S2) |

Greps (all empty except the permitted one):
- `@/mocks` outside `src/mocks/**`: only `src/app/providers.tsx` (permitted). `src/lib/ports/index.ts` reaches the mocks with a relative import (`../../mocks/create-mock-ports`) because it is the declared switch, see section 6.
- `fetch(`, `XMLHttpRequest`, `WebSocket`, `window.ethereum`, `window.qie` in `src/mocks`: none.
- `next/*` or `@/components` imports in the mock and lib layers: none.
- comments, `any`, `@ts-ignore`: none.

Browser checks (own tab on the PM's dev server `localhost:3100`, tab closed afterwards; method: the dev handle `window.qasMock = { ports, resetMock, getWorld }` that `MockHost` installs in mock mode, plus clicks through the real prompt and panel):
- Connect and message signing through the real "QIE Wallet (mock)" prompt as account A, then `/studio` showed the address pill and `QIE 1990`.
- Switching the account to B from the panel dropped the session and S1's shell showed "Your wallet account changed" (F08 mechanics).
- Control panel: opens, focus moves inside, Escape closes and returns focus to the `MOCK` pill, no horizontal overflow.
- Agent simulator on the `demo-ready` preset: `tools/list`, `402 payment_required`, `intent signed`, `settled 0.010000 QUSDC tx 0x...`, result JSON.
- Network: `performance.getEntriesByType("resource")` had no origin other than `localhost`. `localStorage["qas.mock.v1"]` contained no `qas_live_` plaintext and no private key.
- Programmatic design-review pass on the control panel and the wallet prompt: minimum computed font size 11 px, no text under 4.5:1 (computed against the nearest opaque background), every button/select/input at least 36 px high with an accessible name, focus ring from the base `:focus-visible` rule. Screenshots: `docs/reports/ui-shots/s2/wallet-prompt-connect.png`, `control-panel-open.png`, `agent-simulator.png`.
- The Next dev overlay showed "1 Issue" in my tab. It is a hydration warning caused by a browser extension injecting `bis_skin_checked` attributes into the DOM, not by our code.

Not verified: Lighthouse (no binary), a real keyboard Escape on the native prompt dialog (the `cancel` handler is implemented, the key was only dispatched on the panel), `NEXT_PUBLIC_QAS_MOCK_CONTROLS=0` in a running browser (covered by `src/lib/config.test.ts`), reduced-motion emulation (the mock UI has no animation, only colour transitions), `next build`.

## 2. How the tests were done

Seams were pre-agreed in 03b section 11. Test-first was used for the engine, the facilitator and the persisted store; the contracts helpers and the Gate core were written first and tested straight after, so those were not strictly red-first. Files: `lib/contracts/*.test.ts` (money, x402 codec, error copy, `isValidConnection`, `validateGraph`, `resolveTemplate`/`listTemplateTokens`), `mocks/gate-core.test.ts` (every Gate code, check order, window logic), `mocks/engine.test.ts`, `mocks/facilitator.test.ts`, `mocks/ports.flow.test.ts` (wallet, session, publish, connect, payer flow, mock agent demo path D11 to D13, history, analytics, library, reset, persisted schema), `mocks/store.persist.test.ts`, `lib/config.test.ts`.

## 3. Export list per port

Everything below is exported from `@/lib/ports` (types), `@/lib/hooks`, `@/lib/queries`, `@/lib/contracts`. Screens import nothing else.

`@/lib/ports`: `createPorts`, `PortsProvider`, `usePorts`, types `Ports`, `WalletPort`, `ChainPort`, `ApiPort`, `McpPort`, `WalletState`, `WalletStatus`, `TxRequest`, `TxSummary`, `TypedDataRequest`, `SimResult`, `Exposure`, `SendTransactionRequest`, `Balances`, `Receipt`, `GateDeployment`, `RunTestArgs`, `ConnectionSecret`, `Unsubscribe`.

`WalletPort`: `getState`, `subscribe`, `connect`, `switchChain`, `signMessage`, `signTypedData`, `sendTransaction`, `disconnect`.
`ChainPort`: `getBlockNumber`, `readExposure`, `readBalances`, `listPolicies`, `buildApprove`, `buildSetPolicy`, `buildRevokePolicy`, `buildRevokeAll`, `buildSetPayee`, `buildTransfer` (added), `simulate`, `waitForReceipt`, `deployment`.
`ApiPort`: `auth.{nonce,verify,logout,session}`, `components`, `actions.{list,create,get,saveDraft,patch,duplicate}`, `test`, `secrets.{list,put,delete}`, `publish.{publish,pause,resume,unpublish,versions}`, `connections.{list,listAll,create,revoke,regenerate}`, `executions.{list,get}`, `analytics`, `library.{list,useTemplate}`.
`McpPort`: `listTools`, `callTool`.

`@/lib/hooks`: `PortsProvider`, `usePorts`, `useMockReady`, `markMockReady`, `isMockReady`, `useWallet` (`state`, `wrongNetwork`, `connect`, `switchChain`, `disconnect`), `useSession` (`status`, `address`, `signedOutReason`, `signIn`, `signOut`, `signInProgress`), `useSignInProgress`, `useSessionNotice`, `useAccountSessionSync` (mounted once by `Providers`), `dropOwnerCaches`.

`@/lib/queries`: `queryKeys`, `useComponents`, `useActions`, `useAction`, `useCreateAction`, `useSaveDraft(id)`, `usePatchAction(id)`, `useDuplicateAction`, `useSecrets`, `usePutSecret`, `useDeleteSecret`, `usePublish(id)`, `usePause(id)`, `useResume(id)`, `useUnpublish(id)`, `useVersions(id)`, `useConnections(actionId)`, `useAllConnections`, `useCreateConnection(actionId)`, `useRevokeConnection`, `useRegenerateConnection`, `useTestConnection`, `useExecutions(filters)` (infinite), `useExecution(id)`, `useAnalytics`, `useLibrary`, `useUseTemplate`, `useExposure(args | null)`, `useBalances`, `usePolicies`, `useBlockNumber`, `useInvalidateChain`, `useRunTest(actionId)` (`events`, `status`, `result`, `error`, `run`, `abort`, `reset`), `actionSummaryOf`. Hooks that take no id on mutate take it in the hook, as listed.

`@/lib/contracts` (names follow contracts.md sections 3 to 8): constants (`CHAIN`, `TOKENS`, `TOKEN_DENYLIST`, `MOCK_GATE`, `QIE_MCP_URL`, `QIE_MCP_TOOLS`, `explorerTxUrl`, `explorerAddressUrl`, `isAllowedPaymentToken`, `SECRET_NAME_PATTERN`, `RUN_BUDGET`), money (`parseQusdc`, `tryParseQusdc`, `formatQusdc`, `formatQie`, `formatWqie`, `shortAddress`, `shortHash`, `tryParseUnits`, `formatUnitsFixed`), errors (`ERROR_CODES`, `ErrorCode`, `errorStatus`, `PortError`, `isPortError`, `toPortError`, `WalletErrorCode`), `describeError`, `ERROR_COPY`, x402 (`encodeHeader`, `decodeHeader`, schemas and types, `PAYMENT_HEADERS`, `MCP_PAYMENT_META`), gate (`GATE_ABI`, `ERC20_ABI`, `INTENT_TYPES`, `GATE_DOMAIN`, `buildIntent`, `buildIntentTypedData`, `hashIntent`, `intentToJson`, `intentFromJson`, `describeIntent`), graph (`NodeType`, `GraphNode`, `GraphEdge`, `ActionGraph`, `handlesOf`, `isValidConnection`, `canAddNode`, `topologicalOrder`, `ancestorsOf`, `emptyGraph`, ...), `validateGraph`, template (`resolveTemplate`, `resolveTemplateValue`, `resolveDeep`, `listTemplateTokens`, `outputPaths`, `extractReferences`), node config (`nodeConfigSchemas`, `parseNodeConfig`, `defaultConfig`), catalog (`COMPONENTS`, `componentFor`, `nodeLabel`), DTO schemas and types, trace types (`NodeRun`, `TraceEvent`, `ExecutionResult`, `ToolCallResult`, `readToolResult`), `slugify`, `slugProblem`, `toolNameFromSlug`, `uniqueSlug`, examples (`walletInsightGraph`, `qieNameResolverGraph`).

## 4. DTO and shape changes beyond contracts.md

1. `ErrorCode` gains `invalid_policy` (HTTP 400): the Gate has `InvalidPolicy` but contracts.md section 5 has no code for it. PM: add it to section 5.
2. `PortErrorCode` = `ErrorCode | wallet_rejected | wallet_missing | tx_reverted | not_wired | network_error`.
3. `TraceEvent` node events: contracts.md writes `{ type: "node_finished" } & NodeRun`, but `NodeRun.type` is the node type, so the intersection is `never`. Implemented as `{ type: "node_finished"; run: NodeRun }`. PM: fix section 7, R2 follows.
4. `GraphNode.config` carries two reserved optional keys on every type: `title` (max 60) and `note` (max 200), used for node rename.
5. `validateGraph(graph, { secretNames? })` returns `{ ok, problems, warnings }`; `secret_unknown` is in `warnings` only. Problem codes: `no_trigger`, `multiple_triggers`, `no_respond`, `cycle`, `unreachable_node`, `dangling_output` (a Condition needs both branches wired), `required_config_missing`, `template_unresolved`, `multiple_payment_nodes`, `payment_after_work` (also raised for work that can run without passing the payment), `payment_requires_qusdc`, `secret_unknown`.
6. `isValidConnection` returns `{ ok: false, code, reason }` (adds `code`); `canAddNode(graph, type)` added for the palette (one Trigger, one x402 Payment).
7. `describeError` returns `{ code, title, message, hint?, retryable, detail? }` (adds `code`, `detail`).
8. `ApiPort.test` args gain `approvals?: Record<nodeId, txHash>` for the Token Transfer resume. `ChainPort` gains `buildTransfer`. `buildSetPolicy` gains optional `label`.
9. `PolicyView.label` is off-chain data (the Gate has no label). The mock carries it in a tx summary line `Agent label`; the real display mirror must store it.
10. `ToolCallResult` convention: success = `structuredContent` is the output and `_meta["x402/payment-response"]` carries the `SettlementResponse`; unpaid paid-tool call = `isError: true` with `structuredContent` = `PaymentRequired`; any other failure = `isError: true` with `structuredContent: { error: { code, message, details?, transaction? } }`. `readToolResult` reads all three.
11. Execution `payment` is also written for failed attempts (`status: "failed"`) and for dry runs (`status: "simulated"`, tx null).
12. Sessions: `unauthorized` carries `details.reason`: `signed_out`, `session_expired`, `expired`, `revoked`, `unknown`, `bad_signature`, `unknown_nonce`, `message_expired`.
13. `useSession` extras: `signedOutReason` (`expired`, `account_changed`, `wallet_disconnected`) and `signInProgress { step, message, error, busy, reset }`; `useWallet` stays as specified.
14. `ComponentDescriptor` extras: none beyond the contract. `qie_id`, `mcp_connector`, `token_transfer`, `dex_swap_quote` configs and outputs are as in 03b section 5.

## 5. Behaviour the real backend and chain layer must match

Gate and chain
- `pay` check order and codes: signature, `validAfter`, `validBefore` (strict `>`), nonce, zero amount (`validation_failed`), token allowlist (QUSDC only, WQIE and the look-alike are `unsupported_token`), then for delegates policy active, expiry (strict `>`), per-call, window-adjusted period limit, payee allowlist, then allowance, then balance. Verified by `gate-core.test.ts`.
- A window opens at the first spend after the previous one ended; `remainingInWindow` returns the full limit with `windowEndsAt` 0 when no window is open; editing a policy keeps the spent amount.
- `revokeAll` deactivates every token of the delegate; `status` is `revoked` (inactive) or `expired` (past `expiresAt`) or `active`.
- `simulate` of `approve` returns `insufficient_balance` when the wallet holds no QUSDC. This is a mock UX guard to make F09 reachable; a real `eth_call` of `approve` would pass. C should not rely on it in Phase 2.
- Transactions confirm after about 1.5 s mock time (20 s with the `slow` setting) and a reverted receipt applies no state change.

API
- 401 on every session route when the session is missing or expired; actions of another owner answer `not_found`.
- Draft autosave: 409 `validation_failed` with `details.currentRevision`; revision increments by one per save.
- Create action: slug from the name (`slugify`), 3 to 48 chars, unique per owner, else `validation_failed` with `details.field: "name"`.
- Publish: validates the draft server-side (`graph_invalid` 422 with `details.problems`), creates an immutable version, derives `pricing` from the x402 node (owner resolved), `toolName` = slug with `_`.
- Connections: key `qas_live_<32 chars>`, only SHA-256 and the first 13 characters stored; `regenerate` invalidates the old key; a revoked connection cannot regenerate.
- History: cursor is the id of the last row; analytics exclude `caller: "test"` runs; `executionCount` on action summaries excludes test runs; revenue counts settled payments only. 402 challenges create no execution row, failed paid attempts do (with `errorCode`).
- Same `resourceId` twice returns the recorded execution without charging; a changed input hash is `resource_mismatch`.

x402 and facilitator
- Challenge row expires 180 s after issue (`maxTimeoutSeconds` 120 plus 60). Verify before settle; `settlement_pending` carries a reserved tx hash and the next attempt with the same payment settles under that same hash. No node after the payment node starts before settlement succeeded.
- Faults are one-shot (consumed by the next paid attempt); engine faults and the other forced failures persist until cleared; the draft-save conflict fires once.

Engine
- Validate first, 8 node budget, topological walk, unselected Condition branch traced `skipped` (no `node_started`), templates resolved per node with secrets shown as `«secret:NAME»` in summaries, `exists` treats an unresolvable reference as false, `token_transfer` is `simulated` with `approval_required` until an approval hash is supplied.

## 6. Switching to live (Phase 2)

1. `src/lib/ports/index.ts` `createPorts()` is the only function to edit: replace the `config.mode === "live"` throw with the real adapters (wallet: EIP-6963 plus viem; chain: `@qie/chain`; api: typed HTTP client over `apps/web/src/app/api/**`; mcp: real `tools/list` POST). Keep the relative import of `create-mock-ports` only for mock mode, or delete it with `src/mocks`.
2. `src/lib/contracts/**` becomes thin re-exports of `@qie/shared`, `@qie/engine/catalog` and `@qie/chain` under the same export names (section 3). Items in section 4 need reconciling first. `gate.ts` ABI, `INTENT_TYPES`, `GATE_DOMAIN` come from `@qie/chain`.
3. `NEXT_PUBLIC_QAS_MODE=live` forces `mockControls` off; `Providers` then renders no `MockHost`. Remove `hydrateMock` and the `@/mocks` imports from `src/app/providers.tsx` and delete `src/mocks/**`.
4. `QueryCache` and `MutationCache` in `providers.tsx` already turn any `unauthorized` into a session refetch, which is what the live 401 needs. The real `api.auth.session()` must map 401 to `null`.
5. The `window.qasMock` handle lives only in `mock-host.tsx` and goes away with it.

## 7. Notes for other agents

- Reading the mock: `useMockReady()` is false until the persisted world is rehydrated in a client effect; the query hooks are disabled until then. Render skeletons.
- The mock agent authenticates by connection id (never by plaintext key), so seeded and UI-created connections both work and the plaintext key never needs to be stored. This resolves the 03b contradiction between "simulator knows the plaintext" and the no-plaintext rule (X02).
- Persisted scenario survives `Reset mock data` (clock offset resets to 0). `Clear all forced failures` keeps latency, prompt mode and clock.
- Wallet prompt: `Wallet prompt` control has `ask me` (default) and `auto-approve` (added for reviewers; stand-in for clicking every prompt).
- Block number: one per 3.6 s while the tab is visible, plus one per confirmed transaction.
- Slow mock API (`slow`) and node delays (300 to 800 ms per node) are real timers; `instant` removes all of them.
