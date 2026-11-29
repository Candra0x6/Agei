# 01 - QIE chain, ecosystem and hackathon constraints

Researched 2026-11-19. Everything marked VERIFIED was observed first-hand (RPC calls, explorer API, MCP probe) on that date. Everything marked CLAIMED comes from docs or press and was not independently confirmed. Everything marked UNVERIFIED is a gap.

## 1. The hard constraint: QIE Hackathon 3.0

Source: https://hackathon.qie.digital/ (fetched 2026-11-19)

| Item | Value |
|---|---|
| Submission deadline | 23:59 CET, 2026-11-30 (11 days from today) |
| Demo week / winners | 2026-12-01..05 / 2026-12-10 |
| Chain rule | **Mainnet only** ("Mainnet Edition"); testnet is for the quickstart only |
| Tracks (5) | DeFi and Financial Infrastructure; **AI + Autonomous Agents**; Consumer Apps and Social; Commerce and Real World; Developer Infrastructure and Tooling |
| Prizes | Overall $5k/$3k/$2k, $500 per track, specials (Traction $2.5k, Community Choice $1k, Best Student Team $1k). 50% paid Dec 10, rest after traction milestones within 90 days |
| Judging (no weights) | Originality, Real-World Usefulness, Product Quality and UX, **QIE Ecosystem Integration**, User Adoption Potential. Bonus for integrating several QIE components (QIE Wallet, QIE Stable Coin, QIE ID, QIEDEX, Oracles) |
| Required deliverables | GitHub repo, **live demo URL**, **deployed mainnet contract address**, chosen track |
| Disqualifiers (no appeal) | Forked or recycled code from earlier hackathons, copies from other chains, simple clones, "AI-generated projects with minimal developer effort", no working demo |

Consequences for this project:
- The PRD describes a web platform with no on-chain component. The hackathon requires a mainnet contract address, so the plan must include a real contract that matters (see doc 02, `QieAgentGate`). A contract that exists only to tick the box is a judging risk; one that enforces the PRD's spending limits is the product.
- Mainnet only means the demo spends real QIE (gas) and real QUSDC (payments). Budget a few dollars. Gas is about 1 gwei, QIE about $0.165 (explorer stats), so deployment and hundreds of calls cost cents.
- The FAQ answer on whether AI-assisted development is allowed was NOT readable on the page (question present, answer missing). UNVERIFIED. Treat as a risk: keep human-authored design decisions, commit history and a README that shows the engineering.
- Recommended track: **AI + Autonomous Agents** (Developer Infrastructure and Tooling is the fallback). Final choice is the user's at submission time.
- The existing `index.html` is a pixel-clone of the "aureon" marketing page. Its design language is a style reference only. Do not ship the aureon wordmark, copy, partner logos or the painted hand/coin PNGs as the product's brand; "simple clones" is a disqualifier.

## 2. Network facts (VERIFIED unless noted)

| Fact | Value | How verified |
|---|---|---|
| Mainnet chain ID | 1990 (0x7C6), native symbol QIE, 18 decimals | `eth_chainId` returned 0x7c6 |
| Testnet chain ID | 1983 (0x7BF); hidden in QIE Wallet until the testnet toggle is on | docs.qie.digital access page (CLAIMED) |
| Old chain IDs to ignore | 5656, 9731 | QIE Wallet integration guide |
| Mainnet RPCs | https://rpc1mainnet.qie.digital/ ... rpc5mainnet.qie.digital (five, interchangeable; docs say switch if one is offline) | rpc1 answered all probes |
| Explorer | https://mainnet.qie.digital (Blockscout v7.0.2, Etherscan-style `/api` and `/api/v2/*` both respond) | API calls |
| Block time | about 3.6 s average (explorer stat 3616 ms); docs claim 1-2 s finality | stats endpoint, two sequential blocks 3 s apart |
| Gas | base fee 1 gwei (0x3b9aca00), priority fee suggestion 0.125 gwei; block gas limit 0xffffffff | `eth_getBlockByNumber`, `eth_maxPriorityFeePerGas` |
| Client | Go node ("Version dev", Cosmos-EVM style, go1.22.2) | `web3_clientVersion` |
| `eth_createAccessList` | not available | RPC error -32601 |
| `debug_traceTransaction` | method exists | param error, not -32601 |
| Docs | https://docs.qie.digital (llms.txt index available; append `.md` to pages) | fetched |

### EVM level: Shanghai yes, Cancun no (VERIFIED by running opcodes through `eth_call`)

| Opcode | Result |
|---|---|
| PUSH0 (Shanghai) | works |
| BASEFEE (London) | works |
| MCOPY 0x5e (Cancun) | `invalid opcode` |
| TLOAD 0x5c (Cancun, transient storage) | `invalid opcode` |

