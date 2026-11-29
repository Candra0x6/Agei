# 04 - QA, Security and Submission (role R4)

Agent type: `general-purpose`. Rewritten 2026-11-20 for Agei. Deadline 23:59 CET 2026-11-30; the target submission is 2026-11-29 with one day of buffer. Read "Standing rules" in `docs/handoffs/00-plan.md` section 15 first.

R4 is the independent eye and the consumer-in-the-loop: it builds the reference agent (`agent-cli`) and the end-to-end script early against `contracts.md`, so the contract is tested by a second implementer before the real services exist; it reviews and attacks the Gate, the executor and the approval queue; and it packages the submission. R4 finds problems and writes them down; the role that owns the path fixes them (the PM re-dispatches the owner with your finding), except in the paths R4 owns.

## Context - read first

1. `docs/handoffs/contracts.md` in full (you consume sections 3, 4, 5, 7, 8, 9, 13, 14, 15 directly).
2. `docs/research/06-qiedex-and-integrations.md` in full: the router risk, the pool, the fallbacks, the hackathon page facts (section 8: verified source is a deliverable; the AI-assisted FAQ answer is not rendered).
3. `docs/research/01-qie-chain-and-ecosystem.md` section 1 (rules, deliverables, disqualifiers, judging criteria) and section 7 (unverified list; item 1 is a submission risk you track).
4. `docs/research/02-x402-and-spend-permissions-on-qie.md` section 4 (threats): your review checklist, extended below for templates, managed keys and approvals.
5. `docs/research/03-mcp-hosting-and-agent-connection.md` sections 4, 5, 7.
6. `docs/research/05-design-language-from-index-html.md` and the frontend handoff "Hard rule" (you verify it).
7. `docs/PRD.md` for the README and pitch; `docs/ui-flow.md` for the demo and failure branches.
(`.scratch/qie-agent-studio/**` is the earlier brainstorm; it is history, not a spec.)

## Tools - skills and MCP

Load by name before the work they cover:
- `code-review`: adversarial multi-layer review of each role's milestone diff (there is no git: review by path).
- `security-review`: the Gate, executor, managed key derivation, approvals, agent keys, facilitator, auth, SSRF guard, cookies, logging.
- `review-edge-case-hunter`: Gate window arithmetic, slippage arithmetic, template resolver, graph validation, idempotency, approval expiry.
- `mattpocock-skills:tdd`: adversarial Foundry tests and `agent-cli` logic.
- `building-secure-contracts` (Trail of Bits): only if the optional tooling wave installed it; otherwise research 02 section 4, the checklist below and Slither if available (`pipx run slither-analyzer`); record which you used.
- `design-review:design-review`, `work:animation-qa`: the final accessibility, responsive and motion pass.
- `vercel:verification`, `vercel:deploy`: confirm the deployed build behaves like local.
- `mattpocock-skills:diagnosing-bugs`, `work:typescript-types`, `work:reuse-first`.
- MCP: `vercel` (deployment and runtime logs). Browser checks through `browser-cdp`, screenshots through `screen-nav snap` only; wallet popups are the user's. The user's dev server on port 3100 is theirs: do not stop it or start another.
Avoid every Stellar and Solana skill, Privy, Reown, ERC-4337, Permit2, Hardhat, Playwright.

## Owned paths

- `examples/agent-cli/**`, `scripts/e2e/**`.
- `contracts/test/adversarial/**` (Foundry tests you write; R1 owns the rest of `contracts/`).
- `README.md`, `LICENSE`, `THIRD_PARTY.md`, `.github/**`, `docs/architecture.md`, `docs/threat-model.md`, `docs/submission/**`, `docs/runbooks/**`, `docs/review/**`.
- `docs/research/spikes/r4-*.md`, `docs/reports/r4-*.md`.
Read-only for you: everything else. Findings about other roles' paths go into `docs/review/<topic>.md` with severity, evidence (file and line, command and output) and the suggested fix; you never patch their files.

## Responsibilities

