# 01 - Contracts and Chain (role R1)

Agent type: `general-purpose`. Rewritten 2026-11-20 for Agei (the earlier version described `QieAgentGate`, a payment-only Gate). Deadline 23:59 CET 2026-11-30, mainnet only for the demo. Read "Standing rules" in `docs/handoffs/00-plan.md` section 15 first; they apply to you.

> TESTNET-FIRST ADDENDUM (2026-11-20, PM): read `docs/handoffs/backend-phase-brief.md` and `contracts.md` section 2a before this file. They override this file where they disagree: the network is the QIE testnet (chain 1983) with our own test equivalents behind a `NetworkProfile`; there is no fork and no mainnet broadcast; no test suites in this phase (only compile, deploy, `tsc`, and the testnet smoke script); P1 nodes return a typed "not enabled" error.

## Context - read first

1. `docs/handoffs/contracts.md` in full. Yours: sections 2 (constants), 3 (AgeiGate ABI v1), 4 (templates, executor decision table, approval flow: you implement the contract half), 5 (x402 wire format, the Intent shape), 7 (error codes you map to), 11 (`@agei/chain` API), 12 (approved dependencies), 13 (env names), 14 (scripts), 15 (test seams).
2. `docs/research/06-qiedex-and-integrations.md` in full: the router, the pool, the fee, the fork swap evidence and the gas numbers are your oracle and your risk list.
3. `docs/research/01-qie-chain-and-ecosystem.md`: sections 2 (Shanghai yes, Cancun no; absent infrastructure), 3 (tokens), 7 (unverified list).
4. `docs/research/02-x402-and-spend-permissions-on-qie.md`: sections 2 (why stock x402 fails), 3 (the original Gate design), 4 (threats; your threat list), 5 (open items).
5. `docs/research/04-builder-architecture-and-stack.md` section 7 (deployment and operations).
6. `docs/PRD.md` sections 6.4, 6.5, 8 for the product intent the Gate enforces.
Repository facts: tools present: `forge 1.8.3`, `anvil`, `cast`, Node 26, pnpm. The workspace file `pnpm-workspace.yaml` lists only `apps/*` today; R2-M0 adds `packages/*` in its first hour on 2026-11-21. Start `contracts/` immediately (it does not need the workspace); poll for `packages/*` in `/home/cn/Projects/Competition/Web3/Qie/pnpm-workspace.yaml` before creating `packages/chain`, wait at most 90 minutes, then report. The user's dev server runs on port 3100: do not touch it. One anvil fork at a time, on a port other than 3100.

## Tools - skills and MCP

