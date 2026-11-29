# Shared layer as shipped by agent S (2026-11-20)

Read by agents B (Studio) and C (Monitor) together with `frontend-phase-brief.md`. Paths are under `apps/web/src/`. Nothing here was type-checked yet (the PM runs one `tsc` at the end), so read the real files for exact signatures: this file is a map, not the contract.

## Removed or renamed (migrate your call sites)

Contracts (`lib/contracts`):
- `NodeType`: `token_transfer` -> `qusdc_transfer`; `dex_swap_quote` -> `qiedex_quote`; `mcp_connector` removed; `qiedex_swap`, `x402_call` new. Config schemas: `qusdcTransferConfigSchema` (no `token`), `qiedexQuoteConfigSchema` (no slippage), `qiedexSwapConfigSchema`, `x402CallConfigSchema` new; `mcpConnectorConfigSchema` removed.
- `dto.ts`: `Connection`/`ConnectionState` replaced by `Agent`; `GatePolicy`/`PolicyView`/`PolicyStatus` replaced by `GrantTerms`/`GrantState`; `ExposurePolicy`/`Exposure` replaced by `GrantState`; `TemplateSummary` removed (starters are `STARTER_ACTIONS` in `examples.ts`). `ActionVersion.endpoints` is `{ mcp, rest }`.
- `gate.ts` is AgeiGate v1 (`Intent` has `agent`, `recipient`, `kind`, `assetOut`, `minOut`; `GATE_DOMAIN` name `"AgeiGate"`).
- `QIE_MCP_TOOLS`: `qie_get_tx_status`. `MOCK_STUDIO_ORIGIN` is `https://agei.mock.qie`. `lib/config.ts`: `QasMode` is `AgeiMode`.

Ports (`lib/ports/types.ts`):
- Removed `api.connections.*`, `api.library.*`. `RunTestArgs` is `{ input, mode: "dry_run", asAgentId? }`. `McpPort.callTool` has no `payment`; `listTools` returns `AgentTool[]` (name, title, description, annotations). `ConnectionSecret` -> `AgentSecret` (`key: string | null`).
- `ChainPort`: removed `readExposure`, `listPolicies`, `buildSetPolicy`, `buildRevokePolicy`, `buildSetPayee`; added `readAllowance`, `readGrant`, `buildSetGrant`, `buildRevokeGrant`, `buildSetRecipient`, `buildSetAssetOut`; `buildRevokeAll({ agent })`; `buildTransfer` kept.

Hooks and keys (`lib/queries`): removed `useConnections`, `useAllConnections`, `useCreateConnection`, `useRevokeConnection`, `useRegenerateConnection`, `useLibrary`, `useUseTemplate`, `useExposure`, `usePolicies`; query keys `connections*`, `allConnections`, `library`, `exposure*`, `policies*` are gone. `useTestConnection` stays (now in `queries/connections.ts`).

Mocks: `monitor-sim.ts` `SimulationKind` = `"pays_invoice" | "swaps" | "exceeds_cap" | "after_revoke" | "x402_external"`; `runSimulation(kind, { owner, agentId })`; `probeConnection(agentId)` returns `{ url, tools: AgentTool[] }`. `monitor-seed.ts` keeps `applyMonitorDemo`, `ensureMonitorDemo`, `createMonitorDemoWorld`; label constant is `TREASURY_AGENT_LABEL`. `window.qasMock` is `window.ageiMock`; localStorage `agei.mock.v1`, monitor keys `agei.monitor.*`.

Components: `StatusPill` now has `connected`, `needs_action`, `not_connected`, `pending_approval`, `executed`, `rejected` (and `expired` is dashed) plus `approvalPillStatus()`. `DesktopNotice` default links are Home and Monitor.

## New public surface

- Contracts: `INTEGRATIONS`, `INTEGRATION_BY_ID`, `COMING_SOON`, `integrationForNode`, `missingRequirements`, `requirementHint`, `connectedIntegrationIds`; types `IntegrationId`, `IntegrationDescriptor`, `IntegrationStatus`, `IntegrationView`, `ComingSoon`. `ComponentDescriptor` has `integration`, `moves`, `locked?`; helpers `withLocks`, `isUnlocked`. Agent types: `Agent`, `AgentGrantParams`, `AgentPermissions`, `Approval`, `ExecutionSpec`, `ExecutorResult`, `ExecutorDecision`, `CreateAgentArgs`, `SwapQuote`, `WouldExecute`; helpers `specTitle`, `specWould`, `approvalReasonCopy`, `TEMPLATE_BIT`, `templatesToBits`, `bitsToTemplates`. DEX math in `dex.ts` (`amountOutFor`, `minOutFor`, `priceImpactBpsFor`, `quoteQusdcToWqie`). `validateGraph(graph, { secretNames?, connectedIntegrations? })` emits `write_node_limit`, `work_after_write`, `payment_with_write`, `integration_not_connected` with messages. Starters `payInvoiceGraph`, `swapToQieGraph`, `walletInsightGraph`, list `STARTER_ACTIONS`. Constants `GATE_NAME`, `QIEDEX`, `QIE_ID_PROXY`, `APPROVAL_TTL_SECONDS`, `APPROVAL_QUEUE_LIMIT`, `DEFAULT_SLIPPAGE_BPS`, `MAX_NODE_SLIPPAGE_BPS` (500), `MAX_GRANT_SLIPPAGE_BPS` (1000), allowance presets.
- Ports: `api.integrations` (`list`, `connect`, `disconnect`, `refresh`), `api.agents` (`list`, `create`, `patch`, `permissions`, `sync`, `revoke`, `regenerateKey`), `api.approvals` (`list(status?)`, `prepare`, `approve(id, { signature })`, `reject`), `api.dex.quote({ amountInAtomic, slippageBps? })`, `api.actions.remove(id)`.
- Hooks (`lib/queries`): `useIntegrations`, `useConnectIntegration`, `useDisconnectIntegration`, `useRefreshIntegration`, `useComponents`, `useAgents`, `useAgentPermissions`, `useCreateAgent`, `usePatchAgent`, `useSyncAgent`, `useRevokeAgent`, `useRegenerateAgentKey`, `useApprovals`, `usePendingApprovalCount`, `usePrepareApproval`, `useApproveApproval`, `useRejectApproval`, `useAllowance`, `useGrant`, `useSwapQuote`, `useDeleteAction`, `useCreateFromStarter(starter)`, `useInvalidateChain`.
- Shared components (`components/shared`): `ApproveAllowanceDialog` (`{ open, onOpenChange, mode?: "approve" | "remove", currentAllowanceAtomic?, balanceAtomic?, onComplete?(result) }`, default 0.50 QUSDC, warning above 5, no unlimited, plain summary, `mode="remove"` is the approve-0 confirm; exports `checkAllowanceAmount`), `IntegrationIcon` (`{ integration, ...LucideProps }`, `INTEGRATION_ICONS`), `StatusPill` (extended).
- Brand: `lib/brand.ts` `BRAND`.

