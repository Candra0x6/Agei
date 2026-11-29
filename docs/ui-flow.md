# UI flow map - Agei (three screens)

Rewritten by the PM on 2026-11-20. It replaces the 26-screen map of the UI phase: the app has THREE routes, `/`, `/studio` and `/monitor`. Part 1 describes what is built today; parts marked "Agei delta" describe what `docs/handoffs/03-frontend.md` adds (the sections in this file are the checklist the user clicks through once R3-M2 lands on mocks, then again on mainnet). Behaviour of the data layer: `docs/handoffs/contracts.md`.

## 1. Run it

```
cd /home/cn/Projects/Competition/Web3/Qie
pnpm install
pnpm --filter ./apps/web dev -p 3100
```
The user's dev server already runs on `http://localhost:3100`; agents reuse it. The dev command stays `pnpm --filter @qie/web dev -p 3100` until the user asks for the package rename. Mock mode is the default (`NEXT_PUBLIC_AGEI_MODE=mock`; `lib/config.ts` reads the AGEI names first and falls back to the old `NEXT_PUBLIC_QAS_*` names). A browser-only world persists in `localStorage` (`agei.mock.v1`; old `qas.mock.v1` data is ignored, so the first load starts from the default preset). The MOCK control panel (preset selector `fresh`, `demo-ready`, `busy`; account switch; clock jumps; forced failures including approval signature rejected, intent expired, swap `slippage_too_high` and `no_liquidity`, QUSDC allowance 0 and balance 0, expire a request, per-agent revoke, expire and set limits; mock agent; reset) is on by default (so `?mock=1` is no longer needed) and is hidden with `NEXT_PUBLIC_AGEI_MOCK_CONTROLS=0`. Live mode is `NEXT_PUBLIC_AGEI_MODE=live` (not wired yet). Status 2026-11-20: all three screens are built on the mocks as described below; nothing was tested or built, one typecheck pass was run, and the three routes answer HTTP 200.

## 2. Routes and screens

| Route | Screen | What is on it today | Agei delta |
|---|---|---|---|
| `/` | Landing | hero with ledger texture and floating art; four-step "how it works" with animated demos; five node cards; guardrails (agent cards with limits); live feed; built-on-QIE marks; final call to action; sticky header with section anchors | DONE: eyebrow "// CONNECT YOUR FINANCE. EMPOWER YOUR AI." with the headline "Give AI the power. Keep control." kept; four steps with the user's wording and four rewritten demos (connect, build, permit, execute); five integrations (`five-integrations.tsx`) with a muted inert "coming soon" row; guardrails with a full-width pending-approval row |
| `/studio` | Build, connect, publish | full-screen React Flow canvas; floating top bar (back, wordmark, action name, Monitor link, wallet pill, Run or Stop, Publish); left palette (five nodes); Run card; Publish sheet (Price, Authorize, Live); wallet connect dialog; desktop-only notice under 768 px | Connections panel above the palette; palette built from connected integrations; saved-actions menu and starters; new nodes (QUSDC transfer, QIEDEX quote and swap, QIE ID, Call paid API); graph-rule messages; dry-run copy for write nodes |
| `/monitor` | Control and observe | top bar (Studio link, wallet pill); MCP status card; stat figures; agent cards with spend bars and countdown; limit sheet; revoke dialog; call feed with explorer links; wallet modal; empty and error states | approval queue; Permissions panel per agent; create-agent sheet (managed key or bring your own key); two-step revoke; feed rows for pending and rejected calls |
| any bad URL | not-found and error pages | built | none |

Wallet connection is a dialog, not a route. There is no sign-in page, dashboard, library, history, analytics or settings route.

## 3. Nodes and integrations (Agei delta)

