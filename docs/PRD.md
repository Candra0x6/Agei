# Product Requirements Document (PRD)

## Agei

**Version:** 2.0 (2026-11-20)
**Status:** draft for the user's approval; nothing is dispatched until the user says "yes"
**Tagline:** Connect your finance. Empower your AI.
**Philosophy:** Build once, connect everywhere, and let AI act within your rules.
**Supersedes:** version 1.0 "QIE Agent Studio" (the client's original PRD, kept at `/home/cn/Downloads/QIE_Agent_Studio_PRD.md`, same text as the former `docs/PRD.md`).
**Naming note:** the user wrote "Agei". It is used everywhere in these documents. The spelling must be confirmed before any domain, wordmark or submission text is final (open question 1).

## 0. Changelog against version 1.0

| Area | 1.0 (QIE Agent Studio) | 2.0 (Agei) |
|---|---|---|
| Name and positioning | A visual studio for building agent actions on QIE | A finance workspace: connect financial platforms, wallets, DeFi protocols, payment services and APIs once; compose them into reusable actions; let an AI agent act on them through MCP, inside permissions the owner sets and can revoke |
| Shape of the product | 10 pages (dashboard, builder, library, history, analytics, settings, permissions, connect, ...) | Three screens: `/` landing, `/studio` (build, connect, publish), `/monitor` (agents, permissions, approvals, calls). This matches the UI that exists in `apps/web` |
| Components | A fixed set of eight (QIE Wallet, QIE ID, x402 Payment, API Request, DEX Swap, Token Transfer, Condition, MCP Connector) | Five integrations native to QIE (QIE Wallet, QUSDC, QIEDEX, QIE ID, HTTP and x402). Studio nodes come from the integrations the user has connected. Other platforms appear only as a "coming soon" catalogue. MCP Connector is dropped from v1 |
| Custody | Open ("which wallet authorization method?") | Decided: the owner approves a capped QUSDC allowance to one policy-gate contract, `AgeiGate`. The agent never holds the owner's key. The gate executes only allowlisted action templates (QUSDC transfer to an allowlisted recipient, swap through the QIEDEX router) with a per-call cap, a daily cap, an expiry and revocation. No arbitrary contract calls |
| Authorisation | "Approval for some activities", not designed | An approval queue: an agent action above a cap becomes pending; the owner approves (signs) or rejects it in Monitor |
| x402 | One direction: the user monetises an action | Provider side stays the main demo. A small consumer node, "Call paid API", lets an agent pay an x402 API |
| Agents | Implicit | An Agent is a first-class object: label, MCP key, on-chain grant, the actions it may call |
| Language | Indonesian | English (the repository rule) |
| Dropped from v1 | marketplace, sharing, templates, multi-wallet, analytics reports, a library page, an account-settings page | same, plus MCP Connector node |

## 1. Product summary

Agei lets developers and wallet owners connect the financial things they use (wallets, DeFi protocols, payment services, external APIs) into one workspace, combine those integrations visually into reusable actions and workflows, connect the actions to AI agents through MCP, and control exactly how an agent may touch money: what it may do, how much per call and per day, to whom, until when, and whether a human must approve.

The differentiator is native QIE integration: QIE Wallet as the owner's identity and signer, QUSDC as the money, QIEDEX for swaps, QIE ID for names, and x402 payment-per-request so a monetised API or action can be paid for by an agent in QUSDC. The control layer is a small non-upgradeable contract on QIE mainnet that enforces the owner's rules on chain, so the rules hold even if Agei's servers misbehave.

The product has four steps, and the landing page, the Studio and the Monitor follow them:
1. **Connect your platforms.** Bring wallets, DeFi protocols and financial APIs into one workspace.
2. **Build your actions.** Combine swaps, transfers, payments and financial services into custom workflows.
3. **Set your permissions.** Define spending limits, transaction caps and access rules.
4. **Let your agent execute.** Connect through MCP and let your agent perform approved actions, powered by QIE and x402.

## 2. The problem

Giving an AI agent access to money today means one of two bad options: hand it a key or an unbounded API credential and hope, or keep a human in every step and lose the point of an agent. Building the middle ground needs several separate pieces: integrations to wallets and protocols, a way to turn them into capabilities an agent can discover, a permission system the agent cannot talk its way around, and a payment rail for paid services. Developers rebuild these each time.

## 3. Goals and non-goals

Goals:
- Connect five QIE-native integrations in one workspace.
- Build actions visually from the connected integrations, save them, reuse them.
- Expose saved actions to an agent as MCP tools generated automatically, with the agent's permissions written into each tool's description.
- Enforce permissions on chain (per-call cap, daily cap, expiry, revoke, allowlists) with an approval queue for anything above a cap.
- Let a developer monetise an action with x402 and let an agent pay an x402 API.
- Make every call, payment, approval and transaction visible in one place.

Non-goals for this release:
- Custody of owner funds or owner keys.
- Arbitrary contract calls, arbitrary tokens, arbitrary routers, generic "call any contract" nodes.
- Supporting platforms that are not on QIE. Third-party platforms appear only as a "coming soon" list and are never claimed as integrations.
- A marketplace, sharing of actions between users, revenue splits, multi-wallet workspaces, mobile editing, an OAuth connector for chat clients.
- Training or hosting models.

## 4. Users

- **Developer / agent builder:** composes actions from integrations, publishes them as MCP tools or paid endpoints. Needs speed and clear permission semantics.
- **Wallet owner:** funds an agent and wants hard limits, visibility and a kill switch. Needs transparency, caps, approval for exceptions, revoke.
- **Service provider:** exposes a paid API or action and gets paid per call in QUSDC through x402.
- **AI agent (MCP client):** discovers tools, calls them with a bearer key, pays x402 APIs when it has a grant.

The same person is usually builder and owner. The x402 demo uses a second wallet so that money visibly moves between two parties.

## 5. Screens (three)

| Route | Purpose | What is on it |
|---|---|---|
| `/` | Landing | Tagline, the four steps, the five integrations (shown as the nodes are shown today) with a clearly marked "coming soon" row, guardrails, live feed, built-on-QIE, call to action |
| `/studio` | Build, connect, publish | Canvas; Connections panel (the five integrations and their status); node palette generated from the connected integrations; saved actions list; Run (test); Publish |
| `/monitor` | Control and observe | MCP status; agents (each with a Permissions panel: actions, caps, recipients, expiry, allowance, revoke); the approval queue; the call feed and totals |

Wallet connection is a dialog opened from either app screen, not a route.

## 6. Features

### 6.1 Integrations and Connections (Studio)
- The Connections panel lists the five integrations with a status: `connected`, `needs action` (for example QUSDC with no allowance) or `not connected`, and a Connect or Disconnect button.
- Connecting QIE Wallet is the wallet dialog. Connecting QUSDC is the owner's `approve` of a capped QUSDC allowance to `AgeiGate` (the cap is recommended, never unlimited by default). QIEDEX, QIE ID and HTTP and x402 are enabled with one click, no chain step; QIEDEX requires QUSDC to be connected.
- A "coming soon" catalogue (QIELend, QIE Oracle, bridges, staking, payment and banking APIs) is shown below the five, visibly disabled, with no Connect action.

### 6.2 Studio: build actions
- Nodes come from connected integrations plus four core nodes that are always present (Trigger, Condition, Respond, and x402 Payment for monetisation). An integration that is not connected contributes no nodes.
- Node set (details in `docs/handoffs/contracts.md` section 6): Trigger, Respond, Condition; QIE Wallet balances; QUSDC transfer; QIEDEX quote and QIEDEX swap; QIE ID resolve; HTTP request, x402 Payment (charge the caller) and Call paid API (pay an x402 API).
- Rules: one Trigger, at least one Respond, no cycles, at most one fund-moving node per action (QUSDC transfer, QIEDEX swap, Call paid API), no other work node after it, and an x402 Payment node cannot be combined with a fund-moving node.
- Actions are saved (autosave), listed, renamed, duplicated, reusable. Run executes a dry run (reads are real, fund-moving nodes are simulated and say what they would do).

### 6.3 Publish and MCP
- Publishing creates an immutable version, signed by the owner's wallet. A published, un-paused action becomes an MCP tool for every agent that is allowed to call it.
- Tools are generated from saved actions: name from the slug, input schema from the Trigger, and a description that states what the action can do with money, the price if any, and the approval behaviour. Two built-in tools are always present: `agei_get_permissions` and `agei_check_approval`.
- Connection is by bearer key per agent (shown once, revocable). The Connect instructions emit the exact Claude Code command and `.mcp.json` block. Claude Code is the first supported client.

### 6.4 Permissions (Monitor, per agent)
- An Agent has a label, a key, a delegate address (the identity the gate recognises), and a Grant: which actions it may call, which templates (transfer, swap), per-call cap, daily cap, expiry, recipient allowlist, allowed output assets for swaps, maximum slippage.
- Enforced on chain by `AgeiGate`. The owner changes or revokes a grant with one wallet transaction and never needs Agei's cooperation. Agei mirrors the grant for display; the chain is the source of truth.
- The Permissions panel shows the live allowance, balance, spent in the window, remaining budget, time left, and the recipient and asset allowlists, and offers Edit and Revoke.

### 6.5 Approval queue (Monitor)
- When an agent's action would exceed the per-call cap or the remaining daily budget, Agei does not fail it. The call returns `pending_approval` and a card appears in Monitor.
- The owner reads a plain-language summary, then Approves (signs a one-off authorisation in the wallet; Agei submits it; the result is recorded) or Rejects. Cards expire after 24 hours. At most five cards per agent are open at once.
- Rejections for revoked or expired grants, templates the grant does not include, assets not allowed, and recipients not allowlisted are final errors, not approvals.

### 6.6 x402
- **Provider (the main demo):** an action with an x402 Payment node is published with a price in QUSDC. A caller without payment gets HTTP 402 with the requirements; the caller signs an intent against its own grant; the gate settles QUSDC from the caller's owner to the publisher; the action runs only after settlement; the result and payment appear in the publisher's Monitor.
- **Consumer (small):** the Call paid API node lets an agent pay an x402 API from the owner's grant (recipient allowlist, caps and approval queue apply). It works with APIs that speak Agei's `qie-gate` payment scheme, for example another Agei action; stock x402 services cannot accept QUSDC on QIE (QUSDC has no EIP-3009 and no permit, and Permit2 is not deployed), which is stated in the UI and the README.

### 6.7 Monitor: calls and history
- A feed of calls with agent, tool, amount, state, error code in plain words and an explorer link for every transaction; totals for calls, success rate and QUSDC settled; MCP endpoint status with a Test Connection button.
- Sensitive values (keys, secrets) never appear.

## 7. The five integrations

| Integration | What it gives an action | Status in v1 |
|---|---|---|
| QIE Wallet | The owner's identity and signer; balances of QIE, QUSDC and WQIE for any address | Thin: reads and signing. Real on mainnet |
| QUSDC | Transfer QUSDC to an allowlisted recipient through the gate | Real on mainnet. Native QIE transfers are not possible through an allowance and are out of scope |
| QIEDEX | Quote and swap QUSDC to WQIE through the documented QIEDEX router | Real on mainnet (research 06). The output asset is WQIE |
| QIE ID | Resolve a `name.qie` to an address | Thin: one read. Trust Score is not available on QIE and is shown as disabled, never as a number |
| HTTP and x402 | Call an HTTPS API; charge callers per request; pay an x402 API | Real on mainnet: provider side is the main demo; consumer side is small |

Three are real end to end (QUSDC transfer, QIEDEX swap, HTTP and x402); QIE Wallet and QIE ID are thinner but also run against mainnet.

## 8. Custody and security principles

1. The owner's funds stay in the owner's wallet. The owner's only on-chain exposure is the QUSDC allowance they approve to `AgeiGate`; the allowance is the hard ceiling.
2. The agent never holds the owner's key. The gate recognises an agent by a delegate address. For agents that use MCP (they cannot sign), Agei derives and holds that delegate key server-side; it holds no funds and can act only inside the on-chain grant. If it leaked, the loss is bounded by the grant (per-call cap, daily cap, expiry, allowlists) and the owner can revoke on chain. Agents that can sign (the reference CLI) may hold their own delegate key.
3. The gate executes templates, not calls: a QUSDC transfer to an allowlisted recipient, a swap through one pinned router to an allowed asset with the proceeds going to the owner. There is no generic call.
4. A relayer key pays gas only. It cannot spend funds; it only submits signed authorisations.
5. Secrets and keys are never shown after creation and never logged; typed errors are written for humans.
6. Real money: mainnet demo amounts are cents; allowance cap in the demo is 0.50 QUSDC.

## 9. Main flows

- **A. Connect.** Open Studio, connect the wallet, connect QUSDC (approve a capped allowance), enable QIEDEX, QIE ID and HTTP and x402.
- **B. Build and publish.** Create an action from the palette (for example Pay invoice: Trigger, QUSDC Transfer, Respond), run a dry run, publish with a wallet signature.
- **C. Give an agent permissions.** In Monitor create an agent: choose the actions it may call, caps, recipients, expiry; sign one transaction; copy the MCP command (key shown once).
- **D. The agent acts.** The agent lists tools and calls one. Inside the grant, the transaction executes and the result returns with a transaction link. Above a cap, the call returns `pending_approval`; the owner approves in Monitor; the transaction executes. A revoked agent is refused.
- **E. Monetise and pay.** A provider publishes a paid action; a second wallet's agent calls it, receives 402, pays through its own grant, and gets the result; both sides see the payment.

## 10. Priorities

- **P0** (the demo path must work end to end on mainnet): five integrations connectable; Studio build with core nodes plus QIE Wallet, QUSDC transfer, QIEDEX swap, x402 Payment; publish; agents with on-chain grants; MCP tools generated from saved actions; execution through the gate (transfer and swap); approval queue; revoke; x402 provider flow with the reference CLI; Monitor feed; landing with the five integrations and the "coming soon" row.
- **P1** (credibility): HTTP request node with its SSRF guard and Secrets; QIE ID node; Call paid API node; QIEDEX quote with price impact and liquidity enrichment; saved-actions list with duplicate and rename; history filters; MCP Test Connection; totals charts.
- **P2** (only if time remains): native QIE transfer as a wallet-signed pending action; allowlist violations as approvals; swap output as native QIE; per-agent analytics; public access keys for paid actions on MCP.

## 11. Success criteria (what the demo must show)

- The five integrations appear on the landing page and in the Connections panel; the other platforms appear only as "coming soon".
- An action is built from connected integrations, saved, and published as an MCP tool.
- An agent with a grant executes a real QUSDC transfer and a real QIEDEX swap on mainnet within its caps.
- An action above a cap becomes a pending approval; approving it executes it; rejecting it does not.
- Revoking the agent stops it on the next call, without Agei's servers being involved in the enforcement.
- A paid action is called by another wallet's agent through x402 and pays the publisher on chain.
- Every transaction is verifiable on the explorer, and the Gate's source is verified there.

## 12. Hackathon fit

QIE Hackathon 3.0, mainnet only, deadline 23:59 CET 2026-11-30. Deliverables: GitHub repository, live demo URL, deployed mainnet contract address with verified source, track. Recommended track: AI and Autonomous Agents (fallback: Developer Infrastructure and Tooling); the user decides. Judging: originality (an on-chain permission gate with x402 for QUSDC, which has no EIP-3009 or permit), real-world usefulness (bounded agent spending), product quality, QIE ecosystem integration (QIE Wallet, QUSDC, QIEDEX, QIE ID, plus x402), adoption potential. Oracles are not integrated and are not claimed.

## 13. Readings of the brief and open questions for the user

1. **Spelling:** "Agei" as written. Confirm.
2. **Five integrations:** the user's wording ("buat 5 ... landing gitu gitu juga") was terse. Reading: exactly five integrations, listed in section 7, shown on the landing page the way the five nodes are shown today; other platforms only as "coming soon". "QIE Wallet / QUSDC transfer" is read as one real capability (a QUSDC transfer from the owner's QIE Wallet through the gate); QUSDC balance reading sits in the QIE Wallet node. Confirm or correct.
3. **Approval trigger:** approval only for amounts above a cap (per call or remaining daily budget). Recipient or asset violations are rejected, not queued. Confirm.
4. **Agent key custody:** MCP agents use a delegate key derived and held by Agei (funds-free, bounded by the on-chain grant). This goes one step beyond "the agent never holds the user's key". Confirm it is acceptable.
5. **Swap output** is WQIE (wrapped QIE), not native QIE. Confirm.
6. **Name of the contract:** `AgeiGate` (renamed from `QieAgentGate`). Confirm.
7. Operational items that block delivery (funding, mainnet signing, FAQ on AI-assisted development, track, Vercel and Postgres, git cleanup) are listed in `docs/handoffs/00-plan.md` section 14.

## 14. Glossary

- **Integration:** a connectable platform (five in v1).
- **Action:** a saved workflow graph; published actions become MCP tools.
- **Agent:** an MCP client the owner has given a key and a grant.
- **Grant:** the owner's on-chain permission for one agent and one token: templates, caps, expiry, allowlists.
- **Approval:** a pending request created when an agent's action exceeds a cap; resolved by the owner.
- **Gate (`AgeiGate`):** the contract that holds the grants and executes allowlisted templates.
- **Delegate:** the address the gate recognises as the agent's signer.
- **Relayer:** Agei's gas-paying key.
- **x402:** HTTP 402 payment protocol; Agei uses a custom `exact` method named `qie-gate` on `eip155:1990`.