Builder rules that follow from this:
- Compile with `evm_version = "shanghai"` (solc 0.8.20-0.8.24 is fine; solc 0.8.25+ defaults to cancun and will emit MCOPY unless pinned). The docs' own Hardhat example uses solidity 0.8.20.
- Do not use OpenZeppelin `ReentrancyGuardTransient`, `Memory`/`Bytes` helpers that emit MCOPY, or anything transient-storage based. Pin OZ 5.0.x or 5.1.x and check the compiled bytecode for 0x5e/0x5c, or simply set the evm version and let the compiler refuse.
- Foundry (local forge 1.8.3, anvil present) can fork mainnet for contract tests ONLY with `anvil --fork-url https://rpc1mainnet.qie.digital --hardfork shanghai --chain-id 1990` (default hardfork fails with "Excess blob gas not set"). VERIFIED: `eth_call` totalSupply on the fork returned the live value. In forge tests use `forge test --fork-url ... --evm-version shanghai`; UNVERIFIED but expected to behave the same.

### Canonical infrastructure that is ABSENT on QIE mainnet (VERIFIED, `eth_getCode` = 0x)

Permit2 (0x000000000022D473030F116dDEE9F6B43aC78BA3), Multicall3 (0xcA11bde0...CA11), Arachnid CREATE2 deployer (0x4e59b448...956C), EIP-2470 singleton factory, CreateX, Safe singleton factory, ERC-4337 EntryPoint v0.6 and v0.7. Consequences: no x402 Permit2 path, no ERC-4337 smart accounts, no CREATE2-by-factory deterministic addresses, no on-chain batching helper. Batch reads must be done client-side with viem `multicall: false` or by plain `Promise.all`. Do not plan around any of these.

## 3. Tokens and DeFi (addresses VERIFIED on chain and via explorer unless noted)

| Asset | Address | Notes |
|---|---|---|
| **QUSDC** | `0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5` | name/symbol "QUSDC", **6 decimals**, supply 9,171.131234 on 2026-11-19, source verified on Blockscout (solc 0.8.20, evm berlin, OZ 5.1, AccessControl with mint/burn). **No `permit`, no EIP-3009 `transferWithAuthorization`, no `DOMAIN_SEPARATOR`/`nonces`** (selectors absent from the 6,095-byte runtime code). Plain `approve` + `transferFrom` only. 95 holders |
| WQIE (official) | `0x0087904D95BEe9E5F24dc8852804b547981A9139` | "Wrapped QIE", 18 decimals, is `WETH()` of the DEX router (so it is the official wrapper). 120 holders |
| WQIE lookalike | `0x883E3098eF144f91818037936a722b8bd448074b` | 6 holders; QIE's own MCP server warns about unofficial Wrapped-QIE and second-WETH lookalikes. Never list it |
| WUSDC (bridged USDC) | `0xA6d5BadE588699aD37dc29110aca0852575e26cb` | 6 decimals; QUSDC is minted 1:1 against it (CLAIMED by docs.stable.qie.digital, press). Also `wUSDC.eth` at 0x0e93FAcc...fAec7 (25 holders); which one is the canonical mint collateral is UNVERIFIED |
| QIEDEX Uniswap-V2-style factory | `0x8e23128a5511223be6c0d64106e2d4508c08398c` | derived from `factory()` of pair 0xF13F...2620 (WQIE/QIEdex) |
| **QIEDEX router** | `0x08cd2e72e156d8563b4351eb4065c262a9f553ef` | found from `Swap` event senders on the pair; `factory()` matches and `WETH()` = official WQIE; `getAmountsOut` (selector 0xd06ca61f) answers. Unverified contract on explorer, so treat as "observed canonical", not "documented". UNVERIFIED that it is the router the dex.qie.digital UI uses |
| Pool depth | thin. CORRECTED 2026-11-20 (see research 06): the 0.032436 QUSDC per WQIE reading made on 2026-11-19 could not be reproduced; `getAmountsOut(1 WQIE -> QUSDC)` now returns 0.159245 QUSDC (market price about $0.16), the WQIE/QUSDC pair `0x73a3...4DFe` holds 28,614.54 WQIE and 4,570.61 QUSDC (about $9.1k), and the router is documented by QIEDEX (research 06 s1). Fine for a cents-size swap demo, not for real size; warn about slippage | eth_call |

Token list endpoint for the UI: `GET https://mainnet.qie.digital/api/v2/tokens?type=ERC-20` (fields `address`, `symbol`, `decimals`, `holders_count`). Etherscan-compatible lookup works too: `/api?module=token&action=getToken&contractaddress=...`.

How users get QUSDC (CLAIMED, docs.stable.qie.digital/how-qusdc-works): bridge USDC from Ethereum to get WUSDC, deposit WUSDC in the mint contract, receive QUSDC 1:1; burn to redeem to WUSDC. Bridge takes 2-5 minutes. The demo wallet therefore needs either mainnet USDC to bridge or a swap on QIEDEX; UNVERIFIED which is cheaper. This is a user task (real funds), flag it in the handoff.

## 4. QIE Wallet (CLAIMED by docs, standard EIP-1193)

Source: https://docs.qie.digital/qie-wallet-integration-guide-for-websites.md

