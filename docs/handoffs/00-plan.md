# 00 - Master plan: Agei

PM plan, version 2, written 2026-11-20 (Friday). It replaces the 2026-11-19 plan for "QIE Agent Studio". Status: APPROVED by the user on 2026-11-20 for the frontend phase only (section 0a); backend and contracts wait for the next go-ahead. Deadline: 23:59 CET Monday 2026-11-30, QIE Hackathon 3.0, mainnet only. Target submission Sunday 2026-11-29; absolute personal stop 18:00 CET 2026-11-30.

Files: `contracts.md` (everything that crosses a role boundary, v1), `01-contracts-chain.md`, `02-platform-backend.md`, `03-frontend.md` (frontend delta plan plus the design inventory), `04-qa-security-submission.md`, `STATUS.md` (live state), `../PRD.md` (v2), `../ui-flow.md` (the real 3-screen app), `../research/01..06`. `03a-ui-mock-phase.md` and `03b-mock-layer-spec.md` are historical (the UI phase is done) and must not be followed.

## 0. Situation and what changed

The UI phase (2026-11-19 to 11-20) produced a mock-backed Next.js app in `apps/web` with three screens (`/`, `/studio`, `/monitor`), a typed ports layer (`src/lib/ports`), a mock adapter layer (`src/mocks`), zod contracts (`src/lib/contracts`), and no backend, no contract, no database. The user now repositions the product as **Agei** ("Connect your finance. Empower your AI.") and fixed six decisions on 2026-11-20: five QIE-native integrations (three real on mainnet), Option A custody with one policy-gate contract and allowlisted action templates, an approval queue in v1, x402 provider side as the main demo plus a small consumer node, still three pages with a Connections panel, a Permissions panel and an approval queue, and the rename.

What this does to the old plan: the Gate grows from "pay" into two templates (Transfer, Swap) with a router; managed agent keys (MCP agents cannot sign) become part of P0, which removes the old "Claude Code cannot sign a payment" limit for owner-side actions; the backend gains integrations, agents, an executor and an approval queue; the frontend is a delta, not a build; the schedule is ten days from 2026-11-21, with the mainnet deploy still targeted for about 2026-11-23.

## 0a. Plan status after the frontend phase (2026-11-20, PM)

The user said "yes" on 2026-11-20 and limited the first dispatch to the FRONTEND ONLY, mock and static. Answers received (final): "Agei" spelling and the `AgeiGate` rename accepted; the five integrations as read; funds-free delegate key (Option A); approvals only above a cap; swap output WQIE; real-money limits and the demo shape accepted; deployer and relayer funding and the mainnet deploy signing "handled later"; hackathon FAQ question skipped; track AI + Autonomous Agents; tests LATER; `git init` yes, with no commit and no deletion (reference files moved to `_archive/`); the package rename (`@qie/web` to `@agei/*`) is a separate later step.

Done on 2026-11-20 (agents H, S, A, B, C, S2, F; details in `STATUS.md` and `frontend-phase-brief.md`): repo hygiene; the shared layer (brand constant, domain types, ports, hooks, mock Gate, executor, quote, agents, approvals, three presets, forced outcomes, shared allowance dialog); Landing, Studio and Monitor rebuilt for Agei on the mocks. This is R3-M0, most of R3-M1 and R3-M2 of `03-frontend.md` in one pass, well ahead of the day 1 to 3 schedule below. Verification so far: one `tsc` pass (37 reported errors, 5 of them in source, the rest stale generated `.next` files; the 5 were fixed and read back, no second `tsc` was run by instruction), and HTTP 200 on `/`, `/studio` and `/monitor`. No test, lint or build was run.

What this changes in the schedule: R3 no longer needs days 1 to 3 for screens. R3's remaining work is G1 (swap the contracts folder for `@agei/shared` re-exports), the spike S-R3-1 (the QIE Wallet typed-data check, still NOT done: it needs the user for about ten minutes, schedule it on 2026-11-21 because the approval flow depends on it), live wiring (M3), the narrow-screen, design-review and animation passes (M4), and the leftovers listed in `STATUS.md`. R2 and R1 are unchanged and now start with the UI contract in hand: `contracts.md` v1.1 and `02-platform-backend.md` "UI v1.1 delta" are the adapted plan. Backend and contracts are NOT started: dispatch of R1, R2 and R4 waits for the user's go-ahead.

## 0b. Backend and contract phase: testnet first (2026-11-20, PM)

