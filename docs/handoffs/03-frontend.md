# 03 - Frontend (role R3): Agei delta plan

Agent type: `me:frontend`. It cannot ask the user questions, so everything it needs is in this file, `contracts.md`, `docs/ui-flow.md` and the research files below. Rewritten 2026-11-20 for Agei. The UI phase (mock-backed, three screens) is DONE and is the starting point: this file is a DELTA plan, not a build-from-scratch plan. Deadline 23:59 CET 2026-11-30. Read "Standing rules" in `docs/handoffs/00-plan.md` section 15 first. `03a-ui-mock-phase.md` and `03b-mock-layer-spec.md` are historical: do not follow them (the 26-screen route list in them no longer exists).

## Status after the frontend phase (2026-11-20, PM; read before the delta plan below)

Done on mocks, not type-re-verified after the last fixes (one `tsc` pass, five source errors fixed and read back), not tested, not built: delta plan sections 1 (rename, except the package name and dev command, which the user deferred), 2 (landing, with the user's overrides: the H1 stays "Give AI the power. Keep control."), 3 (Studio, all nodes available including `x402_call` as "Call paid API"), 4 (Monitor), 5 (ports and mocks). Overrides and shipped details: `docs/handoffs/frontend-phase-brief.md` and `frontend-phase-shared-layer.md`. Where this file and those two differ, they win (the user's latest word). Still to do for R3: G1 (re-export `@agei/shared`), section 6 (live wiring), section 7 (spikes S-R3-1 to S-R3-3; S-R3-1 is the first and not done), the assets file update (`docs/reports/r3-assets.md` was not touched), the narrow-screen, design-review and animation-qa passes, and these leftovers:
- Landing: demos keep looping while their card is hidden (pause until active); decorative demo text is about 7 px at 390 px; inert Approve and Reject pills are 32 px; dead code `step-mocks.tsx`, `motion/how-story.tsx` builders, `.ln-wordmark-mid`; the P1 contract strip.
- Studio: not verified in the browser: the node-level `integration_not_connected` badge, the `x402_call` and `api_request` drawers, the narrow-width notice, dialog focus return; dead `studio-demo.ts`; sidebar is 276 px and nodes 208 px wide.
- Monitor: wrong network, wallet missing and RPC down checked in code only; dead `use-tx-flow.ts`, `tx-progress.tsx`, `mocks/monitor-tags.ts`; `useCreateAgent` should replace C's direct port calls in live wiring (S2 made the hook key-safe).
- Shared and cleanup: old `components/analytics/**`, `components/history/**` and several compiling-but-unused `components/permissions/*` and `lib/permissions/*` files are dead; `lib/contracts/*.test.ts` and `config.test.ts` were updated but never run.
- Repository: `@qie/web` and `qie-agent-studio` names unchanged (user's later step); env flags read AGEI names first with a QAS fallback.

## Context - read first

1. `docs/handoffs/contracts.md`: sections 1 (ownership), 2 (constants), 3 (what the Gate does, so copy is honest), 4 (executor outcomes and the approval flow the UI drives), 6 (integrations, nodes, component catalogue), 7 (error codes), 8 (HTTP API and DTOs you consume), 9 (the text the MCP tools carry and the Connect instructions), 10 (names), 13 (env names).
2. `docs/PRD.md` (v2) in full: the four steps, the five integrations, the screens, the custody principles (the UI copy must never over-claim).
3. `docs/ui-flow.md`: the real 3-screen app, its demo path and failure branches (rewritten 2026-11-20); your changes must make every line true.
4. `docs/research/05-design-language-from-index-html.md` (the design contract; its sections 1-6 are embedded below) and `docs/research/06-qiedex-and-integrations.md` sections 2-7 (quote fields, wallet behaviour, QIE ID results the UI shows).
5. `docs/research/01-qie-chain-and-ecosystem.md` section 4 (QIE Wallet: EIP-6963 `rdns: me.qiewallet`, `window.qie`, chain switch and add, `accountsChanged` with `[]` is the only disconnect signal, `isMetaMask` is true so never branch on it).
6. `docs/research/03-mcp-hosting-and-agent-connection.md` section 4 (the Claude Code command and `.mcp.json` block; Test Connection semantics).
Next.js 16 differs from your training data: read the bundled docs in `apps/web/node_modules/next/dist/docs/` and obey deprecation notices before writing code (the repository's `apps/web/AGENTS.md` says the same).

### The existing code you are extending (read before changing; use `work:reuse-first`)

| Area | Files (under `apps/web/src`) | State |
|---|---|---|
| Routes | `app/page.tsx` (landing), `app/studio/page.tsx`, `app/monitor/page.tsx`, `app/layout.tsx`, `app/providers.tsx`, `app/not-found.tsx`, `app/error.tsx` | three screens, built |
| Landing | `components/landing/**` (hero, `how-it-works`, `step-demos`, `step-mocks`, `five-nodes`, `guardrails`, `live-feed`, `built-on-qie`, `final-cta`, `site-header`, `landing-footer`, `powered-marquee`, motion in `landing/motion/**`), `components/ledger/**` | built on the old copy |
| Studio | `components/studio/**` (`studio-screen`, `studio-canvas`, `studio-sidebar` = palette, `studio-top-bar`, `studio-node`, `node-editor` = drawer, `run-card`, `publish-sheet`, `connect-dialog` = wallet dialog, `use-studio-controller`, `studio-config`, `studio-demo`, `studio-node-meta`, `node-icons`), `stores/builder/**`, `lib/builder/**` | one local action seeded with Wallet Insight, fixed five-node dock behind `NEXT_PUBLIC_QAS_STUDIO_EXTENDED_NODES` |
| Monitor | `components/monitor/**` (`monitor-screen`, `monitor-dashboard`, `mcp-status`, `agents-row`, `agent-card`, `limit-sheet`, `revoke-dialog`, `call-feed`, `call-row`, `stat-figures`, `simulate-menu`, `use-tx-flow`, `tx-progress`, `wallet-modal`, `topbar`) | agents are on-chain policies of the mock Gate; one MCP key per action |
| Contracts and ports | `lib/contracts/**` (zod types, validator, catalogue, templates, money, x402, error copy, examples), `lib/ports/types.ts`, `lib/ports/index.ts` (`createPorts()`), `lib/hooks/**`, `lib/queries/**` | v0 shapes |
| Mocks | `mocks/**` (state, store, wallet, chain, api, engine, facilitator, gate-core, mcp, agent, presets, control panel, wallet prompt) | browser-only world, key `qas.mock.v1` |
| Possibly dead | `components/signin/**`, `components/permissions/**`, `components/analytics/**`, `components/history/**`, `lib/permissions/**` (the older multi-page design) | reuse pieces (for example `components/permissions/approve-dialog.tsx`, `use-wallet-action.ts`, `wallet-queue.tsx`, `lib/permissions/mcp-snippets.ts`), delete what stays unused at the end (P1) |

## Tools - skills and MCP

Load by name before the work they cover:
- `work:reuse-first`: before every component, inventory the repository (the table above) and installed dependencies; keep each change to the smallest diff.
- `work:nextjs-app-router` and `vercel:nextjs`: Server Components by default, `use client` only on leaves, hydration, `next/font/local`.
- `work:react-components`: props APIs, composition, state placement (the Connections panel, approval cards and Permissions panel follow it).
- `work:typescript-types`: types come from `@agei/shared` once it exists; validate API data at the boundary; no `any`.
- `frontend-design:frontend-design`: new surfaces must keep the quiet editorial character of the existing paper theme; no default-shadcn look.
- `work:motion-react` and `work:animation-qa`: UI motion with `motion`; run the animation checklist on every changed landing and monitor motion.
- `design-review:design-review`: WCAG 2.1 AA, focus, contrast, sizes, responsive; run per changed screen before you report it done.
- `vercel:react-best-practices`: render cost on the canvas and the feed.
- `vercel:deploy`, `vercel:env-vars`: preview deployments and env documentation.
- `mattpocock-skills:tdd`: only for pure logic you extract (graph rules helper, palette grouping, approval summary formatting); not for components.
- `code-review`: before each milestone report.
- MCP: `vercel` for deployment status and runtime logs. The Figma MCP is not used: there is no Figma file.
Avoid every Stellar and Solana skill, Privy, Reown/WalletConnect, ERC-4337, Hardhat, Playwright.
Verification tools (the user's global rules): drive the browser only through `browser-cdp`; take screenshots only with `screen-nav snap`; never `hypruse`, `grimblast`, `hyprctl` or GUI editors. The user's dev server on port 3100 is the user's: run no second `next dev` and do not stop theirs unless the PM says so; reuse it with `browser-cdp`. Wallet popups cannot be driven by an agent: for anything that needs the QIE Wallet to sign, write a numbered manual check into your report for the user and say it was not run by you.

## Owned paths

- `apps/web/**` except `apps/web/src/app/api/**` (R2). That includes `apps/web/package.json`, `next.config.ts`, `tsconfig.json`, `public/**`, `src/app/**` pages and layouts, `src/components/**`, `src/lib/**`, `src/mocks/**`, `src/stores/**`, `src/styles/**`, `src/fonts/**`.
- `docs/research/spikes/r3-*.md`, `docs/reports/r3-*.md` (the older `ui-*.md` reports stay as history).
Not yours: root workspace files and the lockfile (R2), `packages/**`, `contracts/**`, `examples/**`, `scripts/**`, README and CI (R4). When you need `@agei/shared` and `@agei/chain` as workspace dependencies you add them to `apps/web/package.json` yourself (it is your file); when you need a root change, ask the PM.

## Responsibilities

Everything below is a change to the existing app. P0 means on the demo path (`00-plan.md` section 6).
1. Rename and rebrand to Agei (P0).
2. Landing delta (P0).
3. Studio delta: Connections panel, integration-driven palette, new nodes and drawers, saved actions, publish changes (P0).
4. Monitor delta: Permissions panel, create-agent flow, approval queue, feed changes (P0).
5. Ports and mock-layer delta so every screen above runs on mocks first (P0, days 1-3).
6. Live wiring: swap the mock adapters for live ones in `createPorts()` and remove the mock affordances behind the flags (P0, days 4-6).
7. The typed-data spike S-R3-1 (P0, day 1).

## Scope

### In scope
- The delta plan below, the mock layer extensions it needs, the live adapters, spikes S-R3-1 to S-R3-3, previews on Vercel when the PM asks.
### Out of scope
- Anything under `apps/web/src/app/api/**`, the database, auth logic, the engine, the executor, contract code, ABI, typed-data builders and transaction builders (provided by `@agei/shared` and `@agei/chain`). If a helper you need is missing, report it; do not re-implement it.
- The reference page's name, wordmark, copy, partner logos, hands, coins or any PNG from `assets/`.
- A light/dark switch, i18n, mobile editing of the graph, OAuth, any marketplace UI, any route other than `/`, `/studio`, `/monitor`.
- New dependencies (the approved list is `contracts.md` section 12; there is no `wagmi`).

## Hard rule: do not ship the reference page's identity

`index.html` is a pixel clone of another fintech page and is used only as a style reference. The hackathon disqualifies simple clones. Do not ship its name, wordmark, copy, partner logos, hand or coin PNGs; do not hotlink or reproduce them; do not use its fixed 1457 x 925 absolute "stage" technique. Reuse only the tokens, type roles, shapes and motion language (the existing app already does). The wordmark is `agei`: lowercase Manrope 700 at -0.065em tracking with the small mono `on QIE` suffix. List every shipped asset and its provenance in `docs/reports/r3-assets.md` (update the existing file). A grep for the reference page's brand name must find nothing in `apps/web`.

Use app-scale minimum sizes and WCAG 2.1 AA contrast: body 14 px or above, controls 12-13 px, mono labels and eyebrows 11 px or above, `#7c7c7c` text only at 16 px or above (otherwise `#666`), interactive targets at least 36 px high on desktop and 44 px on touch. Decorative ledger text is `aria-hidden` and exempt, and nothing readable sits under it without the clear-zone mask.

## Agei delta plan

### 1. Rename (P0, day 1)

| What | From | To |
|---|---|---|
| Wordmark text (`components/brand/wordmark.tsx`) and default aria-label | `agentstudio`, "agentstudio on QIE, home" | `agei`, "agei on QIE, home" |
| Site header and footer marks (`landing/site-header.tsx`, `landing/landing-footer.tsx`) | "QIE Agent Studio", "QIE Agent Studio home" | "Agei", "Agei home" |
| Studio and Monitor top bars aria labels (`studio-top-bar.tsx`, `monitor/topbar.tsx`) | "agentstudio, home", "Back to agentstudio home" | "agei, home", "Back to Agei home" |
| `app/layout.tsx` metadata | "agentstudio on QIE" | title default "Agei", template "%s \| Agei", application name "Agei", description from the PRD summary |
| `app/page.tsx` metadata | "QIE Agent Studio: AI agents that build, pay and are watched on QIE" | "Agei: Connect your finance. Empower your AI." |
| Strings in `components/signin/**`, `studio/publish-sheet.tsx` ("Publish ... on agentstudio"), `mocks/api.ts`, `mocks/wallet.ts` | agentstudio / Agent Studio | Agei |
| Bearer key prefix, MCP key placeholder env (`mocks/api.ts`, `mocks/presets.ts`, `lib/permissions/mcp-snippets.ts`) | `qas_live_`, `QAS_KEY` | `agei_live_`, `AGEI_KEY` |
| Env flags (`lib/config.ts`, `app/monitor/page.tsx`) | `NEXT_PUBLIC_QAS_MODE`, `NEXT_PUBLIC_QAS_MOCK_CONTROLS` | `NEXT_PUBLIC_AGEI_MODE`, `NEXT_PUBLIC_AGEI_MOCK_CONTROLS`; delete `NEXT_PUBLIC_QAS_STUDIO_EXTENDED_NODES` |
| localStorage key (`mocks/state.ts`) | `qas.mock.v1` | `agei.mock.v1` |
| Package name (`apps/web/package.json`) | `@qie/web` | `@agei/web` |
Internal CSS prefixes (`qas-`, `ln-`) and component file names stay unless a file is replaced below. Existing unit tests that the rename or the shape changes break are updated or deleted by you (no new test files except for the extracted pure logic named in Tools).

### 2. Landing (P0)

- Hero (`landing-hero.tsx`): `H1_LINES = ["Connect your finance.", "Empower your AI."]`; eyebrow `// FINANCE FOR AI AGENTS ON QIE`; sub "Build once, connect everywhere, and let AI act within your rules."; the CTA stays "Open Studio".
- Four steps (`how-it-works.tsx`, with `step-demos.tsx` and `step-mocks.tsx`): titles and bodies use the user's copy exactly: 1 "Connect your platforms" (Bring wallets, DeFi protocols and financial APIs into one workspace.), 2 "Build your actions" (Combine swaps, transfers, payments and financial services into custom workflows.), 3 "Set your permissions" (Define spending limits, transaction caps and access rules.), 4 "Let your agent execute" (Connect through MCP and let your agent perform approved actions, powered by QIE and x402.). Rail labels: Connect, Build, Permit, Execute. Demo order and content: ConnectDemo first (five integration tiles lighting up in turn: QIE Wallet, QUSDC, QIEDEX, QIE ID, HTTP and x402), DesignDemo second (nodes drawn from those integrations), RulesDemo third (a grant with per-call and per-day caps and an expiry, plus a pending approval row), ExecuteDemo fourth (an MCP tool call, a transaction link, a `pending_approval` result).
- Five integrations (replace `five-nodes.tsx` with `five-integrations.tsx`; section id `integrations`; reuse `NodesStory` motion and the card layout; the anchor in `site-header.tsx` becomes "Integrations"): eyebrow `// FIVE INTEGRATIONS`, title "Five integrations, native to QIE.", line "Connect once. Build with all of them." Cards, same anatomy as the node cards (icon, title, chip): QIE Wallet (chip `balances`), QUSDC (`transfer`), QIEDEX (`swap`), QIE ID (`.qie names`), HTTP and x402 (`paid APIs`). Under the track a row labelled `// COMING SOON` with six muted dashed chips: QIELend, QIE Oracle, QIE Bridge, QIEDEX Staking, Payment APIs, Banking APIs. They are non-interactive (no link, no button, no hover state), carry `aria-label` "Not available yet" and no logos. No other platform is named anywhere on the page as an integration.
- Guardrails (`guardrails.tsx`): title "You hold the limits."; line "Per call, per day, revoke any time. Above the cap, your agent asks."; align the sample numbers with the demo (per call 0.05, per day 0.10); add a third element, a pending-approval card ("Pay 0.20 QUSDC to 0x91AF…3C0D", chip `pending_approval`, inert Approve and Reject pills).
- `final-cta.tsx`: the two title lines become "Connect your finance." and "Empower your AI."; buttons Open Studio and Monitor.
- `powered-marquee.tsx` `MARKS` already lists QIE Wallet, QIEDEX, QIE ID, MCP, x402, QUSDC: keep exactly these; add nothing else.
- `built-on-qie.tsx`: line "Wallet, DEX, identity and QUSDC, over MCP and x402." stays. P1: a small strip with the verified `AgeiGate` address and explorer link read from `@agei/chain` `deployment` (before the deploy it says "mainnet deploy pending").
- `components/ledger/vocabulary.ts`: replace entries with Agei vocabulary (for example `ACTION: pay_invoice`, `AGENT: treasury-bot`, `GRANT: ACTIVE`, `TEMPLATE: swap`, `SWAP: QUSDC>WQIE`, `APPROVAL: PENDING`, `ROUTER: QIEDEX`, `x402: SETTLED 0.010000 QUSDC`, `CHAIN: 1990`); keep the mono, deterministic generation.
- Reduced motion stays exact: the new demo tiles and chips animate only under `MOTION_OK`.

### 3. Studio (P0)

- Actions (`studio-top-bar.tsx`, new `studio-actions-menu.tsx`, `use-studio-controller.tsx`): the studio stops being one local action. A dropdown next to the action name lists the owner's saved actions (name and a Draft, Published or Paused pill) from `api.actions.list()`, "New action", and (P1) Duplicate and Delete draft. Choosing one loads its graph into the builder store. An empty workspace offers three starters built from `lib/contracts/examples.ts` (add `payInvoiceGraph`: Trigger `to` and `amount`, QUSDC Transfer, Respond; `swapToQieGraph`: Trigger `amount`, QIEDEX Swap, Respond; keep `walletInsightGraph`: Trigger, x402 Payment, QIE Wallet, Condition, Respond). Remove the `STUDIO_LOCAL_ACTION_ID` seeding.
- Connections panel (new `studio/connections-panel.tsx`, mounted at the top of `studio-sidebar.tsx`; a five-dot status rail in the collapsed state): a card "Connections" with five rows in this order: QIE Wallet, QUSDC, QIEDEX, QIE ID, HTTP and x402. Each row: icon, name, one-line tagline from the catalogue, a status pill (`connected` filled with a dot, `needs action` dashed outline, `not connected` plain outline) and one button. Rules: QIE Wallet "Connect" opens the existing wallet dialog (`connect-dialog.tsx`); QUSDC "Connect" opens a new Approve allowance dialog (reuse `components/permissions/approve-dialog.tsx` and `use-wallet-action.ts` patterns): amount field defaulting to 0.50 QUSDC with a recommended cap and a visible warning above 5, never an "unlimited" option, and a plain summary before the wallet prompt (token QUSDC, amount, spender = the Gate with an explorer link, network QIE 1990), then `chain.buildApprove` -> `wallet.sendTransaction` -> `waitForReceipt` -> `api.integrations.refresh("qusdc")`; QUSDC Disconnect is `approve 0` behind a confirm dialog; QIEDEX, QIE ID, HTTP and x402 connect with one click (`api.integrations.connect`) and are disabled with the tooltip "Connect QUSDC first" or "Connect your wallet first" when their `requires` are not met. Below the five, a collapsed "More platforms, coming soon" list of the six catalogue entries with no buttons.
- Palette (`studio-sidebar.tsx`, `studio-config.ts`): build it from `useComponents()` (`api.components()`), grouped by integration with mono group headers: Core (Trigger, Condition, Respond), QIE Wallet, QUSDC, QIEDEX, QIE ID, HTTP and x402. Delete `CORE_NODE_TYPES`, `EXTENDED_NODE_TYPES`, `STUDIO_FLAGS`, `DOCK_NODE_TYPES`; `DOCK_HINTS` and `PALETTE_CHIPS` come from the descriptor (`description`, a `moves funds` chip for `moves: "funds"`). Unconnected integrations contribute nothing (P1: a locked group with "Connect to unlock").
- Nodes: add `qusdc_transfer`, `qiedex_quote`, `qiedex_swap`, `x402_call` and keep `qie_id`, `api_request` (P1 nodes appear only when the catalogue marks them available). Update `node-icons.ts`, the chip function in `studio-node-meta.ts` (transfer shows the amount in QUSDC and a short recipient; swap shows the amount and `to WQIE`; `x402_call` shows the host; `qie_id` shows the name), and `node-editor.tsx` drawers (schema-driven from the descriptor's `configSchema` and `uiHints`): transfer and swap carry the helper "Moves QUSDC from your wallet through the Gate, only inside an agent's permissions."; the swap drawer shows a quote preview (expected out, minimum received, fee 0.30 percent, price impact) from the `qiedex_quote` read, and says the output is WQIE, wrapped QIE; `qie_id` shows "Trust Score: not available on QIE yet" as a disabled option; `x402_call` says it pays only APIs that speak the `qie-gate` scheme.
- Validation (`studio-validation.tsx`, `canAddNode`): messages and node badges for `write_node_limit`, `work_after_write`, `payment_with_write`, `integration_not_connected` (the message links to the Connections panel), alongside the existing rules.
- Run (`run-card.tsx`, `studio-run.ts`): dry run only; remove the paid mode and the funded/empty sample selector. Write nodes show "Would send 0.03 QUSDC to 0x…" with a `simulated` badge and the line "Nothing was moved."
- Publish (`publish-sheet.tsx`): steps Price, Authorize, Live stay. Price appears only when the action has an `x402_payment` node (otherwise it reads "Free"); Authorize adds a "What agents can do with this" summary from the version `requirements` (templates and integrations; "moves funds" in plain words); Live shows the MCP endpoint and the Claude Code command with `AGEI_KEY`, the line "Create an agent in Monitor to let it call this action", and the button "Open Monitor"; a paid action shows the REST endpoint and an `agent-cli` example instead of MCP.

### 4. Monitor (P0)

- Order on the page (`monitor-dashboard.tsx`): connection status, the approval queue, totals, agents, call feed.
- Top bar (`monitor/topbar.tsx`): a badge with the number of pending approvals next to the Studio link.
- Connection card (`mcp-status.tsx`): per selected agent, the MCP endpoint, the key state and prefix, the Claude Code command, a Test Connection button (real `tools/list` with the key; shows 401 versus OK with the tool names). Keys are shown only once, at creation.
- Approval queue (new `approval-queue.tsx` and `approval-card.tsx`): empty state "Nothing is waiting for you." Each card: agent label, action name, a plain summary ("Send 0.20 QUSDC to 0x91AF…3C0D", "Swap 0.50 QUSDC to WQIE, at least 3.1 WQIE"), a reason chip (`over the per-call cap`, `over the daily budget`) with the cap numbers, a countdown to expiry, Reject (outline pill) and Approve (dark pill). Approve runs `api.approvals.prepare` -> shows the summary again with the typed data fields (recipient or output asset, amount, expiry) -> `wallet.signTypedData` -> `api.approvals.approve` -> a toast with the explorer link; failures use `describeError` copy (wallet rejected, expired, no allowance, insufficient balance). Reject calls `api.approvals.reject`. A resolved card collapses into the call feed.
- Agent card and Permissions panel (`agent-card.tsx`, new `permissions-panel.tsx`): keep the spend bar and the countdown; add an expandable Permissions panel with Actions (chips of the allowed actions), Can (Transfer and Swap chips), Per call, Per day, Expires, Recipients (short addresses, count, copy), Output assets (WQIE), Slippage, Allowance (read from the chain, with "Approve more" opening the Approve allowance dialog), and open approvals. Buttons: Edit permissions and Revoke.
- Create and edit permissions (replace `limit-sheet.tsx` with `permissions-sheet.tsx`; the "Add agent" card opens `create-agent-sheet.tsx`): step 1 label and mode (Managed key for MCP agents such as Claude Code, or "I bring my own key" with an address field and a hint to run `agent-cli address`); step 2 allowed actions (multi-select of published actions), templates, per-call and per-day caps with the committed-total warning already in the code, expiry, recipient allowlist editor (add, remove, validate addresses), output assets, slippage (default 0.5 percent, hard max 5); step 3 review and sign: one `setGrant` transaction (plus an `approve` first when the allowance is zero), then the key shown once (`feedback/key-reveal.tsx`) with the Claude Code command. Editing re-signs one `setGrant`.
- Revoke (`revoke-dialog.tsx`): confirm, then two visible steps: revoke the key at once (off-chain, `api.agents.revoke`), then send `revokeAll` on chain; if the wallet transaction is rejected the card says "Key revoked. The on-chain permission is still active until you confirm." with Retry; `sync` finishes it.
- Feed (`call-feed.tsx`, `call-row.tsx`, `monitor-model.ts`): rows show agent, tool, amount, state (success, failed with the plain reason, settling, `pending approval`, `rejected`), `via` and the explorer link; incoming x402 payments show the payer. `simulate-menu.tsx` (mock only) gets "Agent pays an invoice", "Agent swaps", "Agent goes over the cap", "Agent after revoke".
- Selectors: the action selector in `mcp-status.tsx` becomes an agent selector (an agent may be allowed several actions).

### 5. Ports and mocks (P0, days 1-3)

- `lib/ports/types.ts`: add `api.integrations` (`list`, `connect`, `disconnect`, `refresh`), `api.agents` (`list`, `create`, `patch`, `permissions`, `sync`, `revoke`, `regenerateKey`), `api.approvals` (`list`, `prepare`, `approve`, `reject`); change `api.test` to dry run only; remove `api.connections` and `api.library`; keep `api.secrets` (P1). `ChainPort`: replace `buildSetPolicy`, `buildRevokePolicy`, `buildSetPayee`, `listPolicies` and the delegate-keyed `readExposure` with `buildSetGrant`, `buildRevokeAll`, `readAllowance`, `readGrant`; keep `buildApprove`, `simulate`, `waitForReceipt`, `getBlockNumber`, `readBalances`. `WalletPort` is unchanged (`signTypedData` already exists). Shapes follow `contracts.md` sections 6 and 8 exactly.
- Mocks (`mocks/**`): a mock Gate model for grants, windows, the two templates and owner-signed one-offs (extend `gate-core.ts`), a mock executor with the decision table of `contracts.md` section 4, a mock QIEDEX quote (the formula of research 06: 0.3 percent fee, reserves 28,614.54 WQIE and 4,570.61 QUSDC), mock agents, approvals and integration connections, presets `fresh`, `demo-ready` (all five connected, two published actions, agent "Treasury bot" with a grant, one pending approval) and `busy`; the MOCK control panel gains forced outcomes for approval (wallet rejects the signature, intent expired), swap (`slippage_too_high`, `no_liquidity`), and QUSDC (allowance 0, balance 0).
- `src/lib/contracts/**`: until R2 publishes `@agei/shared` (target 2026-11-21 14:00) you update these files to `contracts.md` v1; the day it lands, replace every file there with a re-export keeping the same export names and delete duplicated logic (G1 in `00-plan.md` section 8).

### 6. Live wiring (P0, days 4-6)

`lib/ports/index.ts` `createPorts()` returns live adapters when `NEXT_PUBLIC_AGEI_MODE=live`: wallet (EIP-6963 `me.qiewallet`, then `window.qie`, then `window.ethereum`; viem; chain add and switch with the 4902 path; `accountsChanged` with `[]` drops the session), chain (`@agei/chain`: reads, builders, `simulateTx`; the RPC failover transport; if the five public RPCs reject browser CORS, report it and R2 adds a read route), api (a typed fetch client using the cookie session, response bodies parsed with the shared zod schemas), mcp (a real `tools/list` POST with the key). Remove the MOCK badge, the control panel and the mock wallet prompt behind the flags. Wallet rules: connect only on a user action; never branch on `isMetaMask`; compare `eth_chainId` numerically; never depend on a `disconnect` event; every money-moving step (approve, `setGrant`, `revokeAll`, approval signature) shows token, amount, spender or recipient and network in plain words before the wallet prompt.

### 7. Spikes (record in `docs/research/spikes/r3-frontend.md` with date, command and result)

- S-R3-1 (P0, first two hours, the most important): does the QIE Wallet render the Agei `Intent` typed data (12 fields, `contracts.md` section 3) readably and sign it with `verifyingContract` set to an arbitrary address on chain 1990? Build a dev-only page `/spike/typed-data` signing the exact domain and type string with the connected wallet and showing the signature; mark it with the single line `// TEMPORARY — spike page for S-R3-1; delete with apps/web/src/app/spike` while it exists. You cannot click the popup: write numbered steps for the user (10 minutes, by 2026-11-22), state that you did not run it, and delete the page afterwards. If it fails the approval flow uses the wallet-transaction fallback of `contracts.md` section 3.
- S-R3-2: EIP-6963 announcement and ordering of the QIE Wallet in the user's browser; chain add and switch; `accountsChanged` with `[]`.
- S-R3-3: RPC failover from the browser (CORS on the five public RPCs).

## Design-system inventory (verbatim from docs/research/05-design-language-from-index-html.md sections 1-6; "Measured" = quoted from the source CSS/JS, "Extension" = proposed for app UI)

### 1. Character in one paragraph
Quiet, high-contrast editorial fintech. A warm-light-gray page, near-black serif headlines at large size with tight tracking, a clean humanist sans for reading text, and a monospace voice for everything machine-like (eyebrows, pills, ledger text). Controls are dark pills, never boxes. The only decoration is a faint monospace "ledger" of transaction fields behind the hero, which flickers softly and scrambles under the pointer, plus slowly drifting painted art. Everything is monochrome; hierarchy comes from size, weight, tracking and grey steps, not colour.

### 2. Measured tokens

Colour (all greys; there is no accent colour)

| Token | Value | Used for |
|---|---|---|
| `--bg` | `#f0f0f0` | page/frame background, `theme-color` |
| outer backdrop | `#0c0c0c` | `html`/`body` behind the frame; frame has `border-radius:6px` and `inset -1px 0 0 #b4b4b4` |
| `--ink` | `#000` | h1, wordmark, hover text |
| `--ink-2` | `#4a4a4a` | nav links |
| sub copy | `#444` | hero paragraph |
| eyebrow | `#666` | mono eyebrow (contrast on `#f0f0f0` about 5.0:1, passes AA) |
| powered label | `#7c7c7c` | "Powered by" (about 3.65:1, fails AA for body-size text; fine only because it is decorative at 8.3 px) |
| `--pill` / `--pill-ink` | `#505050` / `#eee` | dark pill button |
| pill hover | `#2a2a2a` | dark pill hover |
| line pill | border `#555`, text `#555`; hover fills `#505050`, text `#eee` | outline pill |
| CTA | bg `#494949`, `box-shadow: inset 0 0 12px rgba(255,255,255,.1)`; hover bg `#2b2b2b` | primary CTA |
| ledger ink | `rgba(0,0,0,a)` with a in {.36,.30,.15,.065}; "hot" `rgba(0,0,0,.42)` | ledger text |
| focus ring | `2px solid #000`, offset 3 px, radius 999 | `:focus-visible` |

Type

| Role | Family | Weight | Size / line | Tracking | Notes |
|---|---|---|---|---|---|
| Display h1 | Newsreader | 360 (variable axis) | 72 / 73 px | -0.04em | `font-optical-sizing:auto`, centered, two lines, mobile `clamp(30px, 9.6vw, 68px)` / 1.02 |
| Wordmark | Manrope | 700 | 25 / 28 px | -0.065em | lowercase (the source's own wordmark: do not reuse; the recipe is reused for the new wordmark) |
| Body / sub | Manrope | 400 | 14.5 / 24.5 px | -0.026em | `#444`; mobile 14 / 1.65, `text-wrap:balance` |
| Nav links | Manrope | 400 | 12.5 px | -0.03em | `#4a4a4a`, hover `#000`, gap 39.2 px |
| Eyebrow | Geist Mono | 400 | 9.6 / 12 px | 0 | uppercase, prefixed `// ` |
| Pills / CTA | Geist Mono | 400 | 9.6-9.8 px | 0 | uppercase, `white-space:nowrap` |
| Label | Geist Mono | 400 | 8.3 / 12 px | +0.1em | uppercase, `#7c7c7c` |
| Ledger | Geist Mono | 400 | 8.6 / 12.49 px | 0 | monospace cell width 0.6em |

Pairing rule that carries to the app: serif = voice and numbers that matter, sans = reading text and control labels, mono = anything a machine produced (ids, addresses, hashes, prices, status, node type, timestamps).

Shape, spacing
- Radius: pills `999px`; frame `6px`; no cards or boxes in the source at all.
- Pill height 32.8 px, CTA 41 px tall x 130.5 px wide, padding-left 23.5 px, leading 4 px dot (`#eee`) with 15 px gap.
- Source layout is a fixed 1457 x 925 absolute-positioned "stage" scaled by `--k = width/1457`, with a separate reflow under 860 px. Do not copy this pattern for the app (it is a pixel-clone technique). Use normal responsive layout with the tokens above.

### 3. Components present
1. Nav: wordmark left, four centered text links, dark pill "Log in" + outline pill "Contact us" right.
2. Hero stack: mono eyebrow, serif h1 (two lines), sans sub (two lines), dark CTA pill with dot.
3. Logo strip: "Powered by" mono label over a marquee (32 s linear, edge mask `linear-gradient(90deg, transparent -3%, #000 12%, #000 88%, transparent 97%)`). (Not shipped: partner logos are the cloned page's.)
4. Ledger field: 12.49 px row pitch of mono items such as `STATUS: CONFIRMED`, `AMOUNT: 248,950.00 USD`, `SETTLEMENT_ID`, `BLOCK_HASH: 0xA91F82C7`, `API_RESPONSE: 200 OK`, `ENCRYPTION: AES-256`. Opacity is weighted by position: bright in an ellipse above the headline, fully cleared in an ellipse around the headline so text stays legible. Deterministic LCG (seed 20261013) so the field is stable across loads.
5. Art layer: two painted hands and five gold coins that bob. (Not shipped: replaced by the new node-graph motif.)

### 4. Motion language (measured)

| Motion | Spec |
|---|---|
| Art drift | `ease-in-out infinite alternate`, 7-8 s, translate only |
| Coin bob | 5.2-6.6 s, `translate3d(0,-5px..6px,0) rotate(+-r)` |
| Ledger flicker | 30% of items animate opacity from 0.25-0.65 to 1, 4-11 s alternate, random negative delay |
| Pointer scramble | within 140 px of the pointer a ledger item swaps its letters/digits for random glyphs (`A-Z0-9` minus I/O), 6 ticks x 110 ms, lit to `.42`, restores after 400 ms; mouse and pen only, not touch |
| CTA hover | `translateY(-2px)`, `.25s cubic-bezier(.2,.7,.2,1)`, background darkens to `#2b2b2b` |
| Link/pill hover | colour/background `.2s` |
| Marquee | 32 s linear |
| Reduced motion | everything above is disabled, scramble is skipped |

Performance habits in the source worth keeping: `will-change:transform` only on moving art, transforms only (no layout animation), `requestAnimationFrame`-throttled pointer handler, passive listener, `aria-hidden` on decoration, alt text only on the first marquee copy.

### 5. How it becomes QIE Agent Studio (Extension)
- Brand: new lowercase wordmark in the Manrope 700 / -0.065em recipe ("agentstudio" with a small mono "on QIE" suffix). Never "aureon". Hero motif: CSS/SVG node graph (three pill nodes joined by a hairline, one coin glyph travelling the wire) built from the same grey tokens.
- Ledger texture, reused with real data: swap the fake items for the product's own vocabulary: `ACTION: swap_and_pay`, `x402: SETTLED 0.010000 QUSDC`, `GATE: POLICY_OK`, `PER_TX_LIMIT: 5.00`, `TX: 0x...`, `CHAIN: 1990`, `BLOCK: 12019048`. Use it on the landing hero and as the faint builder-canvas background and empty states. Never let it sit under readable controls without the clear-zone mask.
- App shell: page `#f0f0f0`; surfaces are `#f7f7f7`/`#fff` panels with a 1 px `rgba(0,0,0,.10)` hairline instead of shadows; the left palette and right config drawer are panels, the canvas is the bare `#f0f0f0` with the ledger dots/texture at 4-6% opacity.
- Buttons: primary = the dark pill (`#494949`, inset glow, hover `#2b2b2b`, -2 px lift); secondary = outline pill (`#555`); destructive = same outline pill with text and border `#000` plus a confirm step (revoke, pause, unpublish). No colour-coded buttons.
- Status without colour traps: Draft, Published, Paused as mono uppercase pills: Draft = outline `#555`; Published = filled `#000` with a 4 px dot like the CTA; Paused = outline with dashed border. Success/failure in History may add one muted signal colour each (`#1f6f3f` and `#a32121`) but always paired with a text label and icon.
- Node cards: pill-radius headers are wrong for dense cards; use 10-12 px radius cards with the node type in mono uppercase eyebrow, the node title in Manrope 600 14 px, and values in mono. Handles are 8 px black dots; the selected node gets the 2 px black focus ring (the source's ring style). Wires are 1.5 px `#000` at 60%, animated dash only while a test run is executing.
- Numbers: spend limits, prices, balances, counts in Newsreader at large size (for example `0.010000 QUSDC` with the unit in mono). This is the product's signature on the dashboard and permission screens.
- Minimum sizes: use at least 11 px (labels) and 12-13 px (controls); keep body text at 14 px or above; `#7c7c7c` text only at 16 px+ or replace with `#666`. Target WCAG 2.1 AA.
- Motion in the app: calm. Builder gets: node drop settle (150 ms), wire draw, test-run trace highlighting node by node, and the CTA lift. Richer motion (ledger flicker, scramble) stays on the landing and empty states. Honour `prefers-reduced-motion` exactly as the source does, including the scramble.
- Responsive: the builder canvas is a desktop-first tool; for narrow screens show Dashboard, History, Connect and Permissions normally and show an "open on desktop to edit the graph" notice on the canvas route instead of a broken editor.

### 6. Token block to seed `globals.css`
```
:root{
  --bg:#f0f0f0; --ink:#000; --ink-2:#4a4a4a; --ink-3:#666; --ink-4:#7c7c7c;
  --pill:#505050; --pill-ink:#eee; --cta:#494949; --cta-hover:#2b2b2b; --pill-hover:#2a2a2a;
  --line:#555; --backdrop:#0c0c0c;
  --serif:"Newsreader",Georgia,"Times New Roman",serif;
  --sans:"Manrope",system-ui,-apple-system,"Segoe UI",sans-serif;
  --mono:"Geist Mono",ui-monospace,"SFMono-Regular",Menlo,Consolas,monospace;
  /* extensions, confirm in design review */
  --surface:#f7f7f7; --surface-raised:#fff; --hairline:rgba(0,0,0,.10);
  --ok:#1f6f3f; --bad:#a32121;
  --ease-out-soft:cubic-bezier(.2,.7,.2,1);
}
```
(That block is a seed for tokens, not a comment convention: your code has no comments, express "extensions" through variable names.) Fonts are local woff2 variable files with ranges 200-800 (Newsreader, Manrope) and 100-900 (Geist Mono); load them with `next/font/local` from `apps/web/src/fonts/`. Newsreader, Manrope and Geist Mono are SIL OFL fonts (not re-verified today: record the licence check in `docs/reports/r3-assets.md`).

PM-computed contrast on `#f0f0f0` (check again with `design-review`): `#666` 5.0:1, `#4a4a4a` 7.9:1, `#1f6f3f` 5.4:1, `#a32121` 6.6:1 (all AA for text), `#7c7c7c` 3.65:1 (fails AA below 18 px regular: never use for text under 16 px), `#eee` on `#494949` 7.8:1.


### Agei adjustments to the inventory (read with it)

- Wherever the inventory says `agentstudio` (the wordmark recipe, the brand paragraph), read `agei`. The wordmark recipe (Manrope 700, -0.065em, lowercase, mono `on QIE` suffix) is unchanged.
- As built, the app has already extended the inventory with a paper-card surface language (`paper-card`, `paper-card--ornate`, `paper-lift`, the seal and sweep decorations, the `--ln-*` landing tokens in `src/styles/paper-theme.css` and `src/components/landing/*.css`), the Studio's floating `qas-float` panels and `qas-ornate` frames, and the `qas-` utility classes. New surfaces (Connections panel, approval cards, Permissions panel, create-agent sheet) reuse these; do not invent a second surface language. The tokens in `src/styles/tokens.css` are the single token file.
- Status vocabulary for the new surfaces follows the inventory's rule (status never by colour alone): integration `connected` = filled mono pill with a 4 px dot; `needs action` = outline pill with a dashed border; `not connected` = outline pill; approval `pending` = outline with a dot, `executed` = filled, `rejected` and `expired` = dashed outline; success and failure signals may use `--ok` and `--bad` only paired with a text label and an icon.
- Numbers that matter (caps, spent, remaining, amounts, allowance) are Newsreader serif numerals with the unit in mono, exactly as the Monitor already does.

## Objectives

1. The three screens tell the Agei story end to end on mocks by 2026-11-23, so the user can click through `docs/ui-flow.md` and judge the flow before the live wiring.
2. Every P0 step of the demo path (`00-plan.md` section 6) works against the real API and the real chain by 2026-11-26.
3. The product looks and feels like the app already built (calm monochrome editorial fintech), is an obviously new brand, and never claims more than it does.

## Requirements (every item is tagged)

- P0 Rename and rebrand (delta plan section 1).
- P0 Landing delta (section 2): hero copy, four steps with the user's copy, five integrations with the coming-soon row, guardrails with the approval card, final call to action, ledger vocabulary.
- P0 Studio: Connections panel with the QUSDC allowance dialog; palette from the components catalogue; nodes and drawers for transfer, quote, swap; graph rule messages; dry-run copy for write nodes; saved actions menu with starters; publish changes (section 3).
- P0 Monitor: approval queue and the sign flow; agent Permissions panel; create and edit permissions sheet with one `setGrant` signature; revoke in two steps; feed rows for `pending approval`, `rejected`, `via` (section 4).
- P0 Ports and mocks delta (section 5) and the swap to `@agei/shared` (G1).
- P0 Live wiring (section 6) and the spike S-R3-1.
- P0 States and failures on every new surface: wallet missing, wrong network, wallet rejected, RPC down, allowance zero, insufficient balance, approval expired, key revoked; each with a human message and a next step (reuse `ErrorState`, `Banner`, `describeError`).
- P1 `qie_id` node and drawer; `x402_call` node and drawer; locked palette groups ("Connect to unlock"); the verified contract strip on the landing; duplicate and delete actions; history filters and totals chart polish; dry run as a given agent (the console shows would execute, would need approval, would reject); delete the dead code listed in the table once confirmed unused.
- P2 Native QIE transfer as a wallet-signed pending action; richer landing motion; keyboard canvas operation beyond React Flow's defaults.

## Dependencies

- From R2: `@agei/shared` v1 (2026-11-21 14:00; until then you edit the local contracts folder), then routes per `contracts.md` section 8 (auth, integrations, actions 2026-11-22 to 11-23; agents, approvals, MCP 2026-11-23 to 11-24; History 2026-11-26). Until a route lands you run on mocks built from `contracts.md`.
- From R1: `@agei/chain` constants (2026-11-21), reads and builders (2026-11-22), the Gate address in `deployment.ts` (2026-11-23).
- From the user: the wallet popups (never approved by an agent), the QIE Wallet in the browser, the typed-data check, the Vercel account for preview deploys.
- Feeds: R4 (the landing and app for the accessibility and review passes, the assets provenance file).

## Constraints

- No comments in code (only the one-line `// TEMPORARY — <what>; delete with <what>` for scaffolding that must exist temporarily).
- TypeScript strict; no `any`, no `@ts-ignore`, no non-null assertion to hide a nullable.
- Server Components are the default; `use client` only on the leaves that need interactivity (the canvas, the wallet button, forms, the approval flow), never on a layout or page to make one button work.
- Every animation respects `prefers-reduced-motion`, including the new landing demos.
- No new dependency; shadcn-style components only as restyled Radix primitives already in the repository.
- Never read, write or echo `.env*` files or any key. The agent key is shown once and kept only in component state; it never enters `localStorage`, a query cache or a log.
- Wallet rules as in section 6 of the delta plan.
- Do not copy `assets/*.png` or the reference logos; do not use the reference page's brand name anywhere.
- One `next dev` at a time on this machine (14 GB RAM): the user's server on 3100 is the one in use; `pnpm build` once per milestone at most (builds are auto-throttled; `next.config.ts` keeps `experimental: { cpus: 4, workerThreads: false }` and `productionBrowserSourceMaps: false`).
- No git commands. Do not edit `docs/handoffs/**`; report needed changes.
- No feature flags and no half-wired UI: nothing in the palette, the Connections panel or the navigation leads nowhere; the coming-soon entries are labelled as such and have no action.

## Deliverables

R3-M0 (2026-11-21, P0): rename (section 1), landing delta (section 2), the typed-data spike page and the user's manual-check steps in the report on day one, `docs/reports/r3-assets.md` updated.
R3-M1 (2026-11-22, P0): G1 (re-exports from `@agei/shared`), ports and mocks delta (section 5), Studio: Connections panel with the allowance dialog, palette from the catalogue, new nodes and drawers, validation messages, saved actions menu and starters, dry-run copy (section 3).
R3-M2 (2026-11-23, P0): Monitor on mocks: approval queue and sign flow, Permissions panel, create and edit permissions sheet, revoke in two steps, feed rows, publish sheet changes (sections 3 and 4). The report lists the click-through for the user against `docs/ui-flow.md`.
R3-M3 (2026-11-25, P0): live wiring (section 6): wallet, chain, api and mcp adapters; the MOCK affordances removed behind the flags; the first live demo steps 1-6 with the user.
R3-M4 (2026-11-26, P0): polish: the narrow-screen pass (landing, Monitor, and the Studio notice), `design-review` and `work:animation-qa` passes, landing final, screenshots, assets file.
R3-M5 (P1, after the PM confirms the P0 demo path is green on mainnet): the P1 items.
R3-M6 (P2): the P2 items.
Each milestone report lists screenshots (paths under `docs/reports/r3-shots/`), the manual wallet checks for the user, what was verified and how, and what is not working.

## Acceptance criteria

1. `pnpm typecheck`, `pnpm lint` and `pnpm build` pass; output pasted in the report; no `any`.
2. A case-insensitive grep of `apps/web/src` and `apps/web/public` for `agentstudio`, `Agent Studio`, `qas_live_`, `QAS_KEY`, `NEXT_PUBLIC_QAS_` finds nothing; a grep for the reference page's brand name finds nothing; `apps/web/src/fonts` holds only the three woff2 files taken from `assets/`; `docs/reports/r3-assets.md` lists every asset.
3. The landing shows the user's tagline, the four steps with the user's copy, exactly five integrations in `five-integrations.tsx` and a visibly inert coming-soon row; no other platform is presented as an integration (verified by reading the rendered page at 1440 and 390).
4. In Studio the palette contains only core nodes plus nodes of connected integrations (disconnect QIEDEX in the mock and its two nodes disappear); the Connections panel shows the five states; the QUSDC dialog shows token, amount, spender and network before the wallet prompt and refuses an amount above the typed balance warning without a confirm.
5. A second fund-moving node is refused with a visible reason; the four new graph problems render as node badges and messages; a dry run of a transfer says "Nothing was moved."
6. In Monitor, on the `demo-ready` mock preset: the approval card appears, Approve shows the typed-data summary and then completes with an explorer link, Reject removes it; the Permissions panel shows actions, caps, recipients, assets, slippage and allowance; Revoke shows the two steps and the partial-failure state.
7. The agent key appears once at creation and nowhere else: no `localStorage` entry, no network request other than the one that creates it (checked with `browser-cdp`), no console output.
8. Under `prefers-reduced-motion: reduce` (emulated through CDP) the ledger, the new landing demos and the card entrances do not animate; confirmed by screenshot pairs and computed `animation-name: none` on the new elements.
9. `design-review` per changed screen reports no AA failure: contrast at least 4.5:1, a visible focus ring on every interactive element, no readable text below 11 px, targets at least 36 px on desktop and 44 px on touch; the new dialogs trap and restore focus.
10. Narrow screens: landing and Monitor work at 390 px without horizontal scroll; Studio shows its desktop notice; screenshots attached.
11. Live (R3-M3): with `NEXT_PUBLIC_AGEI_MODE=live` the MOCK badge and panel are absent, the approve, `setGrant`, `revokeAll` and approval-signature steps each show their plain-words summary first, and the demo steps 1-6 run against the real routes; every wallet-signed step has a numbered manual check for the user.
12. The spike file records S-R3-1 to S-R3-3 with date, command and result; if S-R3-1 could not be run the first line of the report says so.
