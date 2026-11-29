# R1 chain spikes (testnet, chain 1983)

Date of all entries: 2026-11-20. Machine: forge 1.8.3, solc 0.8.24 (downloaded by forge). RPC order used: rpc2testnet, rpc4testnet, rpc5testnet (rpc2 timed out on some `send` calls: `Connection timed out`, failover to rpc4 worked every time).

## S-R1-T1: PUSH0 / EVM version on the testnet - RESULT: Shanghai is supported; `evm_version = "shanghai"`, one build for both networks

1. Read-only probe, no funds needed. Command: `cast call --rpc-url https://rpc2testnet.qie.digital --create 0x5f60005260205ff3` (init code executes PUSH0, then returns 32 bytes). Result: returns `0x00..00` (success). Control: `--create 0x6000600060005e60206000f3` (MCOPY, a Cancun opcode) fails with `invalid opcode: opcode 0x5e not defined`. So the node runs Shanghai rules: PUSH0 yes, MCOPY no, exactly like mainnet. `web3_clientVersion`: `Version dev (), Go go1.22.12`.
2. Real deployment. Command: `cast send --legacy --async --rpc-url https://rpc4testnet.qie.digital --private-key "$DEPLOYER_PRIVATE_KEY" --create 0x625f5ff36000526003601df3` (runtime `0x5f5ff3` = PUSH0 PUSH0 RETURN). Tx `0x8a7f67fded9168e996278d897ab98962468058f6a4c7fd0f833a8ba097765182`, block 9,863,758 (0x96824e), status 1, gas 53,798, contract `0x26a2b51098232c60e06d48acbd65be2f418a5581`. `cast code` returns `0x5f5ff3`; `cast call` on it succeeds (executes PUSH0). Confirmed.
3. Decision: `evm_version = "shanghai"` (also compatible with mainnet, which research 01 verified as Shanghai). `paris` not needed. Optimizer runs 200.

## S-R1-T2: testnet block cadence and confirmation time

- At the start of the session the latest block was 42 minutes old (block 9,863,722 at 06:38:58 UTC, a 33-minute-old block was already seen earlier in the day): the chain idles for long periods.
- Probe tx above: submitted 07:29:27 UTC, included in block 9,863,758 with timestamp 07:29:59 (about 32 s end to end by polling `cast receipt` every 3 s; the previous block 9,863,757 was 15 s earlier).
- Deploy batch (14 sequential transactions, `forge script --slow`, each waiting for its receipt): blocks 9,863,765 to 9,863,778 are consecutive, block timestamps differ by 4 or 5 s (`cast block <n>` for 9,863,764..9,863,779). So under load the cadence is about 4.5 s per block and each sequential transaction confirmed in one block.
- Idle blocks keep coming at about 4.4 s afterwards (9,863,779 at 07:31:36 to 9,863,786 at 07:32:07 UTC).
- Conclusion: cadence is about 4.5 s when active but the chain can stall for tens of minutes. Keep the contracts.md values: confirmation timeout 90 s, intent validity at least 600 s, `settlement_pending` plus reconciliation. One confirmation is enough (no reorgs observed).
- Fee: gas price 7 wei; the whole 14-transaction deployment (about 8.9M gas) cost about 6e-11 QIE. Native top-ups are therefore only for convenience.

## S-R1-1: bytecode check

Command: `contracts/scripts/check-opcodes.sh AgeiGate` (uses `forge inspect AgeiGate deployedBytecode` and `cast disassemble`, counts real instructions, not data bytes). Result: `bytes=11941 forbidden_cancun_opcodes=0 push0=223`. No MCOPY (0x5e), TLOAD (0x5c) or TSTORE (0x5d), no DELEGATECALL, SELFDESTRUCT or CALLCODE in the runtime code. PUSH0 is present (Shanghai) and works on both networks. The deployed testnet runtime has the same length as the local artifact and differs only where immutables are filled in (router, OZ EIP-712 cached domain values: 228 differing hex digits, first at byte 389, last at byte 8850; checked with a byte comparison).

## S-R1-2: explorer verification (testnet Blockscout)

Command: `forge verify-contract 0x9138A9aCc463E9D33490D983472749a223c04A3f src/AgeiGate.sol:AgeiGate --chain-id 1983 --verifier blockscout --verifier-url https://testnet.qie.digital/api/ --constructor-args $(cast abi-encode "constructor(address)" 0x45C75193681048643b7697F5104d0e85A2738eF6) --watch`. Result: `Pass - Verified` after about 10 s. `GET https://testnet.qie.digital/api/v2/smart-contracts/<gate>`: `is_verified: true`, compiler v0.8.24+commit.e11b9ed9, optimization runs 200, evm shanghai. Same flow verified TestQUSDC, TestWQIE, TestV2Factory and TestV2Router. TestV2Pair failed with "Could not detect deployment: The address is not a smart contract" (Blockscout had not indexed the factory-created pair as a contract; `cast code` shows code). Not retried further; the pair is a testnet helper.
The mainnet explorer has not been tried (the same command with `--verifier-url https://mainnet.qie.digital/api/` is in RUNBOOK.md). Standard-json fallback prepared in `contracts/verification/`.

## Not done here

S-R1-3 (fork re-check of the real router) and S-R1-4 are mainnet-fork items, out of scope for the testnet-first phase.