The user gave the go for backend and contracts (twice) and decided: start on the official QIE testnet (chain 1983), not on a mainnet fork and not on mainnet; mainnet deploy is a later step the user signs. Research on 2026-11-20 found that QUSDC, WQIE, the QIEDEX router and factory and QIE ID do NOT exist on testnet, so R1 deploys faithful test equivalents (6-decimal `TestQUSDC`, `TestWQIE`, a minimal Uniswap V2 factory, pair and router seeded with the mainnet pool's reserves) and every address sits behind a `NetworkProfile` (`contracts.md` section 2a, v1.2) so the same code moves to mainnet (eip155:1990, QUSDC `0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5`, router `0x08cd2e72e156D8563B4351eb4065C262A9f553Ef`) by configuration. The switch checklist is in `contracts.md` section 2a. Tests are later: the only verification is a clean `forge build`, a deploy script run on testnet, one `tsc` pass per package, and one end-to-end smoke script on testnet (connect, grant, allowance, one transfer and one swap through the Gate, one over-cap proposal that becomes a pending approval, one revoke). The common brief for every implementer is `backend-phase-brief.md`; it overrides this file and the role files where they disagree (fork and Foundry-suite requirements, mainnet-only wording, the day-by-day dates). Mainnet gates G3 to G5 apply to the mainnet move, which follows the testnet green run.

## 1. What we are building (one paragraph)

Agei is a hosted workspace where a wallet owner connects five QIE-native integrations (QIE Wallet, QUSDC, QIEDEX, QIE ID, HTTP and x402), composes them visually into saved actions, publishes the actions as MCP tools generated automatically from the saved actions, and gives each AI agent a key plus an on-chain Grant. The Grant lives in `AgeiGate`, a small non-upgradeable contract on QIE mainnet: the owner approves a capped QUSDC allowance to it and it executes only two allowlisted templates for an agent, a QUSDC transfer to an allowlisted recipient and a swap through the pinned QIEDEX router, enforcing a per-call cap, a daily cap, an expiry and revocation. An action above a cap becomes a pending approval in Monitor that the owner signs or rejects. The same contract is the settlement rail of a custom x402 scheme (`qie-gate` on `eip155:1990`) so a developer can monetise an action and an agent can pay an x402 API. QUSDC has no EIP-3009 and no permit and Permit2 is not deployed, so stock x402 cannot work on QIE; the Gate is the reason a custom scheme exists. The anvil fork (`--hardfork shanghai`) is for tests; contracts compile with `evm_version = shanghai`. Source of truth: `docs/PRD.md`, `contracts.md`, research 01-06.

## 2. Roles

| # | Role | Agent type | Owns (paths) | Handoff |
|---|------|-----------|--------------|---------|
| R1 | Contracts and Chain | `general-purpose` | `contracts/**` (except `test/adversarial`), `packages/chain/**` | `01-contracts-chain.md` |
| R2 | Platform Backend | `general-purpose` | root workspace files, `packages/{shared,server}/**`, `apps/web/src/app/api/**` | `02-platform-backend.md` |
| R3 | Frontend | `me:frontend` | `apps/web/**` except `src/app/api/**` | `03-frontend.md` |
| R4 | QA, Security, Submission | `general-purpose` | `examples/agent-cli/**`, `scripts/e2e/**`, `contracts/test/adversarial/**`, README, CI, `docs/{review,submission,runbooks}/**`, `docs/{architecture,threat-model}.md` | `04-qa-security-submission.md` |

Why four: two long chains (chain: Gate, deploy, real transactions; platform: engine, adapters, executor, approvals, MCP, x402) and one surface that already exists (R3 extends it). R4 is the independent eye and also owns the reference agent, so the contract is exercised by a second implementer from day 2 and the reviewer is never the author. The PM is not a role and writes no code. Each role runs as bounded milestones; the PM reviews before the next milestone.

Parallel-safety rules (full text in `contracts.md` section 1): every path has one owner; shared files (root `package.json`, lockfile) belong to R2; dependencies only from `contracts.md` section 12; roles report change requests instead of diverging; no role touches another's paths.

## 3. Dependency graph

```mermaid
flowchart TD
  U0[User: yes + answers + funded wallets] --> R1A[R1 Gate v1 + fork tests incl. real router]
  U0 --> R2M0[R2-M0 packages/shared v1: types, catalog, errors, codec]
  U0 --> R3M0[R3-M0 rename, landing, mocks extended]
  U0 --> R4M0[R4-M0 rules check, threat model, CI]
  R2M0 --> R3M1[R3-M1 swap to @agei/shared; Studio Connections, palette, new nodes on mocks]
  R3M0 --> R3M1
  R1A --> R1B[R1 @agei/chain + ABI freeze + runbook]
  R1B --> R4M1[R4-M1 adversarial tests + GO / NO-GO]
  R4M1 --> UDEP[User signs mainnet deploy 11-23]
  UDEP --> R1C[R1-M4 verify + deployment record]
  R2M0 --> R2M1[R2-M1 DB, auth, actions, integrations, engine + adapters]
  R1B --> R2M2[R2-M2 executor, agents, approvals, MCP tools, publish]
  R2M1 --> R2M2
  R1C --> R2M3[R2-M3 facilitator, x402 provider, mainnet executor]
  R2M2 --> R2M3
  R3M1 --> R3M2[R3-M2 Monitor Permissions and approvals on mocks]
  R2M2 --> R3M3[R3-M3 live wiring: createPorts live]
  R3M2 --> R3M3
  R2M3 --> R4M2[R4-M2 agent-cli + e2e fork]
  R3M3 --> G5{G5: P0 demo path green on mainnet 11-26}
  R4M2 --> G5
  R2M3 --> G5
  G5 --> P1[P1: QIE ID, x402_call, enrichment, history]
  G5 --> R4M3[R4-M3 hardening]
  P1 --> FREEZE{Feature freeze 11-27 18:00 CET}
  FREEZE --> R4M4[R4-M4 submission pack]
  R4M4 --> SUB[User submits 11-29]
```

Hard sequencing facts: R2-M0 (`@agei/shared` v1) precedes R3's swap of the contracts folder and every server milestone; R4's GO precedes the user's deploy; the deploy precedes every mainnet transaction; the P0 demo path is green before any P1 starts.

## 4. Contradictions found and how the PM resolved them

| # | Where | Contradiction | Resolution |
|---|-------|---------------|------------|
| C1 | Brief (decision 3: approval when an action exceeds a cap) vs the Gate (an agent signs its own Intents; a human cannot sign for the agent) | Approval needs a human signature that the Gate accepts. | Owner-signed one-off: an Intent whose `agent == owner` skips the grant (contracts.md section 3 rule 2). The queue is propose, pending, owner signs typed data, relayer submits. The allowance stays the ceiling |
| C2 | Brief (the agent never holds the user's key; MCP agents such as Claude Code cannot sign) vs "gate executes for the agent" | Who signs for an MCP agent? | Managed delegate: Agei derives a funds-free delegate key per agent (HKDF from `MASTER_KEY`), signs inside the on-chain grant only. External agents (agent-cli) sign their own. Flagged as open question (i): it is custody of a bounded key, not of the owner's key |
| C3 | Brief (nodes come from connected integrations) vs the existing UI (`DOCK_NODE_TYPES` is a fixed five behind an env flag) | The palette is static. | The palette is built from `GET /api/components`, which filters by the owner's connections; the flag `NEXT_PUBLIC_QAS_STUDIO_EXTENDED_NODES` is deleted |
| C4 | Brief ("Connections panel") vs the code's `Connection` type (an MCP bearer key) | Name collision. | The old `Connection` (bearer key) is folded into `Agent` (key plus delegate plus Grant). `Connection` in the UI now means an integration connection (`IntegrationView`) |
| C5 | Brief (swap through an allowlisted router; "no arbitrary contract calls") vs research 06 ("anyone can deploy new routers") | An owner-level router allowlist would let an owner allow a malicious router. | One router is pinned as an immutable constructor argument (the QIEDEX router); a grant only chooses the output asset (allowlist), with proceeds hard-wired to the owner |
| C6 | Brief (x402 consumer node) vs x402 reality | Stock x402 servers cannot accept QUSDC on QIE (no EIP-3009, no permit, no Permit2). | `x402_call` pays only `qie-gate` APIs (any Agei action); the node says so. It never enters the approval queue (amount known up front; over cap is a final error) |
| C7 | Research 01 s3 (1 WQIE quotes 0.032436 QUSDC) vs research 06 (0.159245, matching the market) | Contradictory depth and price for the same pool. | Research 06 wins (reproducible, matches the QIEDEX API and the QIE price); a correction note is added to research 01 section 3 |
| C8 | Research 03 s5 (MCP Connector node, paid tools over MCP) and PRD v1 | The MCP Connector and x402 over MCP add scope with no demo value in the new positioning. | MCP Connector dropped from v1; paid actions are served on the REST twin and agent-cli; MCP exposes owner-side actions for agent keys |
| C9 | Brief (QIE Wallet transfer and QUSDC transfer listed separately) vs the Gate (ERC-20 only) | A native QIE transfer cannot go through an allowance. | "QIE Wallet / QUSDC transfer" is one real capability (QUSDC transfer through the Gate); native QIE transfer is P2 (wallet-signed pending action). Open question (h) |
| C10 | Old 00-plan C4 and C11 (publisher A and payer B; payment node first) | Still valid. | Kept: the x402 demo uses two wallets; the graph rule `payment_after_work` stays |
| C11 | Old plan (Phase 1 UI then Phase 2) vs now | UI phase is finished. | There is one phase now; R3 extends mocks first (days 1-3), then wires live (days 4-6) |
| C12 | Repository state: no git, aureon reference assets, duplicate PRD | Public repo required; clones are a disqualifier. | R4 writes `docs/submission/repo-hygiene.md`; the user decides (question (e)) |
| C13 | `docs/ui-flow.md` (26 screens) vs the app (3 screens) | Outdated map. | Rewritten by the PM today |

## 5. Priorities, cut line and drop order

- P0 (the demo path must work end to end on mainnet): five integrations connectable (QUSDC through the on-chain approve); Studio build with the core nodes plus QIE Wallet, QUSDC transfer, QIEDEX swap, x402 Payment; publish; agents with on-chain grants (managed and external); MCP tools generated from saved actions; execution through the Gate (Transfer and Swap); the approval queue; revoke; the x402 provider flow with `agent-cli`; Monitor feed; landing with the five integrations and the coming-soon row; verified Gate on the explorer.
- P1 (credibility): HTTP request node with its SSRF guard and Secrets; QIE ID node; `x402_call` consumer node; QIEDEX quote enrichment; saved-actions duplicate and rename; history filters; Test Connection; totals charts; dry run as a given agent.
- P2: native QIE transfer as a wallet-signed pending action; allowlist violations as approvals; native QIE swap output; public access keys for paid actions on MCP; keyboard canvas polish.
- Rule: no role starts P1 while any P0 step of the demo path is red. The PM declares G5 and only then releases P1 dispatches.
- Drop order when behind, first to drop first: (1) totals charts and history filters (keep the feed and numbers); (2) `x402_call`; (3) dry run as a given agent; (4) duplicate and rename polish; (5) landing motion polish; (6) QIE ID node (a judged ecosystem component, so it goes late); (7) the Gate's swap template, replaced by the wallet-signed swap proposal through the approval queue (decision gate G2b below); (8) the second-wallet x402 rehearsal replaced by a one-wallet rehearsal recorded honestly. Never cut: Gate Transfer, grants, revoke, the approval queue, the x402 provider flow.

## 6. The demo path (defines P0), click by click

Wallets: deployer (deploys the Gate once, then idle), relayer (server env only, gas money), owner A (builds, owns the funds, publishes), payer B (x402 payer). Mainnet, real QUSDC, cents. Agents: Claude Code with a managed key (a real chat agent), and `agent-cli` with an external key for x402. Video budget 3 minutes 30 seconds.

1. Landing: the tagline, the four steps, the five integrations and the "coming soon" row. Click "Open Studio". [R3]
2. Studio: connect QIE Wallet as A on chain 1990. Connections panel: QIE Wallet connected. Connect QUSDC: the wallet prompt shows token, amount (0.50 QUSDC), spender (the Gate) and network; confirm. Enable QIEDEX, QIE ID, HTTP and x402. The palette fills with their nodes. [R3, R2, R1]
3. Build "Pay invoice": Trigger (`to`, `amount`), QUSDC Transfer, Respond. Build "Swap to QIE": Trigger (`amount`), QIEDEX Swap, Respond. Run a dry run: "would transfer 0.03 QUSDC (simulated)". Publish each (one wallet signature each). [R3, R2]
4. Monitor: Add agent "Treasury bot" (managed), allowed actions `pay_invoice` and `swap_to_qie`, per call 0.05, per day 0.10, expiry 24 h, recipient allowlist, output asset WQIE, slippage 0.5 percent. Sign the one `setGrant` transaction. Copy the Claude Code command (the key is shown once). The Permissions panel shows allowance 0.50 and remaining 0.10. [R3, R2, R1]
5. Claude Code: add the MCP server; ask it to pay an invoice of 0.03 QUSDC; it calls `pay_invoice`; the result returns a transaction link; the Monitor feed shows the call and 0.03 settled. Ask it to swap 0.05 QUSDC to QIE: `swap_to_qie` returns a transaction and the WQIE received. [R2, R1]
6. Over the cap: ask Claude to pay 0.20 QUSDC. The tool returns `pending_approval`; an approval card appears in Monitor with a plain summary; Approve (the wallet shows the typed data), the transaction executes and the card shows the link. Ask for another over-cap payment and Reject it. [R2, R3]
7. (P1) The daily budget: a call within the per-call cap but beyond the remaining daily budget is pending too.
8. Revoke: press Revoke on the agent (the key is revoked off-chain at once, and `revokeAll` is sent on chain). Claude's next call is refused. [R1, R2, R3]
9. x402 provider: as A publish `wallet_insight` (Trigger `address`, x402 Payment 0.01 QUSDC, QIE Wallet balances, Respond). Switch to B: in Monitor add an external agent (the address printed by `agent-cli address`) with a grant (per call 0.02, per day 0.03, recipient allowlist A) and approve QUSDC. In a terminal `agent-cli call --owner <A> --action wallet-insight --input '{"address":"0x..."}'`: HTTP 402, the CLI signs the intent, the Gate moves 0.01 QUSDC from B to A, the result prints with the explorer link. As A, Monitor shows the incoming payment. [R4, R2, R1]
10. Open the explorer: the verified `AgeiGate` source and the transaction trail. [R1]
P1 additions after G5: step 9 also resolves a `.qie` name (QIE ID node); a second action "Buy insight" with the Call paid API node pays A's endpoint from B's managed agent.

## 7. Schedule to 2026-11-30 (CET), ten days

Dates assume the user's "yes" and answers on 2026-11-20. Every day of delay eats the buffer first. Gates (G) are PM checkpoints; "user" entries are user tasks (nobody else can do them). Hours are CET.

| Day | Date | R1 Contracts and Chain | R2 Platform | R3 Frontend | R4 QA and Submission | User |
|-----|------|------------------------|-------------|-------------|----------------------|------|
| 0 | Fri 11-20 | (planning day: this document set) | | | | review, answer section 14, "yes"; check the hackathon FAQ |
| 1 | Sat 11-21 | Gate v1 and Foundry tests against the mainnet fork with the real router (spikes S-R1-1, S-R1-2) | **R2-M0 by 14:00**: `packages/shared` v1 (types, catalogue, errors, codec) and workspace packages; then DB schema, auth | rename to Agei, landing copy, five-integrations section, coming soon; swap the contracts folder to `@agei/shared` when R2-M0 lands | hackathon rules re-read, threat model v1 for the new design, CI skeleton | fund deployer and relayer (11-21 to 11-22); install nothing |
| 2 | Sun 11-22 | Gate review-ready; `@agei/chain` complete; deploy runbook; **G2 (swap decision, 18:00)** | actions API, integrations API, engine and the P0 adapters (reads) | Studio Connections panel, palette from components, new nodes and drawers, saved-actions list (mocks) | adversarial Foundry tests against the Gate as they land | read the runbook |
| 3 | Mon 11-23 | **G3: R4 GO; the user signs the mainnet deploy**; verification; deployment record | executor, agents API, approvals API, MCP tools (against the fork Gate) | Monitor Permissions panel, agent create flow, approval queue (mocks) | **GO / NO-GO report**; agent-cli skeleton against a mock built from `contracts.md` | **sign the mainnet deploy**, paste address and tx hash |
| 4 | Tue 11-24 | one real mainnet swap smoke (0.05 QUSDC), support | publish, REST twin, facilitator, x402 provider; executor live on mainnet | live wiring part 1: `createPorts()` live for auth, integrations, actions | `pnpm e2e:fork` | fund A and B with QUSDC; first Connect QUSDC approve (cents) |
| 5 | Wed 11-25 | support, answer review findings | history, analytics numbers, reconciliation | live wiring part 2: agents, approvals, publish, Monitor | agent-cli on mainnet, runbook | first real agent call; **G4** (demo steps 1-6 work) |
| 6 | Thu 11-26 | idle or P1 helpers | P1 start only after G5: QIE ID, `x402_call` | polish, a11y, narrow screens, landing final with the real address | hardening pass 1 | walk the demo path with the PM; **G5: P0 green on mainnet** |
| 7 | Fri 11-27 | fixes | P1, fixes | P1, fixes | hardening pass 2; re-verify | **feature freeze 18:00 (G6)** |
| 8 | Sat 11-28 | fixes only | fixes only | fixes only, final screenshots | README, judging map, pitch, video script | full mainnet rehearsal; record the video |
| 9 | Sun 11-29 | idle | idle | idle | checklist, transaction trail verified | create the GitHub repository, final checks (clean profile, mobile), **submit** |
| 10 | Mon 11-30 | buffer | buffer | buffer | buffer | contingency only; hard stop 18:00, deadline 23:59 |

Slip rules: if the Gate is not GO on 11-22 the deploy moves to 11-24 and the mainnet demo steps compress into 11-25 and 11-26 with R2 and R3 working on the fork meanwhile; if G5 is not reached by 11-27 18:00 every P1 is cancelled and 11-28 goes to the P0 fixes; the demo is never scheduled after 11-29. This is a tight plan: it assumes four agents working in parallel and the user available for three wallet moments (11-22 funding, 11-23 deploy, 11-25 first agent call).

## 8. Decision gates

- G1 (11-21 14:00): R2-M0 delivered; R3 swapped `src/lib/contracts` to re-exports; `pnpm typecheck` green at the root. If not, R3 keeps its local copy one more day and R2 absorbs the rename.
- G2 (11-22 18:00, swap decision): the Gate's Swap template is accepted only if its Foundry tests pass on the mainnet fork against the real router and pool and R4 has reviewed it. Otherwise the PM instructs R1 to cut the template before the deploy (the Gate deploys with Transfer only) and the swap becomes a wallet-signed proposal through the approval queue (contracts.md section 3 fallback).
- G3 (11-23): R4 GO, runbook rehearsed on the fork, funded deployer; the user broadcasts.
- G4 (11-25): demo steps 1-6 work on mainnet.
- G5 (11-26): the full P0 demo path is green on mainnet.
- G6 (11-27 18:00): feature freeze.

## 9. Risks and unverified items turned into spikes

| Item (source) | Spike | Owner | Due | If it fails |
|---|---|---|---|---|
| AI-assisted development allowed? (research 01 s7.1; the FAQ answer is still not rendered on 2026-11-20, research 06 s8) | the user asks (Telegram or info@qie.digital); S-R4-1 re-reads the page | user, R4 | 11-21 | the user decides disclosure; engineering evidence (tests, review reports, history, README) is the defence; the PM re-plans scope with the user |
| QIE Wallet renders the 12-field `Intent` typed data readably on chain 1990 (research 06 s6) | S-R3-1 spike page plus the user's 10-minute check | R3, user | 11-22 | approvals execute as wallet transactions (contracts.md section 3 fallback) |
| Router source not verified; Swap template untested against it | R1 fork tests against the real router and pool; gas and residue assertions | R1 | 11-22 | G2 cut |
| Blockscout verification via forge (research 01 s7.6) | S-R1-2 prepares the standard-json fallback; the real run is after the deploy | R1 | 11-22 prep, 11-23 run | upload through the explorer UI (the hackathon requires verified source) |
| `mcp-handler` 2.4.0 context and the dynamic tool list (research 03 s2) | S-R2-1 | R2 | 11-21 | write the JSON-RPC handler by hand on the route (about 200 lines for `initialize`, `tools/list`, `tools/call`) |
| `@x402/core` reuse (research 02 s5.2) | S-R2-2 | R2 | 11-21 | hand-write the codec |
| Vercel function duration for the user's plan | S-R2-4 | R2 | 11-21 | settlement returns `settlement_pending` plus reconciliation |
| PGlite advisory locks | S-R2-5 | R2 | 11-21 | test the lock against Docker Postgres |
| QIE MCP client negotiation (2025-06-18 server) | S-R2-6 | R2 | 11-23 | direct proxy read for QIE ID |
| Pool depth changes before the demo (research 06) | R1 fork re-check on 11-28; rehearsal | R1, user | 11-28 | cut the swap node's live claim; keep the quote |

Project risks:

| # | Risk | Mitigation | Trigger |
|---|------|------------|---------|
| K1 | 10 calendar days, two long chains, new Gate templates | P0 cut line, gates G1-G6, drop order, fork-first development | G2 slips |
| K2 | The user's availability for the funding, the deploy and the first agent call | fixed dates in section 7; runbook that needs no agent | no confirmation by 11-22 |
| K3 | An immutable Gate with a router call has a bug on mainnet | R4 adversarial tests and GO/NO-GO, fork rehearsal, caps of cents, an allowance of 0.50, no custody; redeploy path in the runbook | review finding |
| K4 | Managed delegate key leaks or Agei is compromised | key is funds-free and bounded by the grant; owner revokes on chain; documented honestly in the README and threat model | - |
| K5 | "Simple clone" and "AI-generated, minimal effort" disqualifiers | new brand and art, Gate design, threat model, Foundry and Vitest suites, review reports, README showing the engineering, the user committing in milestones, the FAQ check | FAQ answer |
| K6 | Relayer nonce collisions on serverless | Postgres advisory lock, `settlement_pending` plus reconciliation by `resourceId` | e2e flake |
| K7 | RPC flakiness (5 public endpoints, 3.6 s blocks) | failover transport, timeouts, rehearsal 11-28 | RPC errors |
| K8 | Thin pool (about $9k; 17 trades per day) | cents-size swaps, `minOut` from the Gate, typed `no_liquidity` and `swap_failed`, rehearsal | pool drained |
| K9 | Wallet popups cannot be driven by agents | manual checks in each R3 report; the user performs them | - |
| K10 | Parallel agents on 14 GB RAM | one anvil fork and one `next dev` at a time; builds throttled by the shims; the user's dev server on 3100 stays untouched by agents unless the user releases it | OOM |
| K11 | An agent spamming approval requests | at most 5 open per agent (`approval_queue_full`), 24 h expiry | - |
| K12 | No git history | question (e); R4 hygiene doc | - |

## 10. Dispatch plan (after the user's "yes"; nothing before)

Agent types allowed: `general-purpose` and `me:frontend` only. Each dispatch is a bounded milestone; the PM reviews and then dispatches the next milestone of the same handoff. Independent roles run concurrently in one message (at most four).

Every dispatch prompt contains: the handoff path and the milestone id; the research files named in the handoff's "Context - read first" and `contracts.md`; the repository path `/home/cn/Projects/Competition/Web3/Qie`; "invoke the skills listed in your Tools section before the work they cover"; "write only inside your Owned paths"; "finish every P0 before any P1 and start no P1 until the PM says the demo path is green"; "never read, write or echo `.env*` or secrets; never run git commands"; "report requested `contracts.md` changes instead of diverging"; "report what failed, not only what passed"; the standing rules (section 15); for `me:frontend`, "you cannot ask the user questions; everything is in the handoff"; and the machine limits ("one anvil fork and one `next dev` at a time; do not stop or start the user's dev server on port 3100 unless the PM says so").

| Wave | When | Agents | Milestone | Review before the next dispatch |
|------|------|--------|-----------|---------------------------------|
| W0 | on "yes", optional, non-blocking | tooling agent (`general-purpose`, one-off) | find, vet and install at project scope a Foundry/Solidity skill and the Trail of Bits `building-secure-contracts` skill if reputable; write `docs/research/07-tooling.md`; no secrets; MCP servers load only in a new session after the user approves them | PM reads the file and the diff under `.claude/skills/` and `.mcp.json`; anything outside is removed |
| W1 | 11-21, one message | R1 (Gate), R2 (M0 then M1 start), R3 (M0), R4 (M0) | as in section 7 day 1 | PM runs `pnpm typecheck`, `pnpm lint`, `pnpm test`, `forge test`; G1 |
| W2 | 11-22 to 11-23 | R1, R2, R3, R4 | day 2-3 rows | R4's GO/NO-GO; PM re-reads `contracts/` against the ABI in `contracts.md`; G2, G3 |
| W3 | 11-24 to 11-25 | R2, R3, R4, R1 (support) | day 4-5 rows | PM walks demo steps 1-6 with the user; G4 |
| W4 | 11-26 | R3, R4, R2 | polish, hardening 1 | PM walks the full demo path; declares G5 |
| W5 | 11-26 to 11-27, only after G5 | R2, R3 | P1 in drop-order reverse | freeze 11-27 18:00 |
| W6 | 11-27 to 11-29 | R4, owners of findings | fixes, README, submission pack | PM verifies the checklist; the user submits |

PM review per returned milestone, always by reading files and running commands, never from the agent's summary: the role's acceptance criteria one by one; `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test`; for UI the screenshots and the manual checks; for chain work the transaction on the explorer. A failed criterion means re-dispatch with the specific failure. When an engineer reports that a research finding was wrong, the PM corrects the research file and `contracts.md` before re-dispatching. Results, failures included, go to `STATUS.md`.

Role to skills (exist today): R1 `mattpocock-skills:tdd`, `work:typescript-types`, `work:reuse-first`, `code-review`, `review-edge-case-hunter`, `security-review`; R2 `mattpocock-skills:tdd`, `work:typescript-types`, `work:reuse-first`, `work:nextjs-app-router`, `vercel:nextjs`, `vercel:vercel-functions`, `vercel:env-vars`, `vercel:vercel-storage`, `supabase:supabase-postgres-best-practices`, `security-review`, `code-review`, `review-edge-case-hunter`; R3 `work:reuse-first`, `work:nextjs-app-router`, `work:react-components`, `work:typescript-types`, `frontend-design:frontend-design`, `work:motion-react`, `work:animation-qa`, `design-review:design-review`, `vercel:react-best-practices`, `vercel:deploy`; R4 `code-review`, `security-review`, `review-edge-case-hunter`, `design-review:design-review`, `work:animation-qa`, `vercel:verification`, `mattpocock-skills:tdd`. Never load any Stellar or Solana skill (`dapp`, `soroban`, `agentic-payments`, `standards`, `zk-proofs`, `assets`, `solana-dev`), Privy, Reown, ERC-4337, Permit2, Hardhat.

## 11. Technology decisions with their sources

| Decision | Reasoning in one line | Source | Rejected |
|---|---|---|---|
| Backend = Next.js 16 route handlers in one deployable, Postgres with Drizzle, in-process executor and facilitator | one deployable, stateless MCP, fastest for ten days | research 04 s1, s2; 03 s1 | separate service, Redis, queue, microservices |
| MCP = `mcp-handler` 2.4.0 + `@modelcontextprotocol/server` 2.4.0, agent bearer keys, tools generated per request from saved actions | no sessions, no OAuth server; Claude Code bearer path verified | research 03 s1, s2, s4 | `@x402/mcp` (pins SDK v1), OAuth authorization server |
| Custody = Option A: capped allowance to one Gate; templates only; managed funds-free delegate keys for MCP agents; owner-signed one-offs for approvals | bounded loss, on-chain enforcement, revocable without Agei | PRD s8; research 02 s3; contracts.md s3 and s4 | custodial keys, generic call execution, an upgradeable or admin-keyed Gate, owner-level router allowlist |
| Gate = Foundry, solc 0.8.24, `evm_version shanghai`, OZ 5.1.0, pinned QIEDEX router, anvil fork `--hardfork shanghai` | the chain is Shanghai; the router is documented and callable | research 01 s2; 06 s1, s4 | Hardhat 3, Cancun features, transient guards |
| Swap = `swapExactTokensForTokens` on the pinned router, direct pair QUSDC to WQIE, `minOut` from the Gate's own `getAmountsOut` check | only pool with depth; fee 0.3 percent verified | research 06 s2, s3, s4 | multi-hop paths, caller-supplied router, native QIE output (P2) |
| QIE ID = QIE MCP `qie_resolve_name`, fallback direct proxy read | both verified live | research 06 s7 | Trust Score (does not exist) |
| Payments = custom `exact` scheme `qie-gate` on `eip155:1990`, genuine x402 v2 envelope | QUSDC has no EIP-3009 or permit; Permit2 and 4337 absent | research 02 s2, s3 | stock `@x402/evm`, Permit2, native QIE payments |
| Wallet = QIE Wallet through EIP-6963 plus viem (as built; no wagmi); sign-in by nonce and `personal_sign`, `jose` cookie | documented EIP-1193 | research 01 s4, 06 s6 | Privy, Reown, wagmi, SIWE dependency |
| Canvas = `@xyflow/react` 13 with Zustand; palette from the connected integrations | already built | research 04 s1, s4 | custom canvas |
| Style = tokens from `index.html` as built (warm gray, Newsreader, Manrope, Geist Mono, pills, hairlines, paper cards), new brand | the user's reference; clones are a disqualifier | research 05; `03-frontend.md` inventory | shipping the reference brand or PNGs |
| Hosting = Vercel; Postgres on Supabase or another pooled provider | Vercel MCP connected | research 04 s1, s7 | Railway (fallback only) |
| TypeScript 5.9.3 (as installed) | no reason to take the TS 7 risk | contradiction C13 of the 11-19 plan | TS 7 |

## 12. Research index (who reads what)

| File | R1 | R2 | R3 | R4 |
|---|---|---|---|---|
| `01-qie-chain-and-ecosystem.md` | s2, s3, s7 | s2, s3, s5 | s2, s4 | s1, s7 |
| `02-x402-and-spend-permissions-on-qie.md` | s2-s5 | s1-s4 | s3.4 | s4 |
| `03-mcp-hosting-and-agent-connection.md` | - | all | s4 | s4, s5, s7 |
| `04-builder-architecture-and-stack.md` | s7 | s3, s4, s6, s7 | s1, s5, s6 | s7, s8 |
| `05-design-language-from-index-html.md` | - | - | all (embedded in 03-frontend.md) | verification of the hard rule |
| `06-qiedex-and-integrations.md` | all | s1, s5, s7, s9 | s4, s6, s7 | s8, implications |
| `contracts.md` | all | all | s2, s6-s9, s13 | s3-s9, s13-s15 |
| `docs/PRD.md` | s6.4, s6.5, s8 | s6, s7, s8 | all | all |
Research 01-05 were written for the earlier design; where they disagree with `contracts.md` v1 or research 06, those two win (the PM has listed the conflicts in section 4).

## 13. What the user must provide (real money and real keys; no agent ever sees a key)

1. Approval ("yes") and the answers in section 14.
2. Wallets: a deployer wallet (about 1 QIE for gas; deployment costs far less, but keep a margin), a relayer key (2 QIE; it goes into Vercel env as `RELAYER_PRIVATE_KEY`, never into a file an agent reads), owner A with about $3 of QUSDC and 1 QIE, payer B with about $1 of QUSDC and 0.5 QIE. QUSDC is obtained by swapping QIE on QIEDEX (`dex.qie.digital`; the pool holds 4,570 QUSDC, so a few dollars moves the price by about 0.1 percent) or by bridging USDC (research 01 s3). Start on 2026-11-21.
3. Accounts: `vercel login` and `vercel link` once, or approval of the Vercel MCP actions; a pooled Postgres with `DATABASE_URL` in Vercel; `SESSION_SECRET` and `MASTER_KEY` generated and set in Vercel by the user.
4. Signing: the mainnet deploy broadcast on 2026-11-23 following `contracts/RUNBOOK.md` (a Foundry keystore, never a key in a shell history), every wallet popup, the demo run, the video, the GitHub repository, the submission form.
5. Checks only the user can do: the hackathon FAQ on AI-assisted development, the 10-minute QIE Wallet typed-data check on 2026-11-22, and a QIE Wallet in the browser profile used for the demo.

## 14. Questions the user must answer (with the "yes")

ANSWERED on 2026-11-20 (see section 0a): (a) tests later; (b) AI + Autonomous Agents; (c) later; (d) skipped; (e) git init yes, no commit, no deletion, `_archive/`; (f) still open; (g) yes; (h) yes; (i) yes; (j) yes; (k) yes; (l) yes; (m) yes. Still open: (f) Vercel plan tier and Postgres provider, and the (c) funding and deploy dates. The original questions follow for the record.

Required, because they change the plan:
(a) Test seams: engine `execute()` (table-driven Vitest with fake ports), the Gate under Foundry on the mainnet fork (real QUSDC, real router), one end-to-end script. You said "no need test" for the UI phase; confirm that these three seams stay, and that UI work has no tests.
(b) Track: AI + Autonomous Agents (fallback: Developer Infrastructure and Tooling).
(c) Funding and mainnet signing: you fund the deployer and relayer on 11-21 or 11-22, and you sign the mainnet deploy on 2026-11-23 following the runbook. Tell us if 11-23 does not work.
(d) The hackathon FAQ on AI-assisted development (the answer is not rendered on the page on 2026-11-20): ask in Telegram or at info@qie.digital and tell us by 11-21.
(e) Repository: this folder is not a git repo and contains `index.html`, `assets/` (reference hands, coins, logos from the page this style comes from) and a duplicate PRD `QIE_Agent_Studio_PRD (1).md`. Do you want to move those out, `git init` and commit per milestone yourself, and create the public repo before 11-29? Agents will not run git.
(f) Hosting: your Vercel plan tier (function duration matters for settlement) and which Postgres (Supabase or another pooled provider).
(g) Spelling and name: "Agei" as written; the contract is renamed `AgeiGate` (was `QieAgentGate`); packages are `@agei/*`; the wordmark reads `agei` with the `on QIE` suffix. Confirm.
(h) The five integrations as read in `PRD.md` section 13: QIE Wallet, QUSDC, QIEDEX, QIE ID, HTTP and x402; "QIE Wallet / QUSDC transfer" is one real capability; native QIE transfer is not in v1. Confirm or correct.
(i) Managed delegate keys: MCP agents sign through a funds-free key that Agei derives and holds, bounded by the on-chain grant. Acceptable as Option A?
(j) Approval trigger: only above a cap; recipient or asset violations are rejected, not queued.
(k) Swap output is WQIE, not native QIE.
(l) Demo shape: the finance part with Claude Code and a managed key; the x402 part with a second wallet and `agent-cli`; the demo adjustments of the old plan (two wallets, small daily cap). Accept?
(m) Real-money limits: allowance cap 0.50 QUSDC, per-call caps of cents, a thin pool. Accept?

## 15. Standing rules (apply to every role)

- English everywhere: identifiers, strings, documentation, commit messages, replies.
- No comments in code, not block, not single-line, not JSDoc. The one exception is scaffolding the user has framed as temporary, which gets exactly one line: `// TEMPORARY — <what it is>; delete with <what to remove>`.
- TypeScript strict: no `any`, no `@ts-ignore`, no non-null assertion used to silence a real nullable.
- No new dependency without asking: check what the repository already has first; the approved list is `contracts.md` section 12.
- Use the installed skills: when a task matches a skill named in your handoff, invoke it before writing the code it covers.
- Server Components are the default; `use client` goes on the leaves that need interactivity, never on a layout or page to make one button work.
- Every animation respects `prefers-reduced-motion`.
- Never read, write or echo `.env*` files or secrets. Local development uses the public anvil test keys only.
- Never run `git commit`, `git push` or any destructive git command; never `git add -A` or `git add .`; never `git init` again. The repository was initialised on 2026-11-20 (branch `main`, no commit) and the user commits.
- Mainnet is the user's: agents rehearse on the fork and never broadcast a transaction to mainnet or hold or request a private key.
- Never use the Monkies MCP and never create a task there.
- Machine limit: 14 GB RAM; one anvil fork and one `next dev` at a time across all roles; no concurrent `pnpm install`; the user's dev server on port 3100 is not touched without the user's release.
- Ownership: write only inside your Owned paths; report cross-role changes and `contracts.md` changes instead of diverging.
- The reference page's brand name, copy, logos and imagery never ship (the "hard rule" in `03-frontend.md`).
