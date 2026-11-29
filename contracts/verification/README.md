Standard-json fallback for AgeiGate (compiler v0.8.24+commit.e11b9ed9, optimizer on, runs 200, evm shanghai, license MIT).

Primary path (worked on the testnet explorer, 2026-11-20):

forge verify-contract <gate> src/AgeiGate.sol:AgeiGate --chain-id <1983|1990> --verifier blockscout --verifier-url <explorer>/api/ --constructor-args $(cast abi-encode "constructor(address)" <router>) --watch

Fallback: upload AgeiGate.standard-input.json through the explorer UI (Verify and publish, Solidity standard JSON input), contract name AgeiGate, constructor argument encoded as in AgeiGate.testnet.constructor-args.txt (testnet router) or encoded for the QIEDEX router on mainnet.