Core nodes (always present): Trigger, Condition, Respond. Integration nodes (present only when the integration is connected): QIE Wallet (`qie_wallet`), QUSDC (`qusdc_transfer`), QIEDEX (`qiedex_quote`, `qiedex_swap`), QIE ID (`qie_id`, P1), HTTP and x402 (`x402_payment`; `api_request` P1; `x402_call` P1). Rules: one Trigger, at least one Respond, no cycles, at most one fund-moving node (QUSDC transfer, QIEDEX swap, Call paid API), no work node after it, x402 Payment before any work node and never together with a fund-moving node, every node's integration connected.
Connections panel states: `connected`, `needs action` (QUSDC with no allowance), `not connected`; QIEDEX needs QUSDC; QIE ID and HTTP and x402 need the wallet. Coming soon (inert): QIELend, QIE Oracle, QIE Bridge, QIEDEX Staking, Payment APIs, Banking APIs.

## 4. Demo path, click by click (mock edition; the mainnet edition is `00-plan.md` section 6)

D1. `/` shows the tagline, four steps, five integrations and the coming-soon row. Click "Open Studio".
D2. `/studio`: connect the wallet as account A (dialog). Connections panel: connect QUSDC (dialog shows token, 0.50 QUSDC, spender, network; confirm in the mock wallet prompt); enable QIEDEX, QIE ID, HTTP and x402. The palette now lists their nodes.
D3. Start from "Pay invoice" (or build it: Trigger `to` and `amount`, QUSDC Transfer, Respond). Run: the trace says "Would send 0.03 QUSDC ... Nothing was moved." Build "Swap to QIE" the same way; the swap drawer shows expected out, minimum received, fee 0.30 percent, price impact, output WQIE. Publish each (Price shows Free; Authorize signs; Live shows the MCP endpoint).
D4. `/monitor`: Add agent "Treasury bot", Managed key; allowed actions `pay_invoice` and `swap_to_qie`; per call 0.05, per day 0.10, expiry 24 h, one recipient, output WQIE, slippage 0.5 percent; review; sign the single `setGrant` transaction; the key is shown once with the Claude Code command. The Permissions panel shows allowance 0.50 and remaining 0.10.
D5. MOCK panel, Mock agent: "Agent pays an invoice" (0.03): executes, the feed shows a settled row with a transaction link. "Agent swaps" (0.05): executes, WQIE received shown.
D6. "Agent goes over the cap" (0.20): the tool result is `pending_approval`; an approval card appears and the top bar badge shows 1. Approve: the typed-data summary, mock wallet signature, executed row with a link. Trigger another and Reject: nothing moves.
D7. Revoke the agent: confirm, step 1 key revoked, step 2 `revokeAll` signed. "Agent after revoke": refused with `unauthorized` copy; the card reads Revoked.
D8. Switch to account B in the MOCK panel (the session drops, sign in as B). Add an agent, "I bring my own key", paste an address, recipient A, per call 0.02, per day 0.03; connect QUSDC for B. Publish `wallet_insight` as A (price 0.01). Mock agent: external agent calls it: 402, signed, settled; as A the feed shows the incoming payment; the third call within the day is allowed, the fourth is `over_limit_period`.
Shortcut: preset `demo-ready` starts after D4 with one pending approval waiting. What each preset holds, as built: `demo-ready` = account A with all five integrations connected and a QUSDC allowance of 0.50; actions `pay_invoice` and `swap_to_qie`; agent "Treasury bot" (managed, 0.05 per call, 0.10 per day, one allowlisted recipient 0x91AF...3C0D, WQIE allowed, 7-day expiry, 0.02 already spent); one pending approval "Pay 0.20 QUSDC to 0x91AF...3C0D" (`over_limit_per_tx`); five executions. `busy` = `demo-ready` plus Wallet Insight (paid), QIE Name Resolver, Token Price Check (paused), agents Claude Code and Research agent (external, revoked) and about 60 executions. Step D8 (the paid action and the external agent) needs `busy`, because Wallet Insight exists only there; the "Agent pays an invoice" simulation executes once (0.03), "Agent swaps" (0.05) executes, a second invoice payment goes to approval because the daily budget is spent, "Agent exceeds cap" (0.20) always goes to approval.
Built-behaviour notes the checklist depends on: Monitor order is connection status, approval queue, totals, agents, feed. Resolved approval cards collapse into the feed after 8 s; expired and failed ones stay until dismissed. Edit and Revoke sit inside each agent's expandable Permissions panel. "Continue to wallet" on the create step creates the agent first (it stays "Needs signature" with a "Sign permissions" button if the user backs out or the transaction fails). A revoked agent cannot be edited. Test Connection lists the tools the agent would see (the key is shown once and not kept, so the mock does not replay it); a revoked or expired key shows the 401 copy. Studio: the sidebar starts with the Connections panel; signed out, the palette shows only the core nodes and the saved-actions menu offers the three starters (Pay invoice, Swap to QIE, Wallet Insight); a dry run of a write node ends with "Nothing was moved." and the Respond output reads `status: simulated`.