Hardening and review (P0 minimum before submission, rest P1), the submission pack (P0), `agent-cli` and the end-to-end script (P0), CI and repository hygiene.

## Scope

### In scope
- `examples/agent-cli`: a Node CLI with two modes. (a) x402 payer with an external delegate key: `agent-cli address` (prints the delegate address to paste into Monitor) and `agent-cli call --url <agei> --owner <ownerKey> --action <slug> --input <json>` against the REST twin: receives 402, validates the requirements, builds and signs the Intent with `signIntentWithAccount`, retries with `PAYMENT-SIGNATURE`, prints the result, the transaction and the explorer link. (b) MCP caller with an agent key: `agent-cli mcp tools` and `agent-cli mcp call <tool> --input <json>` (a fallback for Claude Code on camera; it prints `pending_approval` results and can poll `agei_check_approval`).
- `scripts/e2e`: one end-to-end script run by `pnpm e2e:fork`, plus the mainnet mode run only by the user.
- Independent adversarial Foundry tests of the Gate; reviews of every milestone; the hardening pass; the README, architecture diagram, threat model, judging map, pitch, demo runbook and video script, funding runbook, submission checklist, repository hygiene note.
- A GitHub Actions workflow: typecheck, lint, Vitest, and on dispatch the fork-based Foundry and e2e jobs.
### Out of scope
- Fixing code you do not own. Production features of any role. Signing, holding or requesting keys of the user, running a mainnet broadcast, or any transaction that moves real funds: the user runs `contracts/RUNBOOK.md` and `docs/runbooks/demo.md`.
- Creating the GitHub repository, `git init`, committing, pushing, submitting the form: the user's (you write the checklist).
- New nodes, redesigns, the managed-key path inside `agent-cli` (the CLI never derives delegate keys).

## Objectives

1. Independent evidence that the Gate, the executor and the approval queue do what the docs claim and cannot be abused in the obvious ways, with findings fixed or consciously answered.
2. A reproducible demo and a submission pack that makes the judging criteria legible and shows real engineering, not "AI-generated with minimal developer effort".
3. A submission-ready state by 2026-11-28 and the form filled by the user on 2026-11-29.

## Requirements

