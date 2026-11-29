# 06 - QIEDEX, QIE Wallet and QIE ID: what is callable on QIE mainnet

Researched 2026-11-20 by the PM, first-hand. Block height at the time of the probes: about 12,031,700 (`eth_blockNumber` returned `0xb796ef`). VERIFIED = observed today by RPC call, explorer API, vendor API or a fork run. DOCUMENTED = stated by the vendor's own documentation page. UNVERIFIED = a gap, with a fallback. No address in this file was taken from memory: every address below was read from a source named next to it.

## Summary

- QIEDEX has a callable, documented, on-chain router. It is a Uniswap V2 Router02 clone at `0x08cd2e72e156D8563B4351eb4065C262A9f553Ef` on chain 1990. QIEDEX's own docs list it as "Router", the same page lists the factory `0x8E23128a5511223bE6c0d64106e2D4508C08398C`, and on chain `router.factory()` and `router.WETH()` match the documented factory and the official WQIE. This closes the open item "router canonical?" from research 01 section 7.2 (the router was only "observed" before).
- QUSDC has one pool with real depth: WQIE/QUSDC at `0x73a3cCF7da7e473ed2e9994aE764f0E30f4e4DFe` (28,614.54 WQIE and 4,570.61 QUSDC, about $9.1k of liquidity, about half of all QUSDC in existence). Six other QUSDC pairs exist and are dust. Direct swap QUSDC to WQIE, one hop, is the only route worth building on.
- Fee model: 0.3 percent (30 bps) of the input goes to liquidity providers, no protocol fee (`factory.feeTo()` is the zero address). VERIFIED by reproducing `getAmountsOut` exactly with the 997/1000 Uniswap V2 formula.
- A real swap works end to end: on an anvil fork of mainnet (shanghai) a holder swapped 0.05 QUSDC for WQIE through `swapExactTokensForTokens` and for native QIE through `swapExactTokensForETH`. The WQIE received equals the QIEDEX API quote to the last wei. Gas: `approve` 46,949, `swapExactTokensForTokens` 98,828, `swapExactTokensForETH` 112,981.
- Not verified: the router's source code. It is not verified on the explorer (`is_verified: false`), so there is no published ABI; the interface below comes from function selectors present in the runtime bytecode plus the successful calls above. The pool is thin (24 h volume about $129, 17 trades): fine for demo-size swaps (cents), not for real size.
- QIE ID resolves on chain today and has two usable interfaces: the QIE MCP server tool `qie_resolve_name` and a direct `eth_call` to the record-store proxy `0x8777d01d509D0eA71FB38F88F79867da558d5018`, function `resolveCurrency(string domain, string currency)`. Both return `0x172083F7f31f82e4B57bA8aCf9822C72BB35b174` for `qie.qie`. QIE Wallet exposes only the standard EIP-1193 provider; there is no separate developer API. A Trust Score API still does not exist.
- Corrections to earlier research: the 0.032436 QUSDC per WQIE quote in research 01 section 3 cannot be reproduced (today the same call returns 0.159245, matching the market price of about $0.16); the QIE MCP tool is named `qie_get_tx_status`, not `qie_get_transaction_status`.

## Findings

### 1. The router (VERIFIED on chain, DOCUMENTED by QIEDEX)