## 5. Failure branches (how to trigger, what must show)

| Id | Branch | Trigger (MOCK panel unless stated) | Expected |
|---|---|---|---|
| F01 | wallet missing | wallet provider = missing | the wallet dialog says to install QIE Wallet |
| F02 | connect rejected | connect = reject | the dialog explains and offers Retry |
| F03 | wrong network | network = wrong | banner and "Switch network"; money-moving buttons disabled until switched |
| F04 | RPC down | RPC = down | banner with Retry; Permissions shows an error, not stale numbers |
| F05 | session expired or account changed | expire session; switch account | sign-in prompt naming the account; no stale data |
| F06 | QUSDC allowance zero | allowance = 0 | QUSDC shows `needs action`; agent calls fail `no_allowance` with an "Approve more" link |
| F07 | insufficient QUSDC | balance = 0 | `insufficient_balance` copy: nothing was charged |
| F08 | approve rejected or reverts | transactions = reject or revert | the dialog says nothing changed; the pill stays `needs action` |
| F09 | invalid graph | add a second fund-moving node, a node after it, x402 Payment with a transfer, a node of a disconnected integration | refusal reason or node badge and message; Publish blocked |
| F10 | publish failure | publish = fails or graph invalid | the Authorize step shows the error; Try again works |
| F11 | per-call or daily cap | agent call above the cap | `pending_approval` with the reason chip |
| F12 | approval expired | clock +1 d | the card shows Expired; Approve is refused with `approval_expired` copy |
| F13 | approval signature rejected | wallet signing = reject | the card stays pending; message "Nothing was executed" |
| F14 | approval queue full | six over-cap calls | the sixth gets `approval_queue_full` |
| F15 | grant revoked, expired | revoke; clock +1 d | `policy_revoked` or `policy_expired` copy |
| F16 | recipient or asset not allowed; template missing | call to a new recipient; a swap with a transfer-only grant | `payee_not_allowed`, `asset_not_allowed`, `template_not_allowed` |
| F17 | swap faults | swap = slippage too high or no liquidity | `slippage_too_high`, `no_liquidity`; nothing moved |
| F18 | agent key revoked or expired | revoke key; key expire now; Test Connection | 401 "key revoked or expired" copy |
| F19 | action paused or unpublished | pause in Studio | the tool is absent from Test Connection; a call gets `action_paused` |
| F20 | x402 faults | x402 fault = intent_expired, replayed_nonce, resource_mismatch, invalid_signature, unsupported_token, wrong_network | typed errors on the external agent call; `settlement_pending` then succeeds on retry; `settlement_failed` shows nothing charged |
| F21 | slow API | latency = slow | skeletons and progress states on Studio and Monitor |
| F22 | narrow screen | 390 px on `/studio` | the "Studio is best on desktop" notice with a link to Monitor |

## 6. Click-through checklist (the user runs this; mark PASS or FAIL)