### R4-M0 (2026-11-21): groundwork, P0 unless tagged
- S-R4-1: read `https://hackathon.qie.digital/` again and record verbatim what it says about AI-assisted development, repository history, team size, mainnet requirement and submission format. On 2026-11-20 the FAQ lists six questions with no answers rendered (research 06 section 8) and a new deliverable appears: verified contract source. Report what you can and cannot verify; the user asks the organisers (question (d)).
- CI skeleton in `.github/workflows/` (write it; do not claim it green before packages build).
- Draft `docs/threat-model.md` from research 02 section 4 plus the new surfaces: template abuse, router risk, managed delegate key compromise, relayer compromise, agent key theft, approval spam and social engineering, approval replay, owner-signed intent reuse, recipient allowlist bypass, slippage manipulation on a thin pool, prompt injection through tool inputs and outputs, SSRF (P1 node), secrets, auth. Each threat has an owner and the test that will prove it.
- Draft `docs/submission/repo-hygiene.md`: since 2026-11-20 the repository is `git init`-ed (branch `main`, no commit) with an extended `.gitignore`, and the reference page, its assets and the duplicate PRD live in `_archive/` (`_archive/index.html`, `_archive/assets/`, `_archive/QIE_Agent_Studio_PRD (1).md`, plus `_archive/obsolete-tests/` and `_archive/dead/` from the UI phase). List the paths that must not appear in the public repository (at least `_archive/` and `.scratch/`), the fonts to keep (`apps/web/src/fonts`), and the recommended order for the user (decide what `_archive/` becomes, commit in meaningful milestones so the history shows the engineering, create the public repository before 11-29). The user decides and commits; you do not touch those files.
- P1: funding runbook `docs/runbooks/fund-wallets.md` (which wallets, how much, how to obtain QUSDC by swapping QIE on QIEDEX or bridging; research 06 and R1's S-R1-4).

### R4-M1 (2026-11-22): the Gate review that gates the mainnet broadcast
- Independent tests in `contracts/test/adversarial/**` against R1's contract on the fork: signature malleability (high-s); cross-domain replay (other chain id and verifying contract); nonce reuse across owners; intent mutation; reentrancy through a hostile token and a hostile recipient; window arithmetic at exact boundaries (`block.timestamp == windowStart + periodSeconds`); uint48 and uint128 truncation and overflow; `periodLimit < perTxLimit`; `expiresAt` in the past on `setGrant`; `revokeAll` ordering against an in-flight intent; an agent that is a contract; a grant for token A used for token B; allowlist toggling between sign and relay; a front-run relay of the same intent (pays once); a fee-on-transfer token (documented unsupported, show the failure mode); and the new surface: Swap with `assetOut` equal to `token`; Swap with a recipient set; Transfer with `assetOut` set; `minOut` zero by an agent with `maxSlippageBps` set (must fail `SlippageTooHigh`); sandwiching the pool before the call (document the bound: cents-size amounts); a router that is not the pinned one (constructor misuse); residue left in the Gate; approval to the router not reset; owner-signed one-off reused with a different owner; owner-signed intent with `agent == owner` used by a third party to redirect funds (must fail: every field is signed); `setGrant` list-length bound; `revokeAll` then `setGrant` again.
- Run Slither (or the substitute) and `code-review` + `security-review` + `review-edge-case-hunter` on the Gate. Write `docs/review/gate-review-1.md`: every finding with severity, evidence, suggested fix. The recommendation is binary: GO or NO-GO for the mainnet broadcast. NO-GO blocks the user's deploy. The G2 swap decision (`00-plan.md` section 8) is yours to advise on in the same report: accept the Swap template or recommend cutting it.

### R4-M2 (2026-11-22 to 11-25): agent-cli and e2e
- P0 `agent-cli` x402 mode. Flow: call, receive `PaymentRequired`, check that the single `accepts` entry is exactly the Agei combination (`scheme exact`, `network eip155:1990`, `asset` QUSDC, `extra.assetTransferMethod "qie-gate"`, `extra.gate` the known Gate, `extra.name "AgeiGate"`), refuse anything else, refuse amounts above `--max-amount` (default 0.05 QUSDC, a safety rail of the agent), build the Intent (`kind 0`, `recipient = payTo`, `resourceId` copied verbatim), sign with `signIntentWithAccount`, retry with the payment, print the result then the transaction and the explorer URL; on a typed error print the code and the plain message and exit non-zero. Env: `AGENT_PRIVATE_KEY`, `AGENT_OWNER_ADDRESS` (`contracts.md` section 13).
- P0 `agent-cli` MCP mode: lists tools and calls one with `AGEI_AGENT_KEY`, prints structured results including `pending_approval`.
- Until R2's routes exist, build and test the CLI against a small mock Studio in `scripts/e2e/mock/` that speaks `contracts.md` sections 5 and 9 (mark it with the TEMPORARY line while it exists; delete it when R2-M3 lands). Any mismatch between the mock and R2's real behaviour is a finding.
- P0 `scripts/e2e` and `pnpm e2e:fork`: seeds an owner through the real HTTP API (sign-in with an anvil key), connects the integrations, publishes `pay_invoice`, `swap_to_qie` and a paid `wallet_insight`, creates a managed agent with a grant (the script signs `setGrant` with the anvil owner key), then runs the demo path and asserts: a transfer inside caps (tx hash on the fork, one `Executed` event with the expected `resourceId`, the Execution row, the History entry); a swap (`amountOut >= minOut`, WQIE rose); an over-per-call transfer returns `pending_approval` and creates one Approval; approving with the owner's signature executes it; a rejected approval moves nothing; the daily-cap path; a revoked agent is refused (`unauthorized` for the key and `policy_revoked` for the chain); the x402 provider path with an external agent (402, signature, settlement, a repeated call returns the recorded result without a second charge, a call over the cap returns `over_limit_period`, the call after `revokeAll` returns `policy_revoked`).
- P0 `docs/runbooks/demo.md`: the demo path of `00-plan.md` section 6 as exact commands and expected outputs for the mainnet run by the user, plus `docs/submission/tx-trail.md` (approve, setGrant, transfer, swap, pending approval executed, rejected approval, revoke, x402 payment; each with hash and explorer link).

### R4-M3 (2026-11-26 to 11-28): hardening
P0-minimum (before submission): Gate, executor and facilitator review round 2 (including the deployed bytecode against the reviewed source and `ROUTER()`); agent keys (hash at rest, constant-time compare, shown once, revoke effective on the next call, rate limit); managed delegate keys (never logged, never returned, never stored: grep the code and the test output for any path that serialises a private key); approvals (ownership, wrong signer, replay, expiry, the 5-open limit, no downstream node after pending); the paid path (replay, double submit, mismatched resource, pending settlement); auth (nonce single use, cookie flags, ownership on every route, CORS); Secrets and the SSRF guard if shipped (attack list: private ranges, IPv6, rebinding, redirect to metadata, decimal and hex literals); error states phrased for humans; copy audit: no screen or MCP description over-claims (no "trustless", no "Trust Score", no "native QIE swap", the coming-soon platforms never claimed); the reference-brand grep and asset provenance; dead code, placeholder UI, TEMPORARY markers and the spike page removed; navigation leads nowhere broken. P1: the full `design-review` WCAG 2.1 AA pass, `work:animation-qa`, the responsive check at 390, 768, 1024, 1440, Lighthouse. Output `docs/review/hardening-1.md` with each finding assigned to an owner role and a status; the PM re-dispatches owners; you re-verify.

### R4-M4 (2026-11-27 to 11-29): the submission pack
- P0 `README.md`: the problem; why stock x402 cannot work on QUSDC; the architecture diagram (Mermaid); the Gate design, the templates and the threat model with links to `contracts/README.md` and `docs/threat-model.md`; the custody statement exactly as in `docs/PRD.md` section 8 (including the managed delegate key); the demo path; how to run against the fork; how to connect Claude Code (the emitted command); env names; the typed error list generated from `@agei/shared`; honest limits (the router source is unverified; the pool is thin; the swap output is WQIE; `x402_call` pays only `qie-gate` APIs; native QIE transfers and other platforms are not built; what is P1 and not built); the live URL; the verified contract address and transaction links; asset provenance and licences (`THIRD_PARTY.md` with the three font licences); a section that shows the engineering (test counts, review findings and their resolution). Plain, factual English. The spelling of the product name follows the user's answer to question (g).
- P0 `docs/submission/judging.md`: map each criterion (originality, real-world usefulness, product quality and UX, QIE ecosystem integration, user adoption potential, and the multi-component bonus: QIE Wallet, QUSDC, QIEDEX, QIE ID) to concrete evidence. Claim only what is built and has a mainnet transaction or run: QIEDEX only after the mainnet swap exists, QIE ID only after the node ran on mainnet, Oracles never.
- P0 `docs/submission/pitch.md` (under 200 words and a 60-second spoken version), `docs/submission/video-script.md` (shot list following the demo path with the on-screen text), `docs/submission/checklist.md` (repository URL, live URL, verified contract address, track, video link, FAQ re-check, clean-browser-profile check of the live URL, mobile check, the user's time-boxed plan: form on 2026-11-29, hard stop 18:00 CET 2026-11-30).
- P0 After the user's mainnet demo run: verify the pasted transaction hashes against the explorer API (read-only calls) and complete `docs/submission/tx-trail.md`.

## Dependencies

- R2's `packages/*` workspace (2026-11-21) before any package; R1's Gate and `@agei/chain` for `agent-cli` and the adversarial tests (2026-11-21 to 11-22); R2's routes for e2e (R2-M2 and R2-M3, 2026-11-23 to 11-25); R3's screens for the review passes (R3-M4, 2026-11-26).
- Needs from the user: the mainnet broadcast (after your GO), the demo run, the FAQ answer, repository creation, the video, the form submission.
- Feeds the PM with GO/NO-GO decisions and findings. Your GO for the Gate is a hard gate before the user deploys on 2026-11-23.

## Constraints

- No comments in code (only `// TEMPORARY — <what>; delete with <what>`). TypeScript strict, no `any`, no `@ts-ignore`, no non-null assertion to hide a nullable. Foundry tests follow the same no-comment rule.
- No new dependency outside `contracts.md` section 12; Node's `parseArgs` instead of a CLI framework.
- Never read, write or echo `.env*` files or any private key. Fork tests and the e2e script use the public anvil test keys. The mainnet run is the user's; the CLI reads `AGENT_PRIVATE_KEY` only from the environment of the process the user starts.
- Reviews are evidence-first: every finding cites a file and line or a command and its output. Do not claim a pass you did not run, and do not summarise a red result as progress.
- Do not fix other roles' files; do not edit `docs/handoffs/**`; do not touch `_archive/`.
- No git commands. One anvil fork and one Next dev server at a time across all roles; stop the fork when you finish.
- Claims in the README, judging map and pitch must be true on the day of submission; remove a claim rather than overstate it. Write no "AI disclosure" language beyond what the hackathon FAQ requires; the user decides what to disclose after reading the organisers' answer.

## Deliverables

- R4-M0 (P0): `docs/research/spikes/r4-hackathon-rules.md`, `.github/workflows/ci.yml`, `docs/threat-model.md` draft, `docs/submission/repo-hygiene.md`; (P1) funding runbook draft.
- R4-M1 (P0): `contracts/test/adversarial/**`, `docs/review/gate-review-1.md` with GO or NO-GO and the G2 advice.
- R4-M2 (P0): `examples/agent-cli` (both modes), `scripts/e2e`, `pnpm e2e:fork` green on the fork, `docs/runbooks/demo.md`, `docs/submission/tx-trail.md` template.
- R4-M3 (P0 minimum, P1 rest): `docs/review/hardening-1.md`, re-verification notes.
- R4-M4 (P0): `README.md`, `THIRD_PARTY.md`, `docs/architecture.md`, `docs/threat-model.md` final, `docs/submission/{judging,pitch,video-script,checklist,tx-trail}.md`.

## Acceptance criteria

1. `contracts/test/adversarial/**` exists, runs on the fork with `pnpm test:contracts`, and each test name states the attack; `docs/review/gate-review-1.md` ends with GO or NO-GO, lists every finding with severity and evidence and gives the G2 advice; every high finding is fixed by R1 or the review says NO-GO.
2. `pnpm e2e:fork` passes from a clean fork and asserts every item listed under R4-M2 (transfer, swap, pending approval created, approved and executed, rejected, daily cap, revoked agent, x402 provider path with idempotency, over-cap and revoke). Output pasted in the report.
3. `agent-cli` refuses a `PaymentRequired` whose network, asset, scheme, transfer method, gate or amount deviates from the expected combination, and exits non-zero with the typed error code on every failure; a test shows each refusal.
4. `docs/review/hardening-1.md` lists every attack attempted against auth, agent keys, delegate keys, approvals, the paid path (and the SSRF guard and Secrets if shipped) with the result; every high finding is closed (re-verified) or recorded as accepted by the PM; the reference-brand grep outside `index.html` and `assets/` finds nothing; no TEMPORARY marker or spike page remains.
5. `README.md` contains every item in R4-M4 and every claim in it can be checked against a file, a command or a transaction; the links work; the typed error list matches `@agei/shared`.
6. `docs/submission/judging.md` maps each criterion to evidence and claims no unbuilt or unexecuted component.
7. `docs/submission/tx-trail.md` contains the real hashes of approve, setGrant, transfer, swap, the approved action, the revoke and the x402 payment, each verified against the explorer API.
8. `docs/submission/checklist.md` exists with the user's step plan and dates, including the FAQ re-check, verified contract source, and the clean-profile and mobile checks.
9. Each milestone has `docs/reports/r4-m<N>.md` stating what was run, the results, what failed and requested `contracts.md` changes.
