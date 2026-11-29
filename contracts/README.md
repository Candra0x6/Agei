# contracts (Agei)

Foundry project: `AgeiGate` plus the testnet-only equivalents of QUSDC, WQIE and a Uniswap V2 DEX. Solidity 0.8.24, `evm_version = "shanghai"` (one build for QIE testnet 1983 and mainnet 1990, see `docs/research/spikes/r1-chain.md` S-R1-T1), optimizer on, `runs = 200`, `via_ir` off. OpenZeppelin 5.1.0 (`lib/openzeppelin-contracts`, tag v5.1.0) and forge-std v1.9.4 are vendored with `forge install --no-git`, no submodules.

## AgeiGate

`src/AgeiGate.sol` implements `contracts.md` section 3 (ABI v1) through `src/interfaces/IAgeiGate.sol`. No owner, no admin, no pause, no fee, not upgradeable, no custody (it only holds tokens inside one `execute` swap and a residue check proves it holds none afterwards). No inline assembly, no delegatecall, no selfdestruct in our code (OpenZeppelin's own libraries are used as shipped).

- EIP-712 domain `AgeiGate` / `1` / `block.chainid` / the Gate; primary type string exactly as in contracts.md. `eip712Domain()` is also exposed by OZ.
- `execute`: signature (EOA, OZ `ECDSA.tryRecover`, high-s rejected) must recover to `intent.agent`; validity window; per-owner nonce (marked before any effect, so a failed intent never burns it because the whole transaction reverts); amount above zero; field hygiene per kind. `agent == owner` is the owner-signed one-off: no grant read, the ERC-20 allowance is the only ceiling. Otherwise the grant for `(owner, agent, token)` must be active, unexpired, include the template, `amount <= perTxLimit`, and window spent plus amount `<= periodLimit`; Transfer needs the recipient allowlist when on; Swap needs `isAssetOutAllowed` and `minOut >= router.getAmountsOut(amount, [token, assetOut])[1] * (10000 - maxSlippageBps) / 10000`.
- Swap effects: pull `amount` to the Gate, `forceApprove(ROUTER, amount)`, `swapExactTokensForTokens(amount, minOut, [token, assetOut], owner, block.timestamp)`, reset the approval to zero, require the Gate's `token` balance equals its balance before the pull and the owner's `assetOut` balance rose by at least `minOut`; `amountOut` is the measured increase. Any router failure is `SwapFailed`.
- `revokeAll(agent)` bumps a per-(owner, agent) epoch: every grant and both allowlists written under the old epoch stop counting at once, without enumerating tokens. `grantOf` reports `active = false` for them. A later `setGrant` is valid again under the new epoch (the lists start empty).
- Window: starts at the first spend after the previous window ended. `spentOf` and `remainingInWindow` return the open window only (zero and the full `periodLimit` when none is open).
- Classic storage reentrancy guard on `execute`.
- Constructor reverts with `RouterNotContract()` when the router has no code. This one error is NOT in contracts.md (the ABI list has no suitable error); see the report. The ABI also contains the OZ standard errors (`SafeERC20FailedOperation`, `SafeCastOverflowedUintDowncast`, `InvalidShortString`, `StringTooLong`) and `eip712Domain`.
- ERC-20 failures (allowance or balance too low) bubble from the token; `SafeERC20` surfaces them as the token's own revert or `SafeERC20FailedOperation`. `@agei/chain` pre-reads allowance and balance to name them (contracts.md section 3).

Router risk: the QIEDEX router source is not verified on the explorer (research 06). The Gate pins it, approves it exactly `amount` and resets to zero, checks no residue and checks `minOut` against the owner's measured balance change, and the per-call and per-period caps bound any loss. A mainnet fork re-check is still owed before the mainnet broadcast.

Thin liquidity (for the UI): the QUSDC/WQIE pool holds about 4,570 QUSDC. The UI flags "thin liquidity" when the price impact of the quote is above 100 bps (1 percent), the number research 06 recommends; with demo swaps of cents it never fires.

Verified on testnet: DOMAIN_SEPARATOR equals the locally computed value for chain 1983 and the deployed Gate, `ROUTER()` equals the test router, runtime code equals the local artifact except the immutable slots (router and the EIP-712 cache), source verified on the testnet Blockscout. NOT executed on chain or in any test yet: `execute` (both kinds), `setGrant`, revocation, window roll-over, the swap against the test router, the reentrancy guard. R1-M2 and the testnet smoke script do the first runs; a Foundry suite is deferred by the user's decision.

## Testnet equivalents (`src/testnet/`, never deployed to mainnet)

- `TestQUSDC`: ERC-20, 6 decimals, "Test QUSDC (Agei)", `mintTest(to, amount)` open to anyone, at most 10,000 QUSDC per call. Plain approve/transferFrom, no permit.
- `TestWQIE`: WETH9 semantics (`deposit`, `withdraw`, `receive`, 18 decimals, "Wrapped QIE (Agei test)"), `mintTest` at most 1,000,000 per call.
- `TestV2Factory` (`createPair`, `getPair`, `allPairs`), `TestV2Pair` (reserves, `mint`, `burn`, `swap` with the 0.3 percent constant-product check, `token0`/`token1` ordered by address, 1000 LP units locked at `0xdEaD`), `TestV2Router` (`factory()`, `WETH()`, `quote`, `getAmountOut`, `getAmountIn`, `getAmountsOut`, `getAmountsIn`, `swapExactTokensForTokens`, `addLiquidity`).

Fidelity note, differences from the real QIEDEX router (an unverified Uniswap V2 Router02 clone, 17,917 bytes):
- Only the Router02 functions the Gate and the quote use. Absent: `removeLiquidity*`, every ETH variant (`swapExactETHForTokens`, `swapExactTokensForETH`, ...), `swapTokensForExactTokens`, fee-on-transfer variants, `addLiquidityETH`.
- Reverts use custom errors, the real router uses revert strings (`UniswapV2Router: EXPIRED`, `TransferHelper::transferFrom: transferFrom failed`). The Gate treats every router revert as `SwapFailed`, so the Gate does not depend on the text.
- The pair is looked up with `factory.getPair`, not the CREATE2 init-code hash; the pair has no `permit`, `skim`, `sync`, price accumulators or `feeTo` switch (the real factory has `feeTo = 0`, so the same economics).
- Pool seeded with 28,614.54 WQIE : 4,570.61 QUSDC (rounded from the verified mainnet reserves 28,614.539588... : 4,570.606301), so quotes differ from mainnet in the 6th digit (1 QUSDC quotes 6.240408... WQIE on testnet against 6.240413... on mainnet).
- Gas costs differ (the real router is not the same code). Behaviour of the part the Gate depends on (`getAmountsOut` formula 997/1000, `swapExactTokensForTokens` pulling from `msg.sender` and paying `to`, `deadline`, `amountOutMin`) is the Uniswap V2 behaviour.

## Layout and commands

```
foundry.toml, remappings.txt        solc 0.8.24, shanghai, runs 200, lint config
src/AgeiGate.sol, src/interfaces/   the Gate
src/testnet/                        test token and DEX equivalents
script/DeployTestnet.s.sol          full testnet stack + seed + Gate
script/DeployGate.s.sol             Gate only, router argument (testnet or mainnet)
scripts/deploy-testnet.sh           loads .env.testnet, picks a live RPC, runs the script, then finalize-deploy.mjs
scripts/finalize-deploy.mjs         broadcast JSON -> deployments/testnet.json and packages/shared/src/network/deployments.ts
scripts/export-abi.sh               abi/AgeiGate.json from the compiled artifact
scripts/check-opcodes.sh            asserts no MCOPY/TLOAD/TSTORE in runtime code
deployments/testnet.json            public addresses and tx hashes
verification/                       standard-json fallback and constructor args
```

Build: `forge build -j 2` (one forge process at a time on this machine).

Deploy to testnet: the deployer needs a little test QIE (faucet, 2 per day; a deployment needs about 1e-10 QIE at 7 wei gas price). Then `bash contracts/scripts/deploy-testnet.sh` (add `simulate` for a dry run). It reads `OWNER_ADDRESS` and `RELAYER_ADDRESS` (public) and `DEPLOYER_PRIVATE_KEY` from `.env.testnet` inside the same shell, never printing them. It deploys TestQUSDC, TestWQIE, factory, router, the pair, mints and seeds the pool, deploys the Gate with the test router, mints 1,000 test QUSDC to the owner, tops up owner and relayer with 0.2 QIE each when they hold less than 0.05 and the deployer can afford it. Re-running creates a NEW stack at new addresses and overwrites the two record files.

Mainnet: the Gate is the same bytecode with the QIEDEX router `0x08cd2e72e156D8563B4351eb4065C262A9f553Ef` as the constructor argument; follow `RUNBOOK.md`. The deployer is a fresh key in a Foundry keystore, funded by the user; that funding is the go signal for the broadcast.

## Mainnet deployment (QIE 1990)

| | |
|---|---|
| AgeiGate | `0x851b8465CA3De864eF9978d9a61C9FB4C2b31B49` |
| Router (pinned) | `0x08cd2e72e156D8563B4351eb4065C262A9f553Ef` |
| Deploy tx | `0x81b4dde786f0eae057b7dd08a06acebbd2469ec14f5d4caa2af7bca9cdee60bf` |
| Block | 12,254,541 (`0xbaff4d`), status success, 2,657,302 gas |
| Deployer | `0x35444CdaEd9E3e30076d2818B2609b59Bb99CF0a` |
| DOMAIN_SEPARATOR | `0x543a068882600be4b5c4313c6099c2eef46156d445e3b45b7d21fa8338a02aff` |

Deployed with the `DeployGate` script, `--legacy`, gas price 1.125 gwei, cost about 0.0027 QIE. The runtime code is readable on chain. Still open: source verification on the mainnet explorer, the `mainnet` record in `packages/shared/src/network/deployments.ts`, and the first real-funds smoke run.

Unverified items: the QIEDEX router source and its exact revert behaviour; the QIE Wallet rendering of the Intent typed data (R3 spike); whether `forge verify-contract` works against the mainnet explorer (it works on the testnet one); verification of the testnet pair on the explorer (failed to index).
