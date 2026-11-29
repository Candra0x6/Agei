# Mainnet deploy runbook (AgeiGate on QIE 1990) - for the user

You sign this; no agent ever holds the key or broadcasts to mainnet. The Gate is the same bytecode already running on testnet; only the constructor argument changes. Do not run any of this before the PM says go.

Constants: chain id 1990, RPC `https://rpc1mainnet.qie.digital` (failover `rpc2mainnet` .. `rpc5mainnet`), explorer `https://mainnet.qie.digital`, QIEDEX router `0x08cd2e72e156D8563B4351eb4065C262A9f553Ef`, expected router `factory()` `0x8E23128a5511223bE6c0d64106e2D4508C08398C`, `WETH()` `0x0087904D95BEe9E5F24dc8852804b547981A9139`.

## 1. One-time: keystore account (the key never enters a file or shell history)

```
cast wallet import deployer --interactive
cast wallet address --account deployer
```

Paste the private key at the hidden prompt and choose a password. Fund the printed address with about 0.1 QIE (a deployment is about 2.7M gas, about 0.003 QIE at 1 gwei).

## 2. Pre-flight checklist (read-only, run from `contracts/`)

```
export RPC=https://rpc1mainnet.qie.digital
export ROUTER=0x08cd2e72e156D8563B4351eb4065C262A9f553Ef
cast chain-id --rpc-url $RPC                                  # 1990
cast balance $(cast wallet address --account deployer) --rpc-url $RPC
cast nonce   $(cast wallet address --account deployer) --rpc-url $RPC
cast code $ROUTER --rpc-url $RPC | wc -c                       # large (17,917 bytes of code)
cast call $ROUTER "factory()(address)" --rpc-url $RPC         # 0x8E23...398C
cast call $ROUTER "WETH()(address)" --rpc-url $RPC            # 0x0087...9139
forge build -j 2 && bash scripts/check-opcodes.sh AgeiGate     # forbidden_cancun_opcodes=0
```

Also: the testnet smoke (`scripts/e2e/smoke-testnet.ts`) is green, R4's adversarial tests pass on a mainnet fork, and the PM confirmed.

## 3. Deploy

```
forge script script/DeployGate.s.sol:DeployGate --sig "run(address)" $ROUTER --rpc-url $RPC --chain 1990 --account deployer --legacy --slow --broadcast
```

The script refuses chains other than 1990 and 1983, and the constructor reverts when the router has no code. It prints `GATE`, `ROUTER`, `CHAIN_ID` and `DOMAIN_SEPARATOR`.

## 4. Read the result back

```
node -e 'const r=require("./broadcast/DeployGate.s.sol/1990/run-latest.json");const t=r.transactions[0];console.log(t.contractAddress,t.hash,r.receipts[0].blockNumber)'
```

Send the PM these three values (address, tx hash, block). They are public. The PM updates `packages/shared/src/network/deployments.ts` (`mainnet` record) and the switch checklist in `contracts.md` section 2a.

Post-deploy read-only smoke (replace `$GATE`):

```
cast call $GATE "ROUTER()(address)" --rpc-url $RPC                  # equals $ROUTER
cast call $GATE "DOMAIN_SEPARATOR()(bytes32)" --rpc-url $RPC        # equals the value printed by the script
cast call $GATE "eip712Domain()(bytes1,string,string,uint256,address,bytes32,uint256[])" --rpc-url $RPC   # "AgeiGate","1",1990,$GATE
```

The runtime code must equal `forge inspect AgeiGate deployedBytecode` except for the filled-in immutable slots (router address and the EIP-712 cached domain values).

## 5. Verify the source (hackathon deliverable)

```
forge verify-contract $GATE src/AgeiGate.sol:AgeiGate --chain-id 1990 --verifier blockscout --verifier-url https://mainnet.qie.digital/api/ --constructor-args $(cast abi-encode "constructor(address)" $ROUTER) --watch
```

This worked on the testnet explorer; it has not been run on the mainnet one. If it fails, upload `contracts/verification/AgeiGate.standard-input.json` in the explorer's "Verify and publish" form (Solidity standard JSON input, compiler v0.8.24+commit.e11b9ed9, contract name `AgeiGate`) with the encoded constructor argument from the command above.

## 6. Afterwards

New relayer key for mainnet (about 2 QIE), set only in Vercel; rotate `MASTER_KEY` and `SESSION_SECRET`; never reuse the testnet keys; follow the switch checklist in `contracts.md` section 2a. Real-funds smoke with cents of QUSDC is a separate step the PM prepares.