| Fact | Value | Evidence |
|---|---|---|
| Router address | `0x08cd2e72e156D8563B4351eb4065C262A9f553Ef` | QIEDEX docs "QIEDEX Contracts" lists "Router"; the QIEDEX API OpenAPI description lists the same; `eth_getCode` returned 17,917 bytes |
| Factory | `0x8E23128a5511223bE6c0d64106e2D4508C08398C` | same docs page; `cast call <router> "factory()(address)"` returned it |
| WETH (wrapped native) | `0x0087904D95BEe9E5F24dc8852804b547981A9139` (official WQIE) | `cast call <router> "WETH()(address)"` |
| Creation | tx `0xa03c67a0d3d2b0de7bb3f8b2cf52410efde939b3d6e365dbcb4abd359e2ea703`, block 1,084,495, 2025-08-04 05:07 UTC, creator `0x9e121d718c80f99006523B38d556F114F1A072d3` | Blockscout `/api/v2/addresses/<router>` and `/transactions/<tx>` |
| Source on explorer | NOT verified (`is_verified: false`, `abi: []`) | Blockscout `/api/v2/smart-contracts/<router>` |
| Factory `feeTo` / `feeToSetter` | zero address / `0x3187ECa49599e4bE074a56AcB9396aECB9D3Ab1e` | `cast call <factory> "feeTo()(address)"` and `"feeToSetter()(address)"` |
| Pairs in the factory | 36 (`allPairsLength`) | `cast call <factory> "allPairsLength()(uint256)"` |

The QIEDEX docs also say "Anyone can deploy new routers, and they aren't tied to the exchange". A contract that calls a router must therefore pin the router address it trusts; it must never take a router from a caller.

Functions present in the router's runtime bytecode (checked by searching for each 4-byte selector in `eth_getCode`; the full Uniswap V2 Router02 swap and quote surface is there):

| Function | Selector |
|---|---|
| `swapExactTokensForTokens(uint256,uint256,address[],address,uint256)` | `0x38ed1739` |
| `swapTokensForExactTokens(uint256,uint256,address[],address,uint256)` | `0x8803dbee` |
| `swapExactETHForTokens(uint256,address[],address,uint256)` | `0x7ff36ab5` |
| `swapExactTokensForETH(uint256,uint256,address[],address,uint256)` | `0x18cbafe5` |
| `swapTokensForExactETH(uint256,uint256,address[],address,uint256)` | `0x4a25d94a` |
| `swapETHForExactTokens(uint256,address[],address,uint256)` | `0xfb3bdb41` |
| the three `...SupportingFeeOnTransferTokens` swaps | `0x5c11d795`, `0xb6f9de95`, `0x791ac947` |
| `getAmountsOut(uint256,address[])` / `getAmountsIn(uint256,address[])` / `quote(uint256,uint256,uint256)` | `0xd06ca61f` / `0x1f00ca74` / `0xad615dec` |
| `addLiquidity(...)`, `factory()`, `WETH()` | `0xe8e33700`, `0xc45a0155`, `0xad5c4648` |

An `eth_call` of `swapExactTokensForTokens` from a holder without allowance reverted with `TransferHelper::transferFrom: transferFrom failed`, the revert string of Uniswap's `TransferHelper` library. That is consistent with an unmodified Router02, but it is an inference, not a source read.

### 2. Pools and liquidity for QUSDC (VERIFIED)

Scanned all 36 pairs through `allPairs(i)`, `token0()`, `token1()`, `getReserves()` on 2026-11-20:

