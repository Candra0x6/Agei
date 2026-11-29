# ui-c - Permissions, Publish, Connect, Connections (agent C)

Written 2026-11-19 by agent C. **Nothing was run, tested or verified.** No typecheck, lint, test, build, dev server, browser, screenshot or click-through happened (user instruction "no need test"). Everything below describes code that was written by reading the existing types and components; it has not been compiled. Expect the user's first `pnpm typecheck` and click-through to find mistakes.

## Files created or replaced

Routes (the four S1 placeholders I own were replaced; `/studio/connections` too):
- `src/app/studio/permissions/page.tsx` (async Server Component, awaits `searchParams`, validates the payer link on the server, passes plain props, `bigint` price included)
- `src/app/studio/actions/[id]/permissions/page.tsx`, `publish/page.tsx`, `connect/page.tsx` (async `params`, one client screen each)
- `src/app/studio/connections/page.tsx`

Pure logic, `src/lib/permissions/` (no React, no ports):
- `format.ts` (durations, UTC stamps, period and expiry option lists), `agent-key.ts` (viem `generatePrivateKey`), `pricing.ts` (price read from the x402 node of the draft), `payer-link.ts` (build and parse `/studio/permissions?payee=&action=&price=`), `policy-form.ts` (validation, presets, starter limits, payee diff), `sample-input.ts` (Trigger inputs to a form and a typed input), `mcp-snippets.ts` (Claude Code command, `.mcp.json`, mcp-remote, curl, agent-cli, price line), `publish-steps.ts` (six step states), `server-problems.ts` (parses the 422 `details.problems`)

`src/components/permissions/`:
- Shared flow: `use-wallet-action.ts`, `wallet-action.tsx`, `wallet-queue.tsx`, `wallet-flow-dialog.tsx`, `flow-dialog.tsx`, `index.ts` (barrel for agent B)
- Payer page: `payer-permissions.tsx`, `exposure-panel.tsx`, `allowance-section.tsx`, `approve-dialog.tsx`, `remove-allowance-dialog.tsx`, `agents-section.tsx`, `agent-card.tsx`, `policy-fields.tsx`, `policy-review.tsx`, `create-agent-dialog.tsx`, `edit-agent-dialog.tsx`, `revoke-agent-dialog.tsx`, `revoke-all-dialog.tsx`
- Publisher tab: `publisher-permissions.tsx`, `pricing-summary.tsx`
- Small hooks: `use-now.ts`, `use-origin.ts`

`src/components/publish/`: `publish-screen.tsx`, `step-completeness.tsx`, `step-permissions.tsx`, `step-test.tsx`, `step-publish.tsx`, `step-endpoint.tsx`, `step-share.tsx`, `test-trace.tsx`, `lifecycle-controls.tsx`, `versions-list.tsx`

`src/components/connect/`: `connect-screen.tsx`, `config-blocks.tsx`, `connections-table.tsx`, `create-connection-dialog.tsx`, `test-connection.tsx`, `connections-overview.tsx`

## What was reused

S1: `PageContainer`, `PageHeader` (h2 inside an action), `Button`, `Field`, `Input`, `Textarea`, `SimpleSelect`, `Dialog*`, `Stepper`, `Progress`, `Table*`, `CopyButton`, `StatusPill`, `Amount`, `AddressLink`, `TxLink`, `EmptyState`, `ErrorState`, `Banner`, `Skeleton*`, `ConfirmDialog`, `KeyReveal`, `KeyRevealDialog`, `CodeBlock`, `toast`. S2: `useExposure`, `useBalances`, `usePolicies`, `useInvalidateChain`, `useAction`, `useVersions`, `useSecrets`, `useExecutions`, `usePublish`, `usePause`, `useResume`, `useUnpublish`, `useRunTest`, `useConnections`, `useAllConnections`, `useCreateConnection`, `useRevokeConnection`, `useRegenerateConnection`, `useTestConnection`, `useWallet`, `usePorts`, `chain.build*`, `chain.simulate`, `chain.waitForReceipt`, `wallet.sendTransaction`, `describeError`, `validateGraph`, `formatQusdc`. No new dependency; viem was already installed.

## States built (by route)