## Mock seed

Accounts: A (owner) `0x7a3b9c1d5e2f4a6b8c0d1e3f5a7b9c2d4e6f8a1b`; B (payer) `0x2c4e6a8b0d1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c`; Treasury bot delegate `0x9d8c7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c`; allowlisted invoice recipient `0x91AFc4b7e2d9a06f15e83b2c7d4a1f986e053C0D` (0x91AF...3C0D); B's external delegate `0x5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f7182`.

Presets: `fresh` (nothing connected, no actions). `demo-ready` (A: all five integrations connected, QUSDC allowance 0.50; actions `act_fff41a8a` Pay invoice slug `pay-invoice` tool `pay_invoice` and `act_ea199f27` Swap to QIE slug `swap-to-qie` tool `swap_to_qie`; agent `agt_6ef06cc1` "Treasury bot", managed, key prefix `agei_live_tr01`, 0.05 per call, 0.10 per day, one recipient, WQIE allowed, expires in 7 days, 0.02 already spent; pending approval `apr_6be22be8` "Pay 0.20 QUSDC to 0x91AF...3C0D" reason `over_limit_per_tx`; executions `exe_6f498a0c`, `exe_a4fd836d`, `exe_d4ef1483` (rejected `payee_not_allowed`), `exe_3ecdb5a8`, `exe_ce290d4e` (pending approval)). `busy` (demo-ready plus `act_ced6ef84` Wallet Insight paid, `act_85382877` QIE Name Resolver, `act_9d9381f8` Token Price Check paused; agents `agt_dbaad45f` Claude Code managed and `agt_088497ea` Research agent external revoked; about 60 executions; B holds a grant for an external delegate and a 0.50 allowance). The external x402 simulation needs `busy` (Wallet Insight exists only there).

Simulations: functions in `mocks/monitor-sim.ts` (table above); the Simulate menu in `components/monitor/simulate-menu.tsx` (C) calls them. Forced outcomes in the MOCK control panel (`mocks/control-panel.tsx`, S-owned): approval signature `signature_rejected`, `intent_expired`; swap `slippage_too_high`, `no_liquidity`; QUSDC allowance 0 and balance 0; "Expire request" per approval; per-agent Revoke now, Expire now, Set limits.

## Contract deltas S introduced (the PM folds them into contracts.md later)

- `Approval` gains `perTxLimitAtomic`, `remainingInWindowAtomic`. `ExecutionSummary` gains `approvalId` (nullable) and `summary`. `api.dex.quote`, `api.actions.remove`. Dry-run write nodes output `{ simulated: true, wouldExecute: { template, summary, decision? } }`. Execution status `rejected` = executor refusal or owner rejection. `approval_queue_full` only when the request would otherwise queue. `intent_expired` on approve marks the approval `failed`.
- Mock `setGrant` only ADDS to the recipient and asset lists; removals need `buildSetRecipient` or `buildSetAssetOut` with `false`, so Monitor's edit flow must send those (as the real Gate will).
- Mock connect of a toggle integration with unmet requirements returns `integration_not_connected` (409); disconnecting `qie_wallet` returns `validation_failed`.

## Known breakage left for B and C (expected)

- B (`components/studio/**`, `lib/builder/**`, `stores/builder`): `studio-config` (`STUDIO_FLAGS`, the `Record<NodeType, ...>` maps), `node-icons`, `publish-sheet` (`endpoints.mcpOwner`, `mcpAction`), `use-studio-controller` (`RunTestArgs` mode `paid`), `lib/builder/graph-ops`, `summary`, `trace-model` and their tests, `stores/builder`.
- C (`components/monitor/**`, `components/permissions/**`, `lib/permissions/**`): `limit-sheet`, `revoke-dialog`, `mcp-status`, `monitor-dashboard`, `monitor-model`, `simulate-menu`, `monitor-harness`; `lib/permissions/policy-form` (uses `GatePolicy`, `PolicyView`), `mcp-snippets` (still `QAS_KEY`: rename to `AGEI_KEY`); `components/permissions/**` is dead and may stay broken only if nothing imports it (it is type-checked, so if it does not compile after your changes, move the dead files you cannot fix to `_archive/dead/<original path>`; do not delete).
- Dead and not owned by B or C: `components/history/**` (exhaustive status map misses the new statuses) and `components/analytics/**`. The PM will deal with them after the typecheck.