| Pair | Address | Reserves | Use |
|---|---|---|---|
| WQIE / QUSDC (#24) | `0x73a3cCF7da7e473ed2e9994aE764f0E30f4e4DFe` | 28,614.539588918 WQIE and 4,570.606301 QUSDC (token0 = WQIE, token1 = QUSDC); LP supply 1.124e16 | the only route |
| QUSDC / token `0xF0F1de70...58d5` (#33) | `0x71C3004CCe6eB36B9E9C9523D33BCaC95e7Eb859` | 503.51 QUSDC | unknown token, do not use |
| #25, #27, #28, #29, #31 | see Sources (scan command) | 0.001 to 14.2 QUSDC | dust |

The QIEDEX API reports the same pool at `liquidityUsd` 9,136.03 and says QUSDC has 6 pools and about $5,075 of liquidity in its verified-token view. Protocol-wide (`/summary`): TVL about $26.5k, 24 h volume $129.20, 7 d volume $381.08, 17 trades in 24 h. QUSDC total supply on 2026-11-20 was 9,110.925021 and the pool holds 4,570.61 of it.

Prices: `getAmountsOut(1 WQIE, [WQIE, QUSDC])` returned 159,245 (0.159245 QUSDC); `getAmountsOut(1 QUSDC, [QUSDC, WQIE])` returned 6.240413721792337531 WQIE. The API's `priceUsd` for QIE was 0.1595. API size guidance for QUSDC in: 46.3 QUSDC for 1 percent price impact, 141.8 for 3 percent, 509.4 for 10 percent; a 0.05 QUSDC swap has a price impact of 0.0011 percent.

### 3. Fee model (VERIFIED)

QIEDEX docs, page "Swapping/Trading": "0.3% commission in swap currency for liquidity providers". The API reports `feeBps: 30` per hop. Check by hand: `amountOut = amountIn * 997 * reserveOut / (reserveIn * 1000 + amountIn * 997)` with `amountIn = 1,000,000`, `reserveIn = 4,570,606,301`, `reserveOut = 28,614,539,588,918,300,797,359` gives `6,240,413,721,792,337,531`, equal to the router's `getAmountsOut`. Nothing else is charged (no protocol fee, `feeTo` is zero); gas is about 1 gwei.

### 4. Swap executed on a mainnet fork (VERIFIED)

`anvil --fork-url https://rpc1mainnet.qie.digital --hardfork shanghai --chain-id 1990`, impersonating a real QUSDC holder `0xc3B48AD251aC430a3897Ef593c7Cf7Dfc76E4662` (an EOA with 1.861341 QUSDC; the fork was stopped afterwards):

1. `QUSDC.approve(router, 50000)`: success, 46,949 gas.
2. `router.swapExactTokensForTokens(50000, 0, [QUSDC, WQIE], holder, deadline)`: success, 98,828 gas, WQIE balance rose by 312,085,344,288,148,201 wei (0.312085 WQIE), exactly the API quote `amountOut`; QUSDC fell by 50,000 (0.05).
3. `router.swapExactTokensForETH(50000, 0, [QUSDC, WQIE], holder, deadline)`: success, 112,981 gas; QUSDC fell by another 50,000.

Consequence: a contract that holds the input tokens for the duration of one transaction, approves the router for exactly that amount and calls `swapExactTokensForTokens` with `to = owner` will work. A state override of the allowance in `eth_call` is NOT honoured by the QIE RPC (the override call returned allowance 0), so simulate swaps with a fork or a real approval, not with state overrides.

### 5. QIEDEX public API (VERIFIED, optional enrichment)

Base `https://api.dex.qie.digital`, OpenAPI at `/openapi.json` (v0.2.0). Read-only, no auth, `GET` only, 120 requests per minute per IP and 60 per minute for `/quote` and `/swap`. Useful endpoints: `/quote` (expected out, `minAmountOut` after `slippageBps` default 50, price impact, fee, `routerCheck.matches` against on-chain `getAmountsOut`, size guidance, warnings), `/swap` (the same plus unsigned approval and router transactions; with `simulate=true` it reports "approval needed first" when allowance is zero), `/pairs`, `/tokens`, `/swap/sources` (confirms a single source, `qiedex`, `maxHops: 3`). It refuses more than 10 percent price impact unless `acceptHighImpact=true`. The API never signs.

Use it only to enrich a UI (liquidity in USD, price impact, warnings) behind a short timeout. The product must compute the authoritative quote and `minOut` itself from `router.getAmountsOut` over RPC, so a rate limit or an outage of a third-party API (shared serverless IPs count against the same 60 per minute) cannot break a swap.

### 6. QIE Wallet (DOCUMENTED, standard EIP-1193; not re-tested in a browser today)

Source: `https://docs.qie.digital/qie-wallet-integration-guide-for-websites.md`.
- Detection: EIP-6963 announce with `rdns: "me.qiewallet"`, name "QIE Wallet"; `window.qie` is always set and belongs to QIE Wallet; `window.ethereum` is only set when no other wallet took it. `isMetaMask` is `true`: never branch on it.
- Chain: mainnet 1990 (`0x7C6`), `eth_chainId` returns lowercase hex; `wallet_switchEthereumChain` then `wallet_addEthereumChain` on 4902; legacy ids 5656 and 9731 are obsolete.
- Signing: `personal_sign` recommended; `eth_signTypedData_v4` supported and "the approval popup shows the structured fields"; `eth_sign`, `v1` and `v3` exist but are not recommended.
- Transactions: standard `eth_sendTransaction`; do not hard-code gas prices.
- Events: `accountsChanged` (an empty array means the user removed the site), `chainChanged`, `connect`; there is no `disconnect` event. Unhandled methods such as `eth_call` are forwarded to the active RPC.
- Caveats: non-empty `eth_accounts` does not mean unlocked; injection does not work on `file://`.
- There is no server-side QIE Wallet API. "QIE Wallet" as an integration therefore means the user's wallet as signer and identity plus RPC reads of that address.

Still UNVERIFIED: that the popup renders the Agei `Intent` typed data readably with a custom `verifyingContract` on chain 1990 (spike S-R3-1 and the user's 10-minute manual check). Fallback: an approved action is executed as a direct wallet transaction (`QUSDC.transfer`, or the QIEDEX router swap, prepared by the server and sent by the owner's wallet with `eth_sendTransaction`); the Gate is not involved for that one action and the Execution records `via: "wallet"` (see `contracts.md` section 3, "Fallback if typed data is unusable"). Managed and external agents still sign typed data with local keys, which does not depend on the wallet.

### 7. QIE ID (VERIFIED)

Two interfaces, both read-only:

1. The QIE MCP server `https://mcp.qie.digital/mcp` (no auth; `initialize` answered protocol 2025-06-18, server name `qie-wallet` v0.1.0). Tools from `tools/list` today: `qie_get_balances`, `qie_resolve_name`, `qie_reverse_lookup`, `qie_get_tx_status`, `qie_list_tokens`, `qie_get_network_info`. `qie_resolve_name` takes `{ name, network? }` and returns `structuredContent` with `status`, `name`, `address` (or `null` with a `reason` for an unregistered name, status still `ok`), `registry`, `record`, `contract`. Real results on 2026-11-20: `qie.qie` is `0x172083F7f31f82e4B57bA8aCf9822C72BB35b174`, `test.qie` is `0x2220541bC5506E01be95bdc82297Fbf061df132A`, both with `registry: "wallet"`, `record: "qie"`, `contract: 0x8777...5018`; `alice.qie` and `qieid.qie` returned `address: null`. Free QIE IDs last 5 years (from the server's own `reason` text). The server declines price and yield questions and states it holds no keys.
2. Direct on-chain read. The record store is an EIP-1967 proxy `0x8777d01d509D0eA71FB38F88F79867da558d5018` (verified on the explorer, implementation `PaymentMetadata` at `0x9d0078468DAf5A62cea521f2C498E71379B997cD`, also verified, owner-upgradeable). `cast call 0x8777...5018 "resolveCurrency(string,string)(address)" "qie.qie" "qie"` returns `0x172083F7f31f82e4B57bA8aCf9822C72BB35b174`. The domain argument must include the `.qie` suffix (`"qie"` reverts `Metadata:domain expired`). The MCP checks "free QIE IDs first, then paid", so a paid-store contract also exists; its address was not located, which is why the MCP route is the primary interface and the direct read is a fallback that only covers the free store.

Paid versus free: press material says paid IDs from $5 or $15 (conflicting, company-stated); not needed for the product. Trust Score: still no API; a "Trust Scores 2.0" is reported on a December 2026 roadmap in a Cryptopolitan article (seen as a search-result snippet, not read in full, company-stated). The product must keep Trust Score as a disabled "not available on QIE yet" option and never show a number.

### 8. Hackathon page, re-read 2026-11-20 (VERIFIED)

`https://hackathon.qie.digital/`: the FAQ lists six questions, among them "Can AI-assisted development be used?", but no answers are rendered, so the question stays open (the page points to Telegram and info@qie.digital). Deliverables listed: GitHub repository, live demo URL, deployed contract address, track, and "verify the contract source on the explorer so judges can inspect it" (a requirement not in the earlier research: verification is part of the submission). Judging criteria unchanged; bonus for integrating several of QIE Wallet, QIE stable coin, QIE ID, QIEDEX, Oracles. The development period stated is 1 Aug to 30 Nov 2026.

### 9. Fallbacks, ranked

| If this fails | Fallback |
|---|---|
| The Gate's swap template is not reviewed and green on the fork by 2026-11-22 | Deploy the Gate without the swap template; QIEDEX swap becomes a wallet-signed transaction proposed through the approval queue: the agent proposes (pending), the owner sends `approve` and `swapExactTokensForTokens` from the QIE Wallet in Monitor. Still real on mainnet; not autonomous |
| The QIEDEX API is down or rate limited | Quote from `router.getAmountsOut` over RPC (the primary path anyway); drop price impact and USD enrichment |
| QIE MCP server is down | Direct `resolveCurrency` read on the proxy (free store only) |
| Typed data unusable in QIE Wallet | `contracts.md` section 3 fallback |
| WQIE is unwanted as the swap output | `swapExactTokensForETH` exists on the router; the Gate would need to accept native QIE for an EOA recipient (P2, not designed) |

## Recommendations

1. Build the QIEDEX integration on the documented router and the single WQIE/QUSDC pair; hard-code the router and WQIE in the Gate's constructor arguments and in `@agei/chain` constants; never accept a router or a token path from a caller. Direct two-token path only: `[QUSDC, assetOut]`.
2. Quote on chain (`getAmountsOut`), compute `minOut` from the Gate's maximum slippage (default 50 bps, never above 500 bps in the UI), and treat the API as optional enrichment.
3. Warn in the UI when the quote's price impact exceeds 1 percent or when the amount exceeds the size-guidance limit; with per-call caps of cents this never fires in the demo, but it is the honest behaviour for a thin pool.
4. Use the QIE MCP server for the QIE ID node and the direct proxy read as fallback; show "not registered" for `address: null`; never show a Trust Score number.
5. Treat QIE Wallet as signer plus identity (EIP-6963, EIP-1193). Run the typed-data spike on day 1.
6. Run one real mainnet swap of at most 0.05 QUSDC on the day the Gate is deployed, to record the transaction in the trail.

## Implications per role

- Contracts and Chain (R1): the Gate takes `router` as an immutable constructor argument (`0x08cd...53ef` on mainnet); implement the swap template with `swapExactTokensForTokens` and `to = owner`; test it on the mainnet fork against the real router and the real pool (the swap numbers above are the oracle: 0.05 QUSDC in gives 0.312085344288148201 WQIE out at the time of writing, so assert against a live `getAmountsOut`, not a constant); gas budget for `execute` of a swap is about 100k for the router plus the Gate's own overhead. The router's source is not verified: say so in `contracts/README.md` and in the threat model. `@agei/chain` exports `DEX` constants (router, factory, pair), `quoteSwap` (on chain) and `resolveQieId` (proxy read).
- Platform backend (R2): `dex` port = on-chain quote plus optional API enrichment with a 2 s timeout; `qie_id` adapter = QIE MCP client first, proxy read second; the QIE MCP is a 2025-06-18 server, so use `@modelcontextprotocol/client` 2.4.0 and confirm it negotiates down (spike S-R2-6 stays). Respect the 60 per minute `/quote` limit with a per-instance cache of a few seconds.
- Frontend (R3): QIEDEX connect needs no on-chain step; show the quote, fee (0.30 percent), minimum received and price impact before any swap approval; the swap output asset is WQIE and the UI says so ("wrapped QIE, 1:1 with QIE"); QIE ID shows "not registered" for null.
- QA and submission (R4): the judging map may claim QIEDEX only after a mainnet swap transaction exists; QIE ID only after the node runs against mainnet; add the router-is-unverified caveat to the README honest-limits section; record the `qie_get_tx_status` name.
- PM: the submission checklist now includes "contract source verified on the explorer".

## Assumptions and open questions

1. Router source unverified (selectors and behaviour only). Mitigation: the Gate pins the router, approves it only the exact input amount, resets the approval to zero, asserts the Gate's token balance returns to its starting value, and the per-call cap bounds any loss.
2. The pool's depth can change before 2026-11-30 (a liquidity provider could withdraw). The swap node re-quotes on chain at execution time and the Gate enforces `minOut`; a drained pool makes swaps fail with a typed error, which the demo rehearsal must catch on 2026-11-28.
3. QIE ID's paid-store contract address is unknown; the direct fallback covers free IDs only. The proxies are upgradeable by QIE; treat resolution as a read of QIE's own registry.
4. The semantics of the `currency` key `"qie"` in `resolveCurrency` (what other keys exist, for example other chains) was observed, not documented.
5. The QUSDC pair scan used `getReserves()` at one block; reserves move with every trade.
6. QIE Wallet typed-data rendering is still untested (user check).
7. Whether the hackathon organisers accept AI-assisted development is unanswered by the page.

## Sources

All read on 2026-11-20 unless stated.
- QIEDEX docs: `https://qiedex.qie.digital/llms.txt`, `https://qiedex.qie.digital/qiedex-contracts.md` (router, factory, WQIE), `https://qiedex.qie.digital/features/swapping-trading.md` (0.3 percent fee), `https://qiedex.qie.digital/features/qiedex-api.md`
- QIEDEX API: `https://api.dex.qie.digital/openapi.json`, `/health`, `/summary`, `/quote`, `/swap`, `/swap/sources`, `/swap/tokens`, `/pairs/0x73a3cCF7da7e473ed2e9994aE764f0E30f4e4DFe`
- QIE mainnet RPC `https://rpc1mainnet.qie.digital` (read-only `eth_call`, `eth_getCode`; commands used: `cast call <router> "factory()(address)"`, `"WETH()(address)"`, `getAmountsOut(uint256,address[])`; `cast call <factory> "allPairsLength()(uint256)"`, `"allPairs(uint256)(address)"`, `"getPair(address,address)(address)"`, `"feeTo()(address)"`; `cast call <pair> "getReserves()(uint112,uint112,uint32)"`)
- Fork run: `anvil --fork-url https://rpc1mainnet.qie.digital --hardfork shanghai --chain-id 1990 --port 8599`, `anvil_impersonateAccount`, `cast send` of `approve`, `swapExactTokensForTokens`, `swapExactTokensForETH` (the fork was stopped afterwards)
- Blockscout: `https://mainnet.qie.digital/api/v2/smart-contracts/0x08cd2e72e156d8563b4351eb4065c262a9f553ef`, `/api/v2/addresses/<router>`, `/api/v2/transactions/0xa03c67a0d3d2b0de7bb3f8b2cf52410efde939b3d6e365dbcb4abd359e2ea703`, `/api/v2/tokens/0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5/holders`, `/api/v2/smart-contracts/0x8777d01d509D0eA71FB38F88F79867da558d5018` and `.../0x9d0078468DAf5A62cea521f2C498E71379B997cD`
- QIE MCP server: `https://mcp.qie.digital/mcp` (`initialize`, `tools/list`, `tools/call` of `qie_resolve_name`)
- QIE Wallet guide: `https://docs.qie.digital/qie-wallet-integration-guide-for-websites.md`; docs index `https://docs.qie.digital/llms.txt`
- Hackathon: `https://hackathon.qie.digital/`
- QIE ID press and roadmap (company-stated, secondary): `https://cryptoslate.com/press-releases/qie-blockchain-unveils-qie-id-qie-pass-the-identity-layer-of-web3/`, `https://www.cryptopolitan.com/qie-blockchain-is-entering-a-new-era-the-roadmap-that-could-transform-digital-identity-payments-and-ai/` (search-result snippets only)