Publisher tab `/studio/actions/[id]/permissions`: paid (price in serif numerals, payee, suggested approval 0.500000, per call 2x price, per day 3x price, 24 h, allowlist = payee, copyable payer link built with the browser origin, "open it as the payer", "publishing does not hold funds" note); free ("this action is free", links to Connect and the builder); invalid x402 node (error banner with link to the node); draft warning; paused note; loading; error with retry.

Payer `/studio/permissions`: no wallet (Install QIE Wallet, Reload), wallet not connected (Connect, rejected shown through `describeError`, retry), wrong network (wallet header with Switch, all write buttons disabled with the reason, numbers still readable), RPC down or any read error (ErrorState with retry, no numbers shown), loading skeleton, payer-link banner (valid, or "this payer link could not be used"), exposure (QUSDC balance, allowance, "agents can still spend", QIE for fees, all Newsreader), Approve spending (cap input, presets 0.100000 / 0.500000 recommended / 1.000000 / 5.000000, replaces rather than adds, hard cap 10,000, never unlimited, over-balance warning, then summary, check, wallet, pending, confirmed with tx link), Remove allowance (approve 0), Agents list (label, address, status pill, per call, per period and length, remaining progress bar, period countdown, expiry countdown or date, allowlist, Edit, Revoke), empty state with ledger, no-allowance and no-balance warnings using the `no_allowance` and `insufficient_balance` copy, Create agent permission (key, limits, review, wallet, done), Edit limits (keeps spent, payee diff, "nothing changed" notice), Revoke (explanation, confirm, wallet), Revoke all (one confirmation per active agent, in sequence).

`<WalletAction>` phases and failures: idle summary; simulating; awaiting wallet; pending with indeterminate progress and a "taking longer than usual" note after 8 s; confirmed with tx link and block; failed at simulation (any `SimResult` code, `rpc_unavailable`), at the wallet (`wallet_rejected`, wrong network) or on chain (`tx_reverted`), each with title, message, hint, code tag, a "what it means for your money" line and Try again.

Publish: six-step `Stepper` with todo, current, done and blocked states, a panel per step. Step 1 live `validateGraph` list with "show the node" links and warnings. Step 2 price, payee, suggested limits, risk text, Token Transfer warning. Step 3 dry-run runner with Trigger-input form, local trace list, result or typed error (rate limited, node faults, graph invalid), stop button, "needs a successful test of the current draft". Step 4 publish or "publish update vN", blocked reasons, 500 failure with retry and "nothing was published", server `graph_invalid` 422 with the problems list. Step 5 mock endpoints, tool name and price line. Step 6 Connect link and payer-link copy. Lifecycle card: published, paused (resume), unpublish with confirm. Version table. Loading and error states.

Connect: not-published gate, paused banner, Claude Code command and `.mcp.json` with `${QAS_KEY}` per research 03 section 4, mcp-remote and curl blocks tagged Untested, other clients listed as untested, honest limit banner (Claude Code cannot sign payments) with the agent-cli example for paid actions, free-action note, Create connection dialog (label, expiry never / 7 d / 30 d, server error inline), key shown once through `KeyRevealDialog` ("I stored" gates Done), connections table (prefix, scopes, last used, expires, state, revoke and regenerate with confirm, regenerate shows the new key), Test Connection (key field prefilled with the key just created, empty-key validation, OK with tool names and the `Price:` line, tool missing and paused, 401 unknown, revoked and expired copy, network error, HTTP status note).

Connections `/studio/connections`: loading, error, empty, populated with a link to each action's Connect tab.

## Exported for agent B (`@/components/permissions`)

`WalletAction`, `WalletActionSummary`, `useWalletAction`, `useTxAction`, `WalletQueue`, `WalletFlowDialog`, `FlowDialog` and the types `WalletActionState`, `WalletActionSpec`, `WalletActionMode`. `useTxAction().start(request)` runs simulate, wallet prompt, receipt. For the paid run, which is a signature and not a transaction, use the generic hook:

```tsx
const { state, run } = useWalletAction();
const start = () => run({ summary: describeIntent(intent), submit: async () => { await wallet.signTypedData(request); return {}; } });
<WalletAction mode="signature" summary={summary} state={state} onStart={start} onDone={...} />
```
A spec with no `simulate` skips the check step's call, and with no hash it goes straight to confirmed.

## Gaps and decisions to know about