Load by name before the work they cover:
- `mattpocock-skills:tdd`: write each Gate test (red) before the Solidity that satisfies it. The Gate is built test-first at the contract seam.
- `work:typescript-types`: for `packages/chain` (derive types from the ABI with `as const`, no `any`).
- `work:reuse-first`: before adding anything to `packages/chain`, inventory what viem already ships and what `apps/web/src/lib/contracts/gate.ts` and `apps/web/src/mocks/gate-core.ts` already model (the UI phase's typed copy of the v0 ABI and a TypeScript model of the Gate rules; they are a useful behavioural reference, not code to ship).
- `review-edge-case-hunter` and `code-review`: run both on the finished Gate before you report M2.
- `security-review`: against the Gate once the tests are green.
- `building-secure-contracts` (Trail of Bits): only if the optional tooling wave (00-plan.md W0) installed it under `.claude/skills/`. If absent, use the threat list in research 02 section 4, the Gate-specific list below and Slither (`pipx run slither-analyzer`) if the machine has it; record which was used.
- MCP: none required.
Avoid, they are wrong for this chain: every Stellar and Solana skill, Hardhat 3, Permit2, ERC-4337.

## Owned paths

- `contracts/**` except `contracts/test/adversarial/**` (R4: do not edit; run them and fix the contract when they fail).
- `packages/chain/**`.
- `docs/research/spikes/r1-*.md`, `docs/reports/r1-*.md`.
- `contracts/RUNBOOK.md` (the mainnet deploy runbook for the user).
Read-only for you: everything else. Root files and the lockfile belong to R2: add dependencies to `packages/chain/package.json` and `contracts/package.json` only, from the approved list.

## Responsibilities

- The `AgeiGate` contract (Transfer and Swap templates, grants, owner-signed one-offs), its tests on the mainnet fork, the deploy script, the runbook, explorer verification (the hackathon requires verified source).
- `@agei/chain`: the typed viem layer every other role calls (Gate ABI and typed data, reads, transaction builders, simulation, QIEDEX quote, QIE ID proxy read, token constants).
- Fork tooling that R2 and R4 reuse.
- Not yours: the executor and facilitator logic around `submitExecute` (R2), any UI, any database, the agent CLI (R4).

## Scope

### In scope
- The Foundry project, the Gate and its interface, fork tests against the real QUSDC, the real QIEDEX router and the real WQIE/QUSDC pool, the deploy script (the router address is a constructor argument), the post-deploy read-only smoke script, `contracts/verification/` (standard-json fallback), `contracts/README.md` (design, threat walk-through, gas, optimizer runs).
- The `packages/chain` library per `contracts.md` section 11.
- `contracts/scripts/fork-up.sh` (pinned fork block, `--hardfork shanghai --chain-id 1990`, port 8545 unless the PM says otherwise) and `fork-fund` (native QIE via `anvil_setBalance`; QUSDC by `anvil_impersonateAccount` of a real holder found through `https://mainnet.qie.digital/api/v2/tokens/<QUSDC>/holders`).
### Out of scope
- Mainnet broadcast, any private key of the user, the relayer key, the deployer key. You never hold, request, print or store keys; anvil's default test keys are fine on the fork.
- Upgradeability, admin roles, pause switches, fees, native-QIE payments, multi-hop swaps, a caller-supplied router, EIP-1271 signers, any contract besides the Gate (and test mocks under `contracts/test/**`).
- HTTP, database, Next.js, MCP, x402 header handling (R2), UI (R3), agent CLI and CI (R4).
- Editing `docs/handoffs/**` or `docs/research/0[1-6]*`: report needed changes instead.

## Objectives

1. A small, non-upgradeable, well-tested Gate that enforces the owner's caps, allowlists, expiry and revocation on QIE mainnet for two templates, is the project's "deployed mainnet contract" with verified source, and survives an adversarial review.
2. A typed chain layer so no other role touches raw ABI, typed data or RPC details.
3. A mainnet-fork test suite that proves the Swap template against the real router and pool, so the decision at gate G2 (00-plan.md section 8) is made on evidence.

## Requirements

Spikes (record in `docs/research/spikes/r1-chain.md`, each with the exact command, the date and the result; all P0):
- S-R1-1: a contract compiled for Shanghai with OZ 5.1.0 deploys and runs on the fork; the runtime bytecode contains no 0x5e or 0x5c opcodes (`cast disassemble` or `forge inspect ... deployedBytecode`); the fork flags of `contracts.md` section 2 work with `forge test --fork-url ... --evm-version shanghai`.
- S-R1-2: the explorer verification path. `forge verify-contract --verifier blockscout --verifier-url https://mainnet.qie.digital/api/` has never been run against this explorer. Prepare the fallback now: `forge verify-contract --show-standard-json-input` output and the exact compiler settings (solc 0.8.24, optimizer runs, evm shanghai, remappings) in `contracts/verification/` so a standard-json upload through the explorer UI is ready. Run the real verification right after the user's deployment.
- S-R1-3 (replaces the old router spike): research 06 already documents and verifies the router, pool and fee. Re-confirm on the fork in your first test (live `getAmountsOut` equals the pool formula) and note any drift.
- S-R1-4 (P1): QUSDC funding facts for the user's runbook (which collateral the QUSDC mint uses: WUSDC `0xA6d5...26cb` or `wUSDC.eth` `0x0e93...fAec7`), by reading the QUSDC contract and `https://docs.stable.qie.digital`. R4 turns it into the funding runbook. Skip if time is short: the user can buy QUSDC on QIEDEX.
The QIE Wallet typed-data check (S-R3-1) belongs to R3; the Gate's EIP-712 domain and type string are fixed in `contracts.md` section 3 so it can be tested before the Gate exists.

Gate (P0): implement ABI v1 exactly (`contracts.md` section 3). Compile `evm_version = "shanghai"`, solc 0.8.24, OZ 5.1.0, optimizer on with the runs value recorded in the README. No admin, no `selfdestruct`, no `delegatecall`, no inline assembly unless justified in the README. The router is an immutable constructor argument; no function takes a router parameter; the constructor reverts if the router has no code.

Gate tests (P0; Foundry on the fork with the real QUSDC; one test per behaviour; names state the behaviour; assert revert selectors, balances and events, never storage layout):
- Transfer: happy path; per-tx limit at the limit and at limit plus one; period limit and window roll-over (`vm.warp`); grant expiry and intent window (`validAfter`, `validBefore`); `revokeGrant`; `revokeAll`; recipient allowlist on and off; template bit missing (`TemplateNotAllowed`); nonce replay; wrong signer; wrong chain id and wrong verifying contract (sign against another domain); insufficient allowance; insufficient balance; zero amount; field hygiene (`InvalidIntent` for Transfer with a non-zero `assetOut` or `minOut`, for Swap with a non-zero `recipient`, for an unknown `kind`); any mutation of any field by a relayer breaks the signature; a grant for token A does not authorise token B.
- Owner-signed one-off: `agent == owner` executes with no grant, over any cap, to any recipient, within the allowance; it still obeys nonce, validity window and signature.
- Swap (against the real router and pool): happy path QUSDC to WQIE with `minOut` from a live `getAmountsOut`; the owner receives at least `minOut` and nobody else receives anything; the Gate's QUSDC and WQIE balances are zero afterwards; the router allowance from the Gate is zero afterwards; the swap counts `amount` against the per-tx cap and the window; `AssetNotAllowed`; `SlippageTooHigh` at and just beyond the boundary of `quote * (10000 - maxSlippageBps) / 10000`; `minOut` above what the pool can give surfaces as a revert the decoder maps to `swap_failed`; a swap that would leave residue in the Gate reverts `SwapFailed` (use a mock router only for this one test); `ROUTER()` equals the constructor argument.
- Grants: `setGrant` with `periodSeconds == 0` while active, `templates` 0 or above 3, `maxSlippageBps` above 1000, lists longer than 16 each revert `InvalidGrant`; `setGrant` adds the listed addresses to both allowlists in one call; `setRecipient` and `setAssetOut` remove them.
- Reentrancy: a hostile token (mock, only for this test) cannot double-spend or re-enter `execute`.
- Events carry the right `resourceId`, `amountOut`, `kind`.
- Gas snapshots for `execute` (Transfer and Swap) recorded in the README.
- Bytecode: a test or script asserts no 0x5e and no 0x5c in the deployed runtime code.

`packages/chain` (P0): implement `contracts.md` section 11 with viem. Vitest for pure functions (`parseQusdc`, `formatQusdc`, `buildIntentTypedData`; `hashIntent` must equal the Solidity `_hashTypedDataV4` value, checked by calling the contract on the fork). The typed-data builder is the single source for every signer (agent-cli, tests, the managed delegate, owner approvals in the browser): a Vitest test signs with `signIntentWithAccount` and has the fork's Gate accept it for both kinds. `readExposure` is one function reading allowance, balance, grant, spent and window with `Promise.all`. `quoteSwap` equals the router's `getAmountsOut` on the fork and computes the price impact from the pool reserves; `resolveQieId('qie.qie')` equals `0x172083F7f31f82e4B57bA8aCf9822C72BB35b174` with a read-only mainnet call (one recorded read is enough; the test is skipped with a clear message when the network is absent). `isAllowedPaymentToken` allows QUSDC only; the lookalike WQIE is never listed.

## UI v1.1 delta (2026-11-20: the UI was built first on mocks; the Gate and `@agei/chain` adapt to it)

The mock Gate in `apps/web/src/mocks/gate-core.ts`, the chain mock `mocks/chain.ts`, `apps/web/src/lib/contracts/gate.ts` (AgeiGate v1 ABI and Intent in TypeScript) and `lib/contracts/dex.ts` (pool math with the real reserves) are the executable reference of what the UI expects; port from them, and keep behaviour identical unless the ABI of `contracts.md` section 3 says otherwise. What the UI needs from `@agei/chain`, named exactly as the UI's `ChainPort` calls them:
- Reads: `readAllowance({ owner, token })`, `readGrant({ owner, agent, token })` returning grant, spent, remaining in the window and window end (the Permissions panel and the spend bars show these), `readBalances(address)`, `getBlockNumber()`, `waitForReceipt(hash)` (status and block number only).
- Builders returning `{ to, data, summary }` where `summary` is the plain-words text the UI shows before the wallet prompt (token, amount, spender or recipient, network): `buildApprove`, `buildSetGrant`, `buildRevokeGrant`, `buildRevokeAll({ agent })`, `buildSetRecipient({ agent, recipient, allowed })`, `buildSetAssetOut({ agent, asset, allowed })`, and `buildTransfer` (wallet fallback of `contracts.md` section 3). `simulate(request, from)` returns `{ ok: true } | { ok: false; code: ErrorCode; message }` using `decodeGateError` plus the allowance and balance pre-reads.
- `quoteSwap` returns what `SwapQuote` needs (`amountOut`, `minOut` for a given `slippageBps`, `feeBps: 30`, `priceImpactBps`, `thinLiquidity`); R2 serves it at `POST /api/dex/quote`. Pool reserves in the mock are the verified ones (28,614.54 WQIE and 4,570.61 QUSDC); the UI shows "thin liquidity" when impact is high, so the `thinLiquidity` threshold must be stated in the README.
- Allowlist enumeration: the Gate cannot list its allowlists, and the Permissions panel shows recipients and output assets. R2 rebuilds them from events, so `RecipientSet`, `AssetOutSet` and `GrantSet` stay as defined (indexed owner, agent and address) and `readGrantEvents(client, { owner, agent, fromBlock })` is added to `@agei/chain` (events only, no state).
- Editing a grant in the UI sends `setGrant` and, for each removal, `setRecipient(.., false)` or `setAssetOut(.., false)`: nothing in the Gate changes, but tests must cover "add via `setGrant`, remove via the setters" (already listed under Grants).
- Typed data for approvals: the browser signs the Intent with `agent == owner`; the UI shows recipient or output asset, amount, minimum received and expiry from the approval summary before the wallet prompt. The domain and type string of section 3 are final for the UI.

## Dependencies

- Needs from R2: `packages/*` in `pnpm-workspace.yaml` (only for `packages/chain`). The Foundry project does not need it.
- Needs from R4: adversarial test results and the review (R4-M1). You answer findings in writing; high findings are fixed before the broadcast.
- Needs from the user (blocking): the funded deployer wallet and the mainnet broadcast (milestone R1-M4). Target Monday 2026-11-23 CET.
- Feeds: R2 (`simulateExecute`, `submitExecute`, `decodeGateError`, `readExposure`, `quoteSwap`, `resolveQieId`, fork scripts, the Gate address), R3 (`buildApprove`, `buildSetGrant`, `buildRevokeAll`, typed data for approvals, constants, Gate address), R4 (`pnpm fork:up`, `pnpm fork:fund`, the Gate for review).
- Hard dates: first compiling Gate and tests green on 2026-11-21 evening; ABI freeze, `@agei/chain` complete, runbook and G2 decision at 2026-11-22 18:00; mainnet deploy 2026-11-23.

## Constraints

- No comments in any code, Solidity included. The only allowed comment is `// TEMPORARY — <what>; delete with <what>`. Documentation lives in READMEs and in clear names.
- TypeScript strict, no `any`, no `@ts-ignore`, no non-null assertion to silence a real nullable.
- No dependency outside `contracts.md` section 12. Pin exact versions.
- Never read, write or echo `.env*` files or any key. Never run `forge script --broadcast` against `https://rpc*mainnet.qie.digital`; the broadcast is the user's. A read-only `cast call` or `eth_call` against mainnet is fine. The QIE RPC ignores `eth_call` state overrides: simulate swaps on the fork, not with overrides.
- Never git add, commit or push, and never `git init` (the repository was initialised on 2026-11-20; the user commits).
- Memory: 14 GB machine. One anvil fork at a time, killed when you finish; no parallel forge builds.
- What not to do: no owner "for emergencies"; no caller-supplied router or path; no native QIE; do not accept arbitrary token addresses in the UI-facing helpers; do not list the lookalike WQIE `0x883E...074b` anywhere; do not hard-code the deployer or relayer address; do not change the ABI after the freeze without the PM.
- Pass `--evm-version shanghai` everywhere; solc 0.8.25 and later default to cancun, so the pin in `foundry.toml` is load-bearing.
- The router's source is not verified on the explorer (research 06): say so in the README and the threat model; the mitigations are the pin, the exact-amount approval reset, the residue check, the `minOut` check and the caps.

## Deliverables

R1-M1 (due 2026-11-21 evening):
- (P0) `contracts/` project: `foundry.toml` (shanghai, solc 0.8.24, fork profile), `src/AgeiGate.sol`, `src/interfaces/IAgeiGate.sol`, tests for the whole list above, `scripts/fork-up.sh`, `scripts/fork-fund.*`, `script/Deploy.s.sol` (router as an argument).
- (P0) `docs/research/spikes/r1-chain.md` with S-R1-1, S-R1-2, S-R1-3.
- (P0) chain definition, RPC failover transport, token constants and denylist in `packages/chain` (handed to R2 and R3 as soon as it exists).
R1-M2 (due 2026-11-22 18:00):
- (P0) the rest of `@agei/chain` per `contracts.md` section 11 with Vitest suites; `GATE_ABI` generated from the compiled artifact by `contracts/scripts/export-abi.*`, not copied by hand.
- (P0) `contracts/README.md`: design, the threat-model walk-through against research 02 section 4 and the router risk, gas numbers, optimizer settings, how to run on the fork.
- (P0) `contracts/RUNBOOK.md`: exact commands for the user using a Foundry keystore account created with `cast wallet import deployer --interactive` (so the key never touches an agent or a shell history), `forge script ... --rpc-url https://rpc1mainnet.qie.digital --chain-id 1990 --evm-version shanghai --broadcast --account deployer` with the router argument, a pre-flight checklist (balance, nonce, fork rehearsal green, expected bytecode hash), and how to read the printed address and transaction hash back to the PM. Deployment rehearsed on the fork end to end including the smoke script.
- (P0) the G2 recommendation in writing: Swap template accepted or cut, with the test evidence.
R1-M3 (after R4's review, 2026-11-22 to 11-23): (P0) written answers to every R4 finding; fixes for every high finding.
R1-M4 (after the user's broadcast, target 2026-11-23): (P0) `packages/chain/src/deployment.ts` with the real address, router, transaction hash and block; (P0) explorer verification done (verifier flow or standard-json path, documented); (P0) read-only mainnet smoke: code present, `DOMAIN_SEPARATOR` equals the locally computed value for chain 1990, `ROUTER()` equals the QIEDEX router, runtime bytecode equals the compiled one; (P0) report `docs/reports/r1-m4.md`.
R1-M5 (P1, 2026-11-24, only if the PM says so): one real mainnet swap smoke of at most 0.05 QUSDC is the USER's step; you prepare the exact `cast` commands for it in the runbook and read back what the user pastes; the fork re-check of pool depth on 2026-11-28.

## Acceptance criteria

All checkable by running a command or reading a file.
1. `forge build` succeeds with `evm_version = "shanghai"`; the deployed runtime bytecode contains no 0x5e and no 0x5c (a test or script asserts it).
2. `pnpm test:contracts` passes on a fresh `pnpm fork:up` and prints the gas of `execute` for both kinds. Every case in the test list exists with a name that states the behaviour; the Swap cases run against the real router and pool.
3. `contracts/test/adversarial/**` (R4) passes against the final contract, or each failing case has a written answer you and the PM accepted.
4. The contract has no owner, no admin function, no upgrade path, no pause, no router parameter: `forge inspect AgeiGate abi` shows exactly the interface in `contracts.md` section 3 (plus the standard EIP-712 `eip712Domain` if OZ adds it).
5. `packages/chain` passes `pnpm --filter @agei/chain typecheck` and its Vitest suite; `hashIntent` equals the contract's digest on the fork; a signature from `signIntentWithAccount` is accepted by `execute` for Transfer and for Swap; `quoteSwap` equals `getAmountsOut`.
6. `contracts/RUNBOOK.md` is complete enough that the user can deploy without asking a question; the rehearsal on the fork used the same script with the keystore account replaced by an anvil key.
7. After the broadcast: `deployment.ts` holds the real values, the explorer shows the verified source (link recorded), and the read-only smoke is green.
8. Every spike has a dated entry in `docs/research/spikes/r1-chain.md` with the command and result; items that stayed unverified say so.
9. `docs/reports/r1-m<N>.md` for each milestone lists what was built, what was verified and how, what failed, and any requested `contracts.md` change.