A line passes only if the screen is reachable by clicking and shows the stated result.
- [ ] S01 `/` at 1440 and 390: new tagline, four steps with the user's copy, exactly five integration cards, an inert coming-soon row, guardrails with the approval card; nothing named after the reference page.
- [ ] S02 `/` with reduced motion: ledger static, demos static, no flicker.
- [ ] S03 `/studio`: wallet dialog, then the Connections panel shows the five states; QUSDC dialog shows token, amount, spender, network.
- [ ] S04 Palette lists only core nodes and connected integrations' nodes; disconnecting QIEDEX removes its two nodes.
- [ ] S05 Saved-actions menu: starters, New action, switching actions restores each graph; refresh restores the exact graph.
- [ ] S06 Each new drawer opens with the right fields and helper text (transfer, quote, swap, QIE ID, Call paid API); the swap drawer shows quote, fee, minimum received, price impact and "WQIE".
- [ ] S07 Graph refusals and badges: second fund-moving node, node after it, x402 Payment with a transfer, disconnected integration.
- [ ] S08 Run shows a dry-run trace with `simulated` badges and "Nothing was moved."
- [ ] S09 Publish: Price (or Free), Authorize with the "what agents can do" summary, Live with the MCP endpoint or the REST and `agent-cli` example for a paid action.
- [ ] S10 `/monitor`: connection card, approval queue, totals, agents, feed in that order; empty states for no agents and no published actions.
- [ ] S11 Create agent: both modes; one `setGrant` signature; key shown once; Claude Code command with `AGEI_KEY`.
- [ ] S12 Permissions panel shows actions, templates, caps, expiry, recipients, assets, slippage, allowance, open approvals; Edit re-signs one `setGrant`.
- [ ] S13 Approval: card appears and the badge counts; Approve shows the typed-data summary then an explorer link; Reject executes nothing.
- [ ] S14 Revoke shows two steps and the partial-failure state.
- [ ] S15 Feed rows: success, failed with plain reason, settling, pending approval, rejected, incoming x402 payment, each with a link where a transaction exists.
- [ ] S16 Test Connection lists the agent's tools (and the two built-ins) or shows 401.
- [ ] S17 390 px: landing and Monitor have no horizontal scroll; Studio shows the notice.
- [ ] S18 Keyboard: tab through the wallet dialog, the Connections panel, the approval card and the permissions sheet; dialogs trap and restore focus; focus ring visible everywhere.
Failure branches: one line each, F01 to F22 of section 5.
Safety checks
- [ ] X01 In mock mode a full walk makes no request to `rpc*.qie.digital` or any backend; in live mode only the documented routes.
- [ ] X02 `localStorage` holds no agent key or delegate key and no plaintext bearer key.
- [ ] X03 Every money-moving step (approve, `setGrant`, `revokeAll`, approval signature) shows token, amount, spender or recipient and network in plain words before the wallet prompt.
- [ ] X04 No screen or tool description shows a failure code without a human message and a next step, and none claims more than the product does (no Trust Score number, no native QIE swap, coming-soon platforms never called integrations).

## 7. Mock to live swap map

| Mock piece | Real piece | Where it changes |
|---|---|---|
| `src/mocks/wallet.ts` | EIP-6963 QIE Wallet adapter (viem, `eth_signTypedData_v4`) | `createPorts()` only |
| `src/mocks/chain.ts`, `gate-core.ts` | `@agei/chain` reads, builders and simulation against `AgeiGate` | `createPorts()` only |
| `src/mocks/api.ts`, `engine.ts`, `facilitator.ts`, new executor and approvals mocks | `apps/web/src/app/api/**` over HTTP | `createPorts()` only |
| `src/mocks/mcp.ts` | a real `tools/list` POST with the agent key | `createPorts()` only |
| `src/mocks/agent.ts`, `agent-panel.tsx`, `simulate-menu.tsx` | Claude Code and `examples/agent-cli` | the panels are removed with the flag |
| `src/lib/contracts/**` | re-exports of `@agei/shared` | file contents, same export names |
| MOCK badge, control panel, mock wallet prompt | none | `NEXT_PUBLIC_AGEI_MODE=live` and `NEXT_PUBLIC_AGEI_MOCK_CONTROLS=0` |