1. `TraceView` from agent B did not exist when I reached step 3 (`src/components/console/` was empty), so I wrote `src/components/publish/test-trace.tsx`. Promote or swap to `import { TraceView } from "@/components/console"` once B exports it.
2. "Show the node" links go to `/studio/actions/[id]?node=<nodeId>`. That query parameter is my assumption; agent B has to read it for the focus to happen, otherwise it opens the builder only.
3. "A successful test of the current revision" has no field on the executions. I count it as true when this screen ran a successful dry run at the current `revision`, or when History holds a successful `caller: "test"` run started at or after the action's `updatedAt`. Publishing sets `updatedAt`, so after a publish the user must test again before an update.
4. Time: expiry dates, countdowns and "now" use `Date.now()`, not the mock clock (the ports expose no time). After the MOCK panel's `+1 h` or `+1 d` the status pill comes from the port and is right, but countdown text and the expiry of a permission created after the jump are off by that offset.
5. Revoke all is one `revokeAll` transaction per active agent, each with its own wallet prompt. Revoking one agent uses `revokePolicy` (QUSDC only). The dialog freezes its list at the moment it opens.
6. `no_allowance` and `insufficient_balance` for agents appear as warning banners (list and review step), because `setPolicy` simulation never returns them. `insufficient_balance` does come back from simulating an approve with zero QUSDC (the mock guard S2 documented) and shows through `<WalletAction>`. `invalid_policy` is stopped by form validation with the same copy.
7. Starter limits are my choice: per call 2x price, per day 3x price, 24 h, approval 0.500000. Without a payer link the form defaults to 0.050000 per call and 0.200000 per day.
8. The agent label is sent as `label` to `buildSetPolicy` (S2's note: off-chain data the real mirror must store).
9. The wrong-network notice on the payer page repeats the shell banner on purpose, next to the buttons it disables.
10. Test Connection always targets the latest version's `mcpAction` URL and the URL is not editable. The key lives in `ConnectScreen` state only and is pushed into the test field by remounting it.
11. Not built: a per-agent "payment history", deep links to a specific agent, pause on Revoke. Nothing in section 5 of 03a asked for them.
12. Promote to shared if wanted: `FlowDialog`, `WalletAction`, `PricingSummary`, `useNow`, `useOrigin`.

## Likely compile or lint trouble (unchecked)

An exhaustive `switch` assigns `panel` in `publish-screen.tsx` without a default; `Button` is used with `leading` and `asChild dot` the way S1's code does; `react-hooks` lint may flag the `set-state` patterns I tried to avoid (the slow-pending timer sets state only inside a timeout); `policy-form.ts` evaluates `describeError(...)` at module scope.

## Proof: the agent key never touches a port or a store (grep, which is reading)

Command and output (run from `apps/web/src`, excluding `mocks/`):

```
grep -rnE "privateKey|generateAgentKey|generatePrivateKey|AgentKey" . --include='*.ts' --include='*.tsx' | grep -v "^./mocks/"
components/permissions/create-agent-dialog.tsx:6:  import { generateAgentKey } ...
components/permissions/create-agent-dialog.tsx:55: const [agent] = useState(generateAgentKey);
components/permissions/create-agent-dialog.tsx:119: secret={agent.privateKey}
lib/permissions/agent-key.ts:1,4,6,7,8,9  (generation only)
```
The only consumer of `agent.privateKey` is the `secret` prop of `KeyReveal`. Every other use of `agent` is `agent.address` (`buildSetPolicy`, `buildSetPayee`, `AddressLink`, `PolicyReview`). The key lives in `useState` inside `CreateAgentBody`, which unmounts with the dialog. A grep of my folders for `localStorage`, `sessionStorage`, `zustand`, `document.cookie` finds nothing, and `URLSearchParams` appears only in `payer-link.ts` building the payee, action and price. No `@/mocks` import exists in my folders. The connection key is held in `ConnectScreen` state and passed only to `KeyRevealDialog` and `useTestConnection` (`mcp.listTools`, the key is the bearer for that test call by design).

Other greps over `components/{permissions,publish,connect}` and `lib/permissions`: no forbidden brand word, no comment lines, no `any` / `@ts-ignore` / non-null assertions, no raw hex colour. No file under `assets/` was used. No `.env*` was read.

## For the user's click-through

Use `docs/ui-flow.md` lines S13 to S18, F03, F06, F09 to F15, F17, F18, F20 to F25 and X02 to X04. Start with preset `demo-ready` for Connect and `fresh` then switch to account B for the permissions walk.