- Detection: EIP-6963 announce with `rdns: "me.qiewallet"`; also `window.qie`; `window.ethereum` is a fallback and may be another wallet. The provider sets `isMetaMask = true`, so never branch on that flag.
- Chain add/switch: `wallet_switchEthereumChain`, on 4902 `wallet_addEthereumChain`. Compare `eth_chainId` numerically (lowercase hex).
- Signing: `personal_sign` and `eth_signTypedData_v4` are supported and typed data renders readably in the popup (important for EIP-712 spend intents). Legacy `eth_sign`/v1/v3 are not preferred.
- Do not rely on a `disconnect` event; it is never emitted. A disconnect arrives as `accountsChanged` with `[]`.
- viem `defineChain` + wagmi `injected()` are shown in the guide. `eth_accounts` non-empty means connected, not unlocked.
- SIWE is not mentioned; use own nonce + `personal_sign` (or the `siwe` package, v3.0.0 on npm, with a custom chain id of 1990).
- Reown/WalletConnect and Privy support for chain 1990 is UNVERIFIED; do not depend on them.

## 5. QIE ID and the QIE MCP server (VERIFIED by calling it)

`https://mcp.qie.digital/mcp` is live. `initialize` (protocol 2025-06-18) returned 200 over `text/event-stream`, server name `qie-wallet` v0.1.0, no auth. Tools (6): `qie_get_balances`, `qie_resolve_name`, `qie_reverse_lookup`, `qie_get_transaction_status`, `qie_list_tokens`, `qie_get_network_info` (last two names from the mcpbundles listing, first three read from `tools/list`).

Key facts from its `instructions` field:
- Read-only. Holds no keys, has no transfer/sign tools.
- QIE ID names look like `yourname.qie`; resolution reads on-chain record stores (free first, then paid) on mainnet only. **QIE ID is not deployed on testnet.**
- No price, APY or advice; it declines such questions.
- It warns about unofficial lookalike tokens on QIE mainnet.

Use in this product:
- "QIE ID" component: resolve `name.qie` to an address and gate on ownership. Implement by calling this MCP server from the execution engine (this doubles as a live demo of the "MCP Connector" component) or by reading the record store directly. The MCP route is the shortest path and is documented behavior.
- **Trust Score: nothing found.** No QIE doc, tool or API mentions a Trust Score (searched docs.qie.digital llms index, qiepass, MCP tool list). PRD Section 12 item 2 asks exactly this. Decision: ship QIE ID as "name resolves and matches the caller" and expose Trust Score as a disabled, clearly labelled "not available on QIE yet" option, not a fake number. UNVERIFIED whether qiepass.qie.digital has an API; ask QIE support (info@qie.digital) if time allows.

## 6. Oracles

QIE Oracle exists (docs.qie.digital/qie-oracle, price feeds mapped to contracts). Contract addresses were not fetched. Optional bonus integration for the "multiple QIE components" criterion: a Condition component that reads a price feed (for example "only run if QIE/USD above X"). UNVERIFIED addresses; read `docs.qie.digital/qie-oracle/deployed-contracts/table-of-assets-contract-mapping.md` in the ticket that needs it.

## 7. Unverified list (carry to the PM)

1. Whether AI-assisted development is allowed in the hackathon rules.
2. Official QIEDEX router address per QIE docs (observed on-chain, not documented).
3. Canonical WUSDC address for QUSDC minting.
4. Any QIE Trust Score API.
5. Oracle feed addresses.
6. Blockscout contract verification via `forge verify-contract --verifier blockscout --verifier-url https://mainnet.qie.digital/api/` (Blockscout 7.0.2 normally supports it; never run against this instance).
7. Whether QIE Wallet works with `eth_signTypedData_v4` for a custom verifying contract on chain 1990 (docs say yes; a 10-minute spike will settle it).
8. A QIE x402 facilitator or "x402 on QIE" announcement: none found. A third-party listing (Cred402 on mcpservers.org) says an EVM x402 route on chain IDs 1983/1990 "fails closed until its asset contract and facilitator are configured", i.e. nobody ships one yet. This project would be first, which is also an originality argument.

## Sources

- https://hackathon.qie.digital/
- https://docs.qie.digital/llms.txt and the pages: getting-started access page, qie-wallet-integration-guide-for-websites.md, qie-v3-key-features.md, deploy-using-hardhat.md
- https://qi-blockchain.gitbook.io/qie-oracle/getting-started/connecting-to-the-qie-blockchain (chain 1990, rpc5mainnet, explorer)
- https://docs.stable.qie.digital/ (introduction, how-qusdc-works, qusdc-in-the-qie-ecosystem)
- https://www.mcpbundles.com/skills/qie-mcp-9e05c83ce3 and a direct JSON-RPC probe of https://mcp.qie.digital/mcp
- https://mainnet.qie.digital/api/v2/* and /api (Blockscout), https://rpc1mainnet.qie.digital/ (all raw RPC probes)
- Press for QUSDC address cross-check: https://coingape.com/press-releases/qusdc-goes-live-on-qie-bringing-usdc-functionality-to-a-high-throughput-chain
- https://mcpservers.org/servers/caelum0x/cred402 (search snippet only; page returned 403)
