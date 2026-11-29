# contracts.md - everything that crosses a role boundary (Agei)

Owner of this file: the PM. Version: v1.2 (2026-11-20; v1.2 adds section 2a, the testnet-first profile and the switch checklist, tagged `[Testnet v1.2]`)
Version before: v1.1 (2026-11-20), v1 adapted to the UI as built in the frontend phase (the UI leads, the backend follows). Every change since v1 is tagged `[UI v1.1]` and listed in "Changelog v1.1" at the end of this file. v1 replaced v0 (QIE Agent Studio). Roles build against this file, not against each other's code. If you need a change, do not diverge: stop, describe the change in your report, and the PM updates this file and tells every consumer. The Gate ABI in section 3 freezes when R1's tests are green and R4 has said GO (target end of 2026-11-22); after that every change goes through the PM.

Scope tags: P0 = on the demo path, P1 = credibility, P2 = only if time remains. Product intent: `docs/PRD.md`. Evidence for chain facts: `docs/research/01..06`.

## 1. Repository layout and path ownership (canonical)

The repository has been `git init`-ed (2026-11-20, user's decision) on branch `main` with no commit and nothing staged. Nobody runs `git add`, `git commit`, `git push` or any destructive git command; the user commits. `.gitignore` covers dependencies, build output, `.env*`, `.scratch/` and Foundry output; `_archive/` is kept (not ignored).

```
/                                   R2  root workspace files (package.json, pnpm-workspace.yaml, pnpm-lock.yaml,
                                        tsconfig.base.json, eslint.config.mjs, vitest config, .gitignore, .nvmrc, .env.example)
                                        (these already exist from the UI phase; R2 extends them)
README.md, LICENSE, .github/**      R4
docs/PRD.md, docs/research/0[1-6]*, docs/handoffs/**, docs/ui-flow.md   PM (read-only for roles)
docs/research/spikes/r<N>-*.md      the role N that wrote it
docs/reports/r<N>-*.md              the role N that wrote it (milestone reports; the old UI-phase reports ui-*.md stay)
docs/architecture.md, docs/threat-model.md, docs/submission/**, docs/runbooks/**, docs/review/**   R4
contracts/**                        R1  (Foundry project)
  contracts/test/adversarial/**     R4  (independent adversarial tests, carve-out)
  contracts/RUNBOOK.md              R1  (mainnet deploy runbook for the user)
packages/chain/**                   R1  (viem layer: chain, tokens, Gate ABI, intents, reads, tx builders, DEX and QIE ID reads)
packages/shared/**                  R2  (zod schemas, DTOs, error codes, x402 codec, integration and component catalog)
packages/server/**                  R2  (db, migrations, auth, repos, engine, integration adapters, executor, approvals,
                                         facilitator, publish, MCP glue, history)
apps/web/src/app/api/**             R2  (thin route handlers; they only call @agei/server)
apps/web/**  (everything else)      R3  (pages, components, styles, fonts, public, mocks, next.config.ts, apps/web/package.json)
examples/agent-cli/**               R4
scripts/e2e/**                      R4
_archive/**                         nobody  the UI phase's reference files, moved here 2026-11-20 (`_archive/index.html` and
                                        `_archive/assets/**` style reference, `_archive/QIE_Agent_Studio_PRD (1).md` the old PRD,
                                        `_archive/obsolete-tests/**` and `_archive/dead/**` code the UI phase retired). The user
                                        decides what leaves the public repo; no role reads from it at build time
```

Rules that keep parallel work safe:
- Every path has exactly one owner. A path not listed belongs to nobody: ask the PM.
- `apps/web/src/lib/contracts/**` (the UI phase's local copy of the types) belongs to R3 until R2-M0 publishes `@agei/shared`; the day it lands, R3 replaces every file there with a re-export from `@agei/shared` keeping the same export names (so imports of `@/lib/contracts` do not change) and deletes the duplicated logic.
- Dependencies: a role edits only the `package.json` it owns and adds only dependencies from section 12. The lockfile is generated. One `pnpm` install at a time (`pgrep -x pnpm` first).
- Dependency direction: `shared` (zod only) depends on nothing internal; `chain` (viem) depends on `shared` for the network profile only [Testnet v1.2]; `server` depends on `shared` and `chain`; `apps/web` and `examples/agent-cli` depend on `shared` and `chain` (and `apps/web` imports the catalog from `@agei/shared`). The engine inside `server` never imports viem, `node:dns` or `fetch` directly: all I/O is a Port.
- Package names: `@agei/chain`, `@agei/shared`, `@agei/server`, `@agei/web`, `@agei/agent-cli`, `contracts` (Foundry, with a minimal `package.json` for scripts only). [UI v1.1] The rename of `@qie/web` to `@agei/web` (and the root `qie-agent-studio` to `agei`) is NOT done yet: the user decided it is a separate later step. Until then the dev command stays `pnpm --filter @qie/web dev -p 3100` and every root script uses a path filter (`--filter ./apps/web`) so the rename is mechanical. New packages are born as `@agei/*`.
- Internal CSS and component prefixes (`qas-`, `ln-`) stay as they are; only user-visible strings, env names, storage keys and package names are renamed.

## 2. Network and token constants (VERIFIED, 2026-11-19 in research 01 and 2026-11-20 in research 06)

| Item | Value |
|---|---|
| Chain | QIE mainnet, id 1990 (0x7C6), native QIE 18 decimals, CAIP-2 `eip155:1990` |
| RPC list (failover in this order) | https://rpc1mainnet.qie.digital/ .. https://rpc5mainnet.qie.digital/ |
| Explorer | https://mainnet.qie.digital (Blockscout 7.0.2, `/api` and `/api/v2`); tx link `https://mainnet.qie.digital/tx/<hash>` |
| EVM | Shanghai. No MCOPY (0x5e), no TLOAD/TSTORE. Compile `evm_version = "shanghai"`, solc 0.8.24 |
| Absent | `eth_createAccessList`, Multicall3, Permit2, CREATE2 factory, ERC-4337; `eth_call` state overrides are ignored by the RPC. Batch reads with `Promise.all` |
| Block time / confirmations | about 3.6 s; use 1 confirmation |
| QUSDC | `0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5`, 6 decimals, plain `approve` + `transferFrom`, no permit, no EIP-3009 |
| WQIE (official) | `0x0087904D95BEe9E5F24dc8852804b547981A9139`, 18 decimals |
| WQIE LOOKALIKE, never accept or list | `0x883E3098eF144f91818037936a722b8bd448074b` |
| QIEDEX router (DOCUMENTED and VERIFIED) | `0x08cd2e72e156D8563B4351eb4065C262A9f553Ef` (Uniswap V2 Router02 surface; source NOT verified on the explorer) |
| QIEDEX factory | `0x8E23128a5511223bE6c0d64106e2D4508C08398C` (`feeTo` is zero; swap fee 0.3 percent to LPs) |
| QUSDC route | one hop `[QUSDC, WQIE]` through pair `0x73a3cCF7da7e473ed2e9994aE764f0E30f4e4DFe` (about $9.1k liquidity). No other QUSDC pair has depth |
| QIEDEX API (optional enrichment) | `https://api.dex.qie.digital` (`/quote`, 60 per minute per IP); never the authoritative quote |
| QIE ID record store (proxy) | `0x8777d01d509D0eA71FB38F88F79867da558d5018`, `resolveCurrency(string domain, string currency) returns (address)`; call `("name.qie", "qie")`; covers free IDs only |
| QIE MCP server | `https://mcp.qie.digital/mcp` (read-only, no auth; tools `qie_get_balances`, `qie_resolve_name`, `qie_reverse_lookup`, `qie_get_tx_status`, `qie_list_tokens`, `qie_get_network_info`) |
| Anvil fork | `anvil --fork-url https://rpc1mainnet.qie.digital --hardfork shanghai --chain-id 1990` (default hardfork fails with "Excess blob gas not set"); in forge tests also pass `--evm-version shanghai` |

## 2a. Network profiles: TESTNET FIRST, mainnet by configuration only [Testnet v1.2, 2026-11-20]

The user decided on 2026-11-20 that the backend and contract phase runs on the official QIE **testnet** first (not on a mainnet fork, not on mainnet). Section 2 above stays the MAINNET profile. Everything below was read from the network on 2026-11-20 (commands: `eth_chainId`, `eth_getCode`, `eth_getBlockByNumber` against the RPCs; Blockscout `/api/v2` on the testnet explorer; the faucet page).

| Item | Testnet value | Source |
|---|---|---|
| Chain id | 1983 (0x7bf), CAIP-2 `eip155:1983`, native QIE (test) 18 decimals | docs.qie.digital "4. Access Mainnet or Testnet" (https://docs.qie.digital/getting-started-with-qie-blockchain/4.-access-mainnet-or-testnet.md); `eth_chainId` on rpc2testnet returned `0x7bf`, 2026-11-20 |
| RPC list | https://rpc1testnet.qie.digital .. https://rpc6testnet.qie.digital. From this machine on 2026-11-20 only rpc2, rpc4 and rpc5 answered; rpc1, rpc3 and rpc6 timed out. The transport MUST fail over, with 8 s timeouts | same page; own probe |
| Explorer | https://testnet.qie.digital (Blockscout; `/api/v2` answers); tx link `https://testnet.qie.digital/tx/<hash>` | same page; own probe |
| Faucet | https://www.qie.digital/faucet: 2 test QIE per wallet per 24 h. The page posts `{address, website: ""}` to `/api/faucet` (the `website` field is an anti-bot honeypot and stays empty); no captcha, login or email is shown | faucet page and its script, read 2026-11-20 |
| Gas | tiny: `eth_gasPrice` 7 wei, explorer "average 0.01 gwei". A full deployment costs far less than 0.01 QIE | own probe |
| Block production | measured by R1-M1: about 4.5 s per block while transactions flow (one tx per block), about 32 s submit-to-inclusion for a single probe tx, and idle stalls of tens of minutes. Irregular: on 2026-11-20 the latest block was about 33 minutes old and the explorer reports an average block time of 524,808 ms. Do NOT assume 3.6 s. Use confirmation timeouts of 90 s, intent validity windows of at least 600 s, and `settlement_pending` plus reconciliation | own probe (to be re-measured by the smoke script) |
| EVM (RESOLVED by R1-M1, 2026-11-20: testnet runs SHANGHAI; a PUSH0 contract deployed and ran, MCOPY failed with `invalid opcode 0x5e`; one build, `evm_version = shanghai`, optimizer runs 200, for both networks) | Block headers carry no `withdrawalsRoot`, so Shanghai is NOT confirmed. Spike S-R1-T1: deploy a contract that uses PUSH0 on testnet. If it fails, compile with `evm_version = "paris"` (valid on mainnet too); one build for both networks is preferred | own probe |
| QUSDC `0x3F43...5DA5`, WQIE `0x0087...9139`, QIEDEX router `0x08cd...53Ef`, factory `0x8E23...398C`, pair `0x73a3...4DFe`, QIE ID proxy `0x8777...5018` | NOT PRESENT on testnet (`eth_getCode` returns `0x` for each) | own probe |
| Other tokens on the testnet explorer | Third-party tokens named "Test QUSDC" (`0x850E073f0E7536A03fE22DB0CFBeA08e6DB3e18f`), "Mock QUSDC" (`0x1850d2a31CB8669Ba757159B638DE19Af532ba5e`) and several "Wrapped QIE" were deployed by unknown parties. They are NOT official and are never used or listed by Agei | testnet explorer token list, 2026-11-20 |
| QIEDEX on testnet | no official router or factory found (explorer search, `eth_getCode` at the mainnet addresses) | own probe; ask the QIE team if an official testnet DEX exists (open question) |
| QIE ID, QIE MCP | QIE ID is not deployed on testnet (research 01). The QIE MCP server (`https://mcp.qie.digital/mcp`) is a read-only mainnet service; on the testnet profile the `qie_id` node (P1) may read it and must label the result "mainnet name record" | research 01 and 06 |

Our own testnet equivalents (deployed by R1, addresses recorded in `packages/chain/src/deployments/testnet.ts`, generated by the deploy script, never hand-edited):
- `TestQUSDC`: 6 decimals, name "Test QUSDC (Agei)", plain ERC-20 `approve`/`transferFrom` like the real one (no permit, no EIP-3009), plus `mintTest(address to, uint256 amount)` open to anyone (testnet only, per-call cap 10,000 QUSDC) so any wallet can self-fund.
- `TestWQIE`: WETH9 semantics (`deposit`, `withdraw`, `receive`), 18 decimals, name "Wrapped QIE (Agei test)", plus `mintTest` (per-call cap 1,000,000 WQIE) so the pool can be seeded at mainnet scale.
- A minimal Uniswap V2 set written in Solidity 0.8.24 under `contracts/src/testnet/`: `TestV2Factory` (`createPair`, `getPair`), `TestV2Pair` (reserves, `mint`, `swap`, 0.3 percent fee, constant product, `getReserves`, `token0`, `token1`), `TestV2Router` with exactly the Router02 surface the Gate and the quote use: `factory()`, `WETH()`, `getAmountsOut`, `getAmountsIn`, `swapExactTokensForTokens`, `addLiquidity`, `quote`. No fee switch, no init-code-hash dependency (the router uses `factory.getPair`). The deploy script seeds the QUSDC/WQIE pool with the SAME reserves as the mock and the verified mainnet pool (28,614.54 WQIE : 4,570.61 QUSDC) so quotes, price impact and the "thin liquidity" flag behave as in the UI.
- Why not the stock Uniswap V2 bytecode: it needs solc 0.5.16 and 0.6.6, and Router02 hardcodes the pair init-code hash. The Gate calls only the Router02 surface above, so a faithful 0.8.24 implementation tests the same code path. Differences from the real QIEDEX router (unverified source) are listed in `contracts/README.md`.

Profile model (one code base, one switch). The profile table is PURE DATA and lives in `@agei/shared` (`packages/shared/src/network/`, owner R2), because the UI, the server and the CLI all need it and `@agei/shared` is the one leaf every package already imports. `@agei/chain` depends on `@agei/shared` for it (the dependency-direction rule of section 1 gets exactly this exception) and re-exports `NETWORK_PROFILES`, `getProfile()` and `explorerTxUrl`. The one generated file `packages/shared/src/network/deployments.ts` (`{ testnet: DeploymentRecord | null; mainnet: DeploymentRecord | null }`, with `DeploymentRecord = { chainId; gate; router; factory; pair; qusdc; wqie; deployTxHash; deployBlock; deployedAt }`) is owned by R1 and written by the deploy script (PM waiver); R2 creates it empty (`null` records) in R2-M0 and never edits it afterwards. The type:

```ts
type NetworkProfile = {
  name: "testnet" | "mainnet";
  chainId: number;
  caip2: `eip155:${number}`;
  nativeSymbol: string;
  rpcUrls: string[];
  explorerUrl: string;
  tokens: { QUSDC: Address; WQIE: Address };
  tokenDenylist: Address[];
  dex: { router: Address; factory: Address };
  gate: Address | null;
  qieId: { proxy: Address | null; mcpUrl: string | null; note: string };
  confirmationTimeoutMs: number;
};
```
As built (R2-M0): `getProfile()` returns `NetworkProfile & { isReady: boolean; missing: string[]; deployment: DeploymentRecord | null }`; `DeploymentRecord.deployBlock` is a `number`; `@agei/shared` depends on `viem` (ABI and typed-data helpers) and exposes the subpath `@agei/shared/network`; if `QIE_NETWORK` and `NEXT_PUBLIC_QIE_NETWORK` disagree the server variable wins. Selection: `QIE_NETWORK` (server) and `NEXT_PUBLIC_QIE_NETWORK` (client), values `testnet` (default in this phase) or `mainnet`; both must agree. Per-field overrides for forks and rehearsals: `QIE_RPC_URLS`, `QUSDC_ADDRESS`, `WQIE_ADDRESS`, `DEX_ROUTER_ADDRESS`, `DEX_FACTORY_ADDRESS`, `GATE_ADDRESS`, `QIE_CHAIN_ID`. Rules: no chain id, address, URL or explorer link is hard-coded outside the profile table (the existing `1990` literals in `apps/web/src/lib/contracts/constants.ts` become `getProfile()` reads in `@agei/shared`); the EIP-712 domain, the x402 `network` string (`eip155:<chainId>`), the explorer links, the wallet network switch and the "wrong network" banner all derive from the active profile; the Gate's constructor takes the router, so a mainnet Gate is the same bytecode with the QIEDEX router argument.

Testnet-to-mainnet switch checklist (config only, no code change; the mainnet deploy is signed by the user later and is NOT part of this phase):
1. Set `QIE_NETWORK=mainnet` and `NEXT_PUBLIC_QIE_NETWORK=mainnet` (Vercel and local env).
2. Deploy `AgeiGate` on 1990 with the QIEDEX router `0x08cd2e72e156D8563B4351eb4065C262A9f553Ef` as the constructor argument following `contracts/RUNBOOK.md` (user signs, Foundry keystore, never a key in a file); record the result in `packages/chain/src/deployments/mainnet.ts`; verify the source on https://mainnet.qie.digital.
3. Fund a NEW relayer on mainnet (about 2 QIE) and set `RELAYER_PRIVATE_KEY` in Vercel only; never reuse the testnet keys.
4. Rotate `MASTER_KEY` and `SESSION_SECRET` for production (managed delegate addresses are derived from `MASTER_KEY`: a new key means new delegate addresses, so agents are recreated, not migrated).
5. Run the read-only mainnet smoke (code present, `DOMAIN_SEPARATOR`, `ROUTER()`, bytecode hash) and then the same `scripts/e2e` smoke with cents of real QUSDC.
6. Re-check the pool depth and the router behaviour on mainnet (the testnet router is our own implementation); run R4's adversarial tests on a mainnet fork before the broadcast.
7. Remove the testnet-only affordances from the production build: the `mintTest` faucet links in the UI, the "Testnet" badge logic (driven by the profile, so it disappears by itself), the testnet deployment record stays in the repository as history.
8. Update the README, the demo script and the submission pack to the mainnet addresses and links.

## 3. AgeiGate ABI v1 (authoritative until R1 requests a change)

Evolved from `QieAgentGate` v0. Non-upgradeable, no owner, no admin, no pause, no fee. Custody: none. The owner's QUSDC stays in the owner's wallet; the owner's ERC-20 allowance to the Gate is the hard ceiling. The Gate executes only two templates, `Transfer` and `Swap`, and never an arbitrary call. One router is pinned in the constructor (the QIEDEX router on mainnet). Classic storage reentrancy guard, OpenZeppelin 5.1.0 `EIP712`, `ECDSA`, `SafeERC20`. Source is verified on the explorer (hackathon deliverable).

```solidity
interface IAgeiGate {
    struct Grant {
        bool active;
        uint48 expiresAt;            // 0 = never expires
        uint128 perTxLimit;          // atomic units of the grant's token; applies to Intent.amount of either template
        uint128 periodLimit;         // atomic units per window
        uint32 periodSeconds;        // window length, > 0 when active
        uint8 templates;             // bit 0 = Transfer, bit 1 = Swap; 1..3 when active
        bool recipientAllowlistOn;   // Transfer: recipient must be allowed when true
        uint16 maxSlippageBps;       // Swap: minOut >= routerQuote * (10000 - maxSlippageBps) / 10000; <= 1000
    }

    struct Intent {
        address owner;               // wallet whose tokens move
        address agent;               // signer; equals owner for an owner-approved one-off
        uint8 kind;                  // 0 = Transfer, 1 = Swap
        address token;               // token spent (Transfer: token sent; Swap: tokenIn)
        address recipient;           // Transfer only; zero for Swap
        address assetOut;            // Swap only; zero for Transfer
        uint256 amount;              // Transfer amount, or Swap amountIn
        uint256 minOut;              // Swap only; zero for Transfer
        bytes32 resourceId;          // joins the chain to an Execution (and to an x402 challenge)
        bytes32 nonce;               // chosen by the signer, single use per owner
        uint48 validAfter;
        uint48 validBefore;
    }

    function setGrant(address agent, address token, Grant calldata grant, address[] calldata recipients, address[] calldata assetsOut) external;
    function revokeGrant(address agent, address token) external;
    function revokeAll(address agent) external;
    function setRecipient(address agent, address recipient, bool allowed) external;
    function setAssetOut(address agent, address asset, bool allowed) external;
    function execute(Intent calldata intent, bytes calldata signature) external returns (uint256 amountOut);

    function grantOf(address owner, address agent, address token) external view returns (Grant memory);
    function spentOf(address owner, address agent, address token) external view returns (uint64 windowStart, uint128 amount);
    function remainingInWindow(address owner, address agent, address token) external view returns (uint256 remaining, uint64 windowEndsAt);
    function isRecipientAllowed(address owner, address agent, address recipient) external view returns (bool);
    function isAssetOutAllowed(address owner, address agent, address asset) external view returns (bool);
    function isNonceUsed(address owner, bytes32 nonce) external view returns (bool);
    function ROUTER() external view returns (address);
    function DOMAIN_SEPARATOR() external view returns (bytes32);

    event GrantSet(address indexed owner, address indexed agent, address indexed token, bool active, uint48 expiresAt, uint128 perTxLimit, uint128 periodLimit, uint32 periodSeconds, uint8 templates, bool recipientAllowlistOn, uint16 maxSlippageBps);
    event GrantRevoked(address indexed owner, address indexed agent, address indexed token);
    event AllRevoked(address indexed owner, address indexed agent);
    event RecipientSet(address indexed owner, address indexed agent, address indexed recipient, bool allowed);
    event AssetOutSet(address indexed owner, address indexed agent, address indexed asset, bool allowed);
    event Executed(address indexed owner, address indexed agent, address indexed token, uint8 kind, address recipient, address assetOut, uint256 amount, uint256 amountOut, bytes32 resourceId, bytes32 nonce);

    error InvalidSignature();
    error IntentNotYetValid();
    error IntentExpired();
    error NonceUsed();
    error ZeroAmount();
    error InvalidIntent();           // kind unknown, or a field that must be zero for this kind is not
    error GrantInactive();           // no grant, revoked, or revokeAll
    error GrantExpired();
    error TemplateNotAllowed();
    error PerTxLimitExceeded();
    error PeriodLimitExceeded();
    error RecipientNotAllowed();
    error AssetNotAllowed();
    error SlippageTooHigh();
    error SwapFailed();              // proceeds below minOut, or the Gate would be left holding tokens
    error InvalidGrant();            // periodSeconds 0, templates 0 or above 3, maxSlippageBps above 1000, lists longer than 16
    error Reentrancy();
}
```

EIP-712: domain `{ name: "AgeiGate", version: "1", chainId: 1990, verifyingContract: <Gate> }`. Primary type string, exactly:
`Intent(address owner,address agent,uint8 kind,address token,address recipient,address assetOut,uint256 amount,uint256 minOut,bytes32 resourceId,bytes32 nonce,uint48 validAfter,uint48 validBefore)`.

Semantics of `execute` (R1 may refine internals; the ABI changes only through the PM):
1. The signature must recover (EOA only, no EIP-1271, high-s rejected by OZ `ECDSA`) to `intent.agent`; the validity window and the nonce (per owner) are checked; `amount > 0`; field hygiene (Transfer: `recipient != 0`, `assetOut == 0`, `minOut == 0`; Swap: `assetOut != 0`, `assetOut != token`, `recipient == 0`).
2. If `agent == owner` the signer is the owner approving this exact one-off: no grant is read, no cap, allowlist or window applies; the owner's allowance is the only ceiling. This is how an approval from the queue executes.
3. Otherwise the grant for `(owner, agent, token)` must be active (and not wiped by `revokeAll`), unexpired, include the template, `amount <= perTxLimit`, and window-adjusted spent plus `amount <= periodLimit`. Transfer with `recipientAllowlistOn` needs `isRecipientAllowed`. Swap needs `isAssetOutAllowed(assetOut)` and the slippage rule: the Gate reads `ROUTER.getAmountsOut(amount, [token, assetOut])` in the same transaction and requires `minOut >= quote * (10000 - maxSlippageBps) / 10000`. The window starts at the first spend after the previous window ended; `remainingInWindow` returns the full `periodLimit` when no window is open. Spent is counted in `amount` for both templates.
4. Effects. Transfer: `SafeERC20.safeTransferFrom(owner, recipient, amount)`. Swap: pull `amount` from the owner to the Gate, `forceApprove(ROUTER, amount)`, call `swapExactTokensForTokens(amount, minOut, [token, assetOut], owner, block.timestamp)` (the proceeds go straight to the owner and only to the owner), reset the approval to 0, require the owner's `assetOut` balance rose by at least `minOut` and that the Gate's balance of `token` equals what it was before the pull (no residue); return `amountOut`. Emit `Executed`.
5. `setGrant(..., recipients, assetsOut)` configures the grant and adds the listed addresses to the two allowlists in one transaction (lists of at most 16); removal is `setRecipient` and `setAssetOut` with `false`. `revokeGrant` ends one token; `revokeAll` ends every token for one agent. Revocation by the owner never needs any other party.
6. No `selfdestruct`, no `delegatecall`, no arbitrary external call except the pinned router and the ERC-20 calls above, no inline assembly unless justified in `contracts/README.md`.

Mapping from Gate error to typed error code (section 7): `InvalidSignature`->`invalid_signature`, `IntentNotYetValid`->`intent_not_yet_valid`, `IntentExpired`->`intent_expired`, `NonceUsed`->`replayed_nonce`, `GrantInactive`->`policy_revoked`, `GrantExpired`->`policy_expired`, `TemplateNotAllowed`->`template_not_allowed`, `PerTxLimitExceeded`->`over_limit_per_tx`, `PeriodLimitExceeded`->`over_limit_period`, `RecipientNotAllowed`->`payee_not_allowed`, `AssetNotAllowed`->`asset_not_allowed`, `SlippageTooHigh`->`slippage_too_high`, `SwapFailed`->`swap_failed`, `InvalidGrant`->`invalid_policy`, `InvalidIntent`->`validation_failed`. ERC-20 failures: allowance too low -> `no_allowance`, balance too low -> `insufficient_balance` (R1's `decodeGateError` and `simulateExecute` distinguish them by pre-reading allowance and balance). Error code names `policy_*` and `payee_not_allowed` are kept for stability; user-facing copy says "permission" and "recipient".

Deployment record: `packages/chain/src/deployment.ts` exports `{ chainId: 1990, address: Address, router: Address, deployTxHash: Hex, deployBlock: bigint, deployedAt: string }` and `isDeployed`. Until the user deploys it holds a marked placeholder (`// TEMPORARY — placeholder Gate address until the mainnet deploy; delete with the real deployment record`) and `isDeployed: false`; consumers handle both.

Fallback if typed data is unusable in the QIE Wallet (spike S-R3-1 fails): approved actions execute as a direct wallet transaction prepared by the server (`QUSDC.transfer`, or `approve` plus the router swap) and sent by the owner's wallet; the Gate is not involved for that action; the Execution records `via: "wallet"`. Managed delegates and external agents sign typed data with local keys and are unaffected.

Fallback if the swap template is not green and reviewed by 2026-11-22 (decision in 00-plan.md section 8): deploy the Gate with the Transfer template only (the `Swap` kind reverts `InvalidIntent`, `templates` bit 1 rejected by `setGrant`), and the QIEDEX swap becomes a wallet-signed proposal through the approval queue (`via: "wallet"`).

## 4. Action templates, the executor and the approval queue

Template model. A fund-moving node asks the executor for one `ExecutionSpec`:

```ts
type TemplateKind = "transfer" | "swap";
type ExecutionSpec =
  | { template: "transfer"; token: Address; recipient: Address; amountAtomic: bigint }
  | { template: "swap"; token: Address; assetOut: Address; amountInAtomic: bigint; minOutAtomic: bigint };
type ExecutorResult =
  | { status: "executed"; transaction: Hex; amountOutAtomic?: bigint; via: "gate" | "wallet" }
  | { status: "pending_approval"; approvalId: string; reason: "over_limit_per_tx" | "over_limit_period" }
  | { status: "rejected"; code: ErrorCode; message: string };
```

The executor (`@agei/server`, R2) takes `(ownerAddress, agentId, executionId, nodeId, spec)` and decides, reading the chain (`grantOf`, `remainingInWindow`, allowance, balance) and the Agent row:

| Condition | Outcome |
|---|---|
| Agent key revoked or expired, agent not found | rejected `unauthorized` |
| Grant not active on chain | rejected `policy_revoked` |
| Grant expired | rejected `policy_expired` |
| Template bit missing | rejected `template_not_allowed` |
| `token` is not QUSDC, or `assetOut` is not WQIE (official) | rejected `unsupported_token` |
| Transfer with the allowlist on and the recipient not allowed | rejected `payee_not_allowed` |
| Swap `assetOut` not allowed | rejected `asset_not_allowed` |
| Allowance below amount | rejected `no_allowance` |
| Balance below amount | rejected `insufficient_balance` |
| Open approvals of this agent already 5 | rejected `approval_queue_full` |
| `amount > perTxLimit` | pending_approval, reason `over_limit_per_tx` |
| `amount > remainingInWindow` | pending_approval, reason `over_limit_period` |
| otherwise | execute: build the Intent with a fresh nonce and `resourceId = keccak256(abi.encode(executionId, nodeId))`, sign with the agent's managed delegate key, `simulateExecute`, submit from the relayer under a Postgres advisory lock, wait 1 confirmation, read the `Executed` event; on timeout return `settlement_pending` with the hash and reconcile later by `resourceId` |

The server computes the swap `minOut` itself from `getAmountsOut` and the agent's `maxSlippageBps` (default 50), never from the caller.

Managed delegate key: `deriveDelegateKey(MASTER_KEY, ownerAddress, agentId)` = HKDF-SHA256 with `info = "agei/delegate/v1"` and `salt = ownerAddress || agentId`, rejection-sampled into the secp256k1 range. It is never stored, never logged, never returned; only the delegate address is stored. It holds no funds. The relayer key is different and pays gas only.

Approval queue flow (propose, pending, user signature, execute):
1. Propose: the executor inserts an `Approval` (`pending`, `expiresAt = now + 24 h`, the canonical intent draft: kind, token, recipient or assetOut, amount, minOut, resourceId, nonce) and the Execution becomes `pending_approval`. The engine stops; the write node's downstream does not run. The MCP result is `{ status: "pending_approval", approvalId, summary, expiresAt }` with `isError: false`; REST answers `202`.
2. Pending: Monitor lists it (`GET /api/approvals?status=pending`) with a plain-language summary, the reason and the countdown.
3. User signature: Approve calls `POST /api/approvals/:id/prepare`, which fixes `validAfter = now - 60`, `validBefore = now + 600` and returns the typed data of the Intent with `agent = owner`; the wallet signs it (`signTypedData`); the client calls `POST /api/approvals/:id/approve {signature}`. Reject calls `POST /api/approvals/:id/reject` (session only, no signature).
4. Execute: the server verifies the signature recovers to the owner and the owner matches the session, re-checks allowance and balance, simulates, submits from the relayer, waits, records the transaction, sets the Approval to `executed` (or `failed` with a typed code) and completes the Execution as `succeeded` with the write node's output. The agent learns the result by calling `agei_check_approval`. Nodes after the write node never run in the pending case; the Execution output is the write node's output plus `approvedByOwner: true`.
Expiry: a pending Approval older than 24 hours is `expired` on the next read; an approved-but-unsubmitted one older than its `validBefore` is `failed` with `intent_expired`. `x402_call` never enters the queue in v1: its amount is known from the 402 challenge, and exceeding a cap is a final `over_limit_*` error.

## 5. x402 on QIE (wire format)

Genuine x402 v2 envelope (spec: https://raw.githubusercontent.com/x402-foundation/x402/main/specs/x402-specification-v2.md). Headers are standard Base64 of UTF-8 JSON: `PAYMENT-REQUIRED` (402 response), `PAYMENT-SIGNATURE` (client retry), `PAYMENT-RESPONSE` (settlement result on 200). Network `eip155:1990`. Amounts are atomic-unit strings (QUSDC: `"10000"` = 0.01). The custom scheme value `assetTransferMethod: "qie-gate"` is unchanged.

```ts
type PaymentRequirements = {
  scheme: "exact";
  network: "eip155:1990";
  asset: Address;                 // QUSDC only
  amount: string;                 // atomic units
  payTo: Address;                 // publisher
  maxTimeoutSeconds: number;      // 120
  extra: {
    assetTransferMethod: "qie-gate";   // custom value; stock @x402/evm clients reject it, by design
    gate: Address; name: "AgeiGate"; version: "1";
    resourceId: Hex;              // 32 bytes, issued by the server in the challenge
    facilitator?: Address;        // relayer address, informational
  };
};
type PaymentRequired = { x402Version: 2; error?: string; resource: { url: string; description: string; mimeType: string }; accepts: PaymentRequirements[]; extensions?: Record<string, unknown> };
type QiePaymentPayload = { intent: IntentJson; signature: Hex };     // IntentJson = the 12-field Intent with uint256 as decimal strings; kind 0
type PaymentPayload = { x402Version: 2; resource?: PaymentRequired["resource"]; accepted: PaymentRequirements; payload: QiePaymentPayload; extensions?: Record<string, unknown> };
type SettlementResponse = { success: boolean; errorReason?: string; payer?: Address; transaction: Hex | ""; network: "eip155:1990"; amount?: string };
type VerifyResponse = { isValid: boolean; invalidReason?: string; payer?: Address };
```

Rules (provider side, P0):
1. Challenge: a call to a paid Action without payment gets `PaymentRequired`. The server stores a challenge row `{ resourceId unique, actionVersionId, inputHash, requirements, expiresAt = now + maxTimeoutSeconds + 60 s, status: issued|settling|settled|failed|expired }`. `resourceId = keccak256(abi.encode(actionVersionId as bytes32 (uuid padded), inputHash (sha256 of canonical JSON of the input), challengeNonce (random bytes32)))`. The client copies `extra.resourceId` into `intent.resourceId` and `accepted` verbatim.
2. Retry: the server loads the challenge by `resourceId`, checks that the input hash matches the new request body and that `intent.kind == 0`, `intent.recipient == payTo`, `intent.amount == amount`, `intent.token == asset`, `assetOut == 0`, `minOut == 0`, then verify, settle, run. Same `resourceId` twice: the second call returns the recorded Execution result and the recorded `PAYMENT-RESPONSE`, never runs or charges again. A `resourceId` used with a different input hash gives `resource_mismatch`.
3. Verify = recover signer equals `intent.agent`, validity window, `isNonceUsed` false, token allowlist (QUSDC only; the lookalike WQIE gives `unsupported_token`), owner balance and allowance at least the amount, and an `eth_call` simulation of `execute` (R1's `simulateExecute`). Settle = submit `execute` from the relayer key under a Postgres advisory lock, wait 1 confirmation; on timeout return `settlement_pending` with the tx hash and treat a later `Executed` event with the same `resourceId` as success.
4. Transports: REST twin (P0): HTTP 402 plus `PAYMENT-REQUIRED` header and the same JSON in the body; retry with `PAYMENT-SIGNATURE`; success carries `PAYMENT-RESPONSE`. MCP carriage of x402 payloads is P2 (paid actions are exposed on REST in v1; see section 9).
5. Paid Actions never run a downstream node before settlement succeeded. A paid Action cannot contain a fund-moving node (graph problem `payment_with_write`).
6. The facilitator is an in-process module with exactly `verify(payload, requirements)`, `settle(payload, requirements)`, `supported()`; HTTP wrappers `GET /api/x402/supported`, `POST /api/x402/verify`, `POST /api/x402/settle` are P1.
7. `@agei/shared` owns the codec (`encodeHeader`, `decodeHeader`, the types above); it reuses `@x402/core` types only if spike S-R2-2 shows they fit, otherwise it is hand-written (about 150 lines).

Consumer side (`x402_call` node, P1): the engine calls the target URL; on 402 it checks `scheme == "exact"`, `network == "eip155:1990"`, `asset == QUSDC`, `extra.assetTransferMethod == "qie-gate"`, `extra.gate == the pinned Gate`, `amount <= node.maxAmount` and the executor's cap checks, then builds an Intent (`kind 0`, `recipient = payTo`, `resourceId` from `extra`), signs it with the agent's managed delegate key, retries with `PAYMENT-SIGNATURE`, and returns the body plus the settlement. It refuses anything else with `unsupported_token`, `wrong_network` or `payment_required`. Stock x402 servers are not payable (no `qie-gate` support); the node says so in its helper text.

## 6. Integrations, nodes and the adapter interface

Five integrations, all native to QIE. Everything the UI shows about them comes from this catalogue (`@agei/shared`, client-safe).

```ts
type IntegrationId = "qie_wallet" | "qusdc" | "qiedex" | "qie_id" | "http_x402";
type IntegrationDescriptor = {
  id: IntegrationId; name: string; tagline: string;
  depth: "real" | "thin";
  connect: { kind: "wallet" | "allowance" | "toggle"; requires: IntegrationId[]; helper: string };
  nodes: NodeType[];
  moves: "nothing" | "funds";
};
type IntegrationStatus = "connected" | "needs_action" | "not_connected";
type IntegrationView = IntegrationDescriptor & { status: IntegrationStatus; reason?: string; connectedAt?: string;
                                                detail?: { address?: Address; allowanceAtomic?: string } };
type ComingSoon = { id: string; name: string; category: "lending" | "oracle" | "bridge" | "staking" | "payments" | "banking" };
```

| Integration | `connect.kind` | Requires | Nodes | Depth |
|---|---|---|---|---|
| `qie_wallet` | `wallet` (the wallet is connected on chain 1990 and the session exists) | none | `qie_wallet` | thin |
| `qusdc` | `allowance` (status `connected` when the on-chain QUSDC allowance to the Gate is above zero, else `needs_action`; Connect is the owner's `approve`, Disconnect is `approve(gate, 0)`) | `qie_wallet` | `qusdc_transfer` | real |
| `qiedex` | `toggle` | `qusdc` | `qiedex_quote`, `qiedex_swap` | real |
| `qie_id` | `toggle` | `qie_wallet` | `qie_id` | thin |
| `http_x402` | `toggle` | `qie_wallet` | `api_request`, `x402_payment`, `x402_call` | real |

Core nodes `trigger`, `condition`, `respond` need no integration and are always in the palette. Coming-soon list (catalogue data only, no Connect action, never counted as an integration): QIELend (lending), QIE Oracle (oracle), QIE bridge (bridge), QIEDEX staking (staking), payment APIs (payments), banking APIs (banking).

Node types and graph:

```ts
type NodeType = "trigger" | "respond" | "condition"
  | "qie_wallet" | "qusdc_transfer" | "qiedex_quote" | "qiedex_swap" | "qie_id"
  | "api_request" | "x402_payment" | "x402_call";
type GraphNode = { id: string; type: NodeType; position: { x: number; y: number }; config: Record<string, unknown> };
type GraphEdge = { id: string; source: string; sourceHandle?: "out" | "true" | "false"; target: string; targetHandle?: "in" };
type ActionGraph = { schemaVersion: 1; nodes: GraphNode[]; edges: GraphEdge[] };
```
(`token_transfer`, `dex_swap_quote` and `mcp_connector` of v0 are removed; the UI-phase files map `token_transfer` to `qusdc_transfer` and `dex_swap_quote` to `qiedex_quote`.) Write nodes (fund-moving) are `qusdc_transfer`, `qiedex_swap`, `x402_call`; work nodes are every node except trigger, respond, condition and `x402_payment`. Handle kinds: every node has handle `in` (except `trigger`) and `out` (except `respond`); `condition` has `true` and `false` instead of `out`. Connection rules: exactly one `trigger`, at least one `respond`, no cycles, no self-loop, source must be an output handle and target an input handle, one edge per output handle except `out` may fan out.

Graph problem codes (validator, shared by builder and server): `no_trigger`, `multiple_triggers`, `no_respond`, `cycle`, `unreachable_node`, `missing_config`, `secret_missing`, `payment_after_work` (the x402 Payment node must be reachable before any work node), `write_node_limit` (more than one fund-moving node), `work_after_write` (a work node reachable after a fund-moving node; Condition and Respond may follow), `payment_with_write` (x402 Payment together with a fund-moving node), `integration_not_connected` (a node of an integration the owner has not connected; evaluated with the owner's connection list when given).

Node configs (templates are strings using `{{trigger.<input>}}`, `{{<nodeId>.output.<path>}}`, `{{secret.NAME}}`; nothing else resolves; no `eval`):
- `trigger`: `{ inputs: { name: string; type: "string"|"number"|"boolean"|"address"; required: boolean; description: string }[] }` -> `trigger.<name>`.
- `respond`: `{ fields: { name: string; value: string }[] }` -> the Action output object.
- `condition`: `{ left: string; operator: "eq"|"neq"|"gt"|"gte"|"lt"|"lte"|"contains"|"exists"; right?: string }` -> handles `true`/`false`; the unselected branch is traced as `skipped`.
- `qie_wallet` (read): `{ address: string; tokens: ("QIE"|"QUSDC"|"WQIE")[] }` -> `{ address, balances: Record<string, { raw: string; formatted: string }> }`.
- `qusdc_transfer` (write, template Transfer): `{ to: string; amount: string }` (`to` an address or a template; `amount` a decimal QUSDC string or template, up to 6 decimals) -> `{ status: "executed"; transaction: Hex; amountAtomic: string; recipient: Address }`; in a dry run `{ simulated: true, wouldExecute: ExecutionSummary }`.
- `qiedex_quote` (read): `{ tokenIn: "QUSDC"; tokenOut: "WQIE"; amountIn: string }` -> `{ amountOut: { raw: string; formatted: string }; minOut: { raw: string; formatted: string }; feeBps: 30; priceImpactBps: number; thinLiquidity: boolean }` (computed from `getAmountsOut`; `liquidityUsd` is optional enrichment).
- `qiedex_swap` (write, template Swap): `{ tokenIn: "QUSDC"; tokenOut: "WQIE"; amountIn: string; slippageBps: number /* default 50, max 500 */ }` -> `{ status: "executed"; transaction: Hex; amountInAtomic: string; amountOut: { raw: string; formatted: string } }`; dry run as above.
- [UI v1.1] Dry-run output of a write node (`qusdc_transfer`, `qiedex_swap`, `x402_call`). The UI shows "Would send 0.03 QUSDC to 0x... Nothing was moved." and the starters' Respond nodes read `{{pay.output.status}}`, `{{swap.output.amountOut.formatted}}`, so a simulated write node returns the REAL output shape with placeholder values AND the simulation block: `{ simulated: true, wouldExecute: { template: "transfer" | "swap"; summary: string; decision?: ExecutorDecision }, status: "simulated", transaction: null, ...the rest of the live shape }` (transfer: `amountAtomic`, `recipient`; swap: `amountInAtomic`, `amountOut` from the quote). `transaction` is `null` in a dry run, so the live schema types it `Hex | null`. `ExecutorDecision` is `{ decision: "would_execute" } | { decision: "would_need_approval"; reason } | { decision: "would_reject"; code; message }` (filled only for a dry run as a given agent, P1). The trace marks the node `simulated: true`.
- `qie_id` (read, P1): `{ name: string }` -> `{ name, address: Address | null, registered: boolean, trustScore: { available: false; reason: "not available on QIE yet" } }`; never a Trust Score number.
- `api_request` (read): `{ method: "GET"|"POST"; url: string; headers: Record<string,string>; body?: string; responseType: "json"|"text"; timeoutMs?: number }` -> `{ status, body }`; https only, SSRF guard, secrets by reference.
- `x402_payment` (provider): `{ amount: string; token: "QUSDC"; payTo: "owner" | Address; description?: string }` -> `{ payer, amountAtomic, transaction, network }`; at most one per graph; publishing derives `pricing` from it.
- `x402_call` (write, consumer, P1): `{ url: string; method: "GET"|"POST"; body?: string; maxAmount: string }` -> `{ status: number; body: unknown; paid: { amountAtomic: string; transaction: Hex } }`.

Adapter interface (`@agei/server`, one adapter per integration; the engine only sees operations):

```ts
type OpOutcome<O> =
  | { ok: true; output: O }
  | { ok: false; error: { code: ErrorCode; message: string } }
  | { ok: "pending_approval"; approvalId: string };
type OperationHandler<Config, Output> = {
  nodeType: NodeType;
  kind: "read" | "write";
  template: TemplateKind | "x402_call" | null;
  validate(config: Config): { path: string; message: string }[];
  summarize(config: Config): string;
  run(ctx: OpContext, config: Config): Promise<OpOutcome<Output>>;
};
interface IntegrationAdapter {
  descriptor: IntegrationDescriptor;
  status(ctx: { ownerAddress: Address; connected: boolean }): Promise<{ status: IntegrationStatus; reason?: string; detail?: IntegrationView["detail"] }>;
  operations: OperationHandler<never, unknown>[];
}
type OpContext = { ownerAddress: Address; agentId: string | null; executionId: string; nodeId: string; mode: "test" | "live"; ports: Ports };
```
Adapters: `qie-wallet` (RPC reads), `qusdc` (the executor, template Transfer), `qiedex` (`dex` port for quote; executor, template Swap), `qie-id` (QIE MCP first, proxy read second), `http-x402` (`http` port with the SSRF guard, the facilitator for the provider node, the x402 client for `x402_call`). `status` of `qusdc` reads the on-chain allowance; the others are connected when the owner's `IntegrationConnection` row says so and their `requires` are connected.

Engine seam (the highest test seam):
```ts
execute(graph: ActionGraph, input: unknown, ports: Ports, options?: {
  context?: { mode: "test" | "live"; ownerAddress: Address; agentId?: string; actionVersionId: string; executionId: string; resourceId?: Hex; payment?: PaymentPayload };
  observer?: (event: TraceEvent) => void; signal?: AbortSignal;
}): Promise<ExecutionResult>

type Ports = {
  rpc: { getBalance(addr): Promise<bigint>; erc20Balance(token, addr): Promise<bigint>; call(...): Promise<Hex> };
  http: { fetch(req: { url; method; headers; body?; timeoutMs }): Promise<{ status; headers: Record<string,string>; body: string }>; resolve(host: string): Promise<string[]> };
  dex: { quote(req: { tokenIn: Address; tokenOut: Address; amountIn: bigint }): Promise<{ amountOut: bigint; priceImpactBps: number; thinLiquidity: boolean }> };
  qieId: { resolve(name: string): Promise<{ address: Address | null }> };
  executor: { submit(spec: ExecutionSpec, ctx: { ownerAddress; agentId: string | null; executionId; nodeId }): Promise<ExecutorResult>; simulate(spec: ExecutionSpec, ctx): Promise<ExecutorDecision> };
  x402Client: { pay(req: { url; method; body?; maxAmount: bigint; ctx }): Promise<{ status: number; body: string; paid: { amountAtomic: bigint; transaction: Hex } }> };
  facilitator: { verify; settle; supported };
  clock: { now(): number };
  secrets: { get(name: string): Promise<string | undefined> };
};
type ExecutionResult = { status: "succeeded" | "failed" | "payment_required" | "pending_approval"; output?: unknown; error?: { code: ErrorCode; message: string; nodeId?: string }; requirements?: PaymentRequirements; payment?: SettlementResponse; approvalId?: string; trace: NodeRun[] };
type NodeRun = { nodeId: string; type: NodeType; status: "succeeded" | "failed" | "skipped" | "pending"; startedAt: number; durationMs: number; inputSummary: unknown; outputSummary: unknown; error?: { code: ErrorCode; message: string }; simulated?: boolean };
type TraceEvent = { type: "node_started"; nodeId: string; at: number } | { type: "node_finished"; run: NodeRun } | { type: "done"; result: ExecutionResult };
```
Summaries are redacted: secret values become `«secret:NAME»`, bearer keys and private keys never enter a summary. Run budget defaults: 25 s wall time, 8 nodes, 1 MB payload; per-node timeout 10 s.

Component catalogue served to the palette (`@agei/shared`, client-safe): `ComponentDescriptor` as in v0 (`type, name, description, category, priority, available, handles, needs, permission?, configSchema, uiHints, outputShape`) with two additions: `integration: IntegrationId | null` and `moves: "nothing" | "funds"`. `GET /api/components` returns every descriptor; descriptors of integrations the owner has not connected carry `locked: IntegrationId` so the UI can say "Connect QIEDEX to use this" (P1); the P0 palette renders only unlocked entries. [UI v1.1] The route is PUBLIC (no session): without a session every integration descriptor is `locked` and only the core nodes are usable, which is what the signed-out Studio palette shows. All nodes of the five integrations are `available: true` (`qie_id`, `x402_call` and `api_request` included; the P1 gate of v1 no longer hides them in the UI), user-facing names: "QIE Wallet", "QUSDC Transfer", "QIEDEX Quote", "QIEDEX Swap", "QIE ID", "API Request", "x402 Payment", "Call paid API" (`x402_call`). Descriptors carry `integration` and `moves`; `canAddNode(graph, type)` in `@agei/shared` refuses a second fund-moving node with a visible reason (same rule as `write_node_limit`). `requirementsOfGraph(graph): ActionVersion["requirements"]` is a pure function in `@agei/shared`, used by the server at publish and by the Studio's Authorize step to preview what agents can do before the version exists (ported from `apps/web/src/lib/builder/requirements.ts`).

## 7. Typed error codes (one enum in `@agei/shared`)

`ErrorCode` and HTTP status: `unauthorized` 401, `forbidden` 403, `not_found` 404, `validation_failed` 400, `graph_invalid` 422, `rate_limited` 429, `payload_too_large` 413, `action_paused` 409, `action_not_published` 404, `integration_not_connected` 409, `payment_required` 402, `invalid_signature` 402, `wrong_network` 402, `unsupported_token` 402, `intent_expired` 402, `intent_not_yet_valid` 402, `replayed_nonce` 402, `resource_mismatch` 402, `policy_revoked` 402, `policy_expired` 402, `over_limit_per_tx` 402, `over_limit_period` 402, `payee_not_allowed` 402, `asset_not_allowed` 402, `template_not_allowed` 402, `slippage_too_high` 402, `invalid_policy` 400, `no_allowance` 402, `insufficient_balance` 402, `approval_queue_full` 429, `approval_rejected` 409, `approval_expired` 409, `settlement_pending` 402 (non-terminal, carries `transaction`), `settlement_failed` 502, `swap_failed` 502, `no_liquidity` 422, `node_timeout` 504, `run_budget_exceeded` 422, `template_unresolved` 422, `secret_missing` 422, `ssrf_blocked` 422, `upstream_http_error` 502, `upstream_mcp_error` 502, `rpc_unavailable` 502, `internal_error` 500. Not an error: Execution status `pending_approval` (REST `202`).

Error body everywhere: `{ "error": { "code": ErrorCode, "message": string, "details"?: unknown } }`. Messages are plain English written for humans; never include secrets, keys or stack traces. Every code is documented in the README by R4 from `@agei/shared`.

## 8. HTTP API (R2 implements, R3 and R4 consume; all JSON; session auth = httpOnly cookie `agei_session` unless stated)

Identifiers: `ownerKey` = lowercase 0x address. `actionSlug` is unique per owner, `[a-z0-9_-]`, 3-48 chars; MCP tool name = slug with `-` replaced by `_`.

Auth (P0): `POST /api/auth/nonce {address}` -> `{nonce, message}`; `POST /api/auth/verify {address, message, signature}` -> 204 + cookie (12 h, SameSite=Lax, httpOnly, Secure in production); `POST /api/auth/logout` -> 204; `GET /api/auth/session` -> `{address}` or 401. Message domain text names "Agei".

Integrations (P0, session): `GET /api/integrations` -> `{ integrations: IntegrationView[]; comingSoon: ComingSoon[] }`; `POST /api/integrations/:id/connect` -> `IntegrationView` (for `qusdc` the status stays `needs_action` until the client's `approve` is mined; the client then calls refresh); `POST /api/integrations/:id/disconnect` -> `IntegrationView`; `POST /api/integrations/:id/refresh` -> `IntegrationView` (re-reads the chain). `GET /api/components` -> `ComponentDescriptor[]` for the owner (section 6).

Actions (P0, session): `GET /api/actions` -> `ActionSummary[]`; `POST /api/actions {name, description}` -> `Action` (`draft`); `GET /api/actions/:id` -> `Action`; `PUT /api/actions/:id/draft {graph, baseRevision}` -> `{revision}` or 409 `validation_failed` with `details.currentRevision`; `PATCH /api/actions/:id {name?, description?}`; `POST /api/actions/:id/duplicate` (P1) -> `Action`; `DELETE /api/actions/:id` (P1, drafts only).

Test run (P0, session): `POST /api/actions/:id/test {input, mode: "dry_run", asAgentId?}` streams `application/x-ndjson` of `TraceEvent` lines ending with `done`. `dry_run` runs the draft: reads are real; write nodes are not executed and return `simulated: true` with what they would do; with `asAgentId` (P1) the trace also reports the executor's decision (`would_execute`, `would_need_approval(reason)`, `would_reject(code)`) against that agent's grant. A paid-provider action's `x402_payment` node is simulated (the console does not pay). There is no `paid` mode in v1 (the provider flow is exercised by `agent-cli` and by another wallet's agent).

Secrets (P1, session): `GET /api/secrets` (names only), `PUT /api/secrets/:name {value}` -> 204, `DELETE /api/secrets/:name` -> 204. Name `[A-Z0-9_]{1,40}`; template `{{secret.NAME}}`. Used by `api_request`.

Publish (P0, session): `POST /api/actions/:id/publish` -> `ActionVersion` (immutable snapshot: graph, input schema from Trigger, output shape from Respond, `pricing` from the x402 Payment node, `requirements`); `POST /api/actions/:id/pause`, `/resume`, `/unpublish` -> `Action`; `GET /api/actions/:id/versions`. Publishing refuses with `graph_invalid` when `validateGraph` fails, and with `integration_not_connected` when a node's integration is not connected.

```ts
type ActionVersion = { id; actionId; version; graph; inputSchema; outputShape; pricing: Pricing | null; toolName: string; publishedAt;
  requirements: { templates: TemplateKind[]; integrations: IntegrationId[]; paid: boolean; moves: "nothing" | "funds"; maxSpendAtomic: string | null };
  endpoints: { mcp: string; rest: string } };
```

Agents (P0, session). An Agent is an `AgentGrant` row: label, key, delegate address, the on-chain Grant, the actions it may call.
```ts
type AgentGrantParams = { token: Address; perTxLimit: string; periodLimit: string; periodSeconds: number; expiresAt: number;
  templates: TemplateKind[]; recipients: Address[]; recipientAllowlistOn: boolean; assetsOut: Address[]; maxSlippageBps: number };
type Agent = { id: string; label: string; status: "pending_chain" | "active" | "revoked" | "expired"; mcpUrl: string;
  delegateAddress: Address; delegateMode: "managed" | "external";
  keyPrefix: string | null; keyState: "active" | "expired" | "revoked" | "none"; keyExpiresAt: string | null; lastUsedAt: string | null;
  allowedActionIds: string[]; grant: AgentGrantParams; createdAt: string };
type AgentPermissions = { agent: Agent; allowanceAtomic: string; balanceAtomic: string; spentAtomic: string; remainingInWindowAtomic: string;
  windowEndsAt: number; allowedActions: { id: string; name: string; templates: TemplateKind[] }[]; openApprovals: number };
```
`GET /api/agents` -> `Agent[]`; `POST /api/agents {label, delegateMode, allowedActionIds, grant, externalDelegate?}` -> `{ agent, key }` (managed: the server derives the delegate address and returns the bearer key once, format `agei_live_<32 random bytes base64url>`, stored as SHA-256; external: `externalDelegate` required, no key; the agent starts `pending_chain`); the client then builds and sends the `setGrant` transaction with `@agei/chain` and calls `POST /api/agents/:id/sync`, which reads the chain, mirrors the grant, and sets `active`; `PATCH /api/agents/:id {label?, allowedActionIds?}` (off-chain parts only); `GET /api/agents/:id/permissions` -> `AgentPermissions` (live chain reads); `POST /api/agents/:id/sync` -> `Agent`; `POST /api/agents/:id/revoke` (immediately revokes the bearer key off-chain; the client also sends `revokeAll(delegate)`; `sync` then shows `revoked`); `POST /api/agents/:id/regenerate-key` -> `{ agent, key }` (managed only). Changing the grant: the client sends a new `setGrant` transaction, then `sync`.

[UI v1.1] Agent lifecycle as the UI drives it:
- `mcpUrl` is added to `Agent`: the owner-level MCP endpoint (`<APP_BASE_URL>/api/mcp/<ownerKey>`), server-computed so preview deployments show the right origin. The mock derives it client-side from `MOCK_STUDIO_ORIGIN`; live wiring replaces that with the field. `POST /api/agents` returns `{ agent, key }` with `key: string | null` (null for external agents).
- The create flow calls `POST /api/agents` when the user clicks "Continue to wallet" on the review step, because the delegate address is needed to build `setGrant`. If the user backs out or the wallet transaction fails, the agent stays `pending_chain`: the UI shows a "Needs signature" card with "Sign permissions". `regenerate-key` MUST work for a `pending_chain` managed agent (the key from creation was shown once and is gone), and a key of a `pending_chain` agent is refused (`unauthorized`) until `sync` has seen an active grant. `pending_chain` agents are never auto-deleted in v1.
- Editing: `setGrant` only ADDS to the two allowlists (contract section 3). To remove a recipient or output asset the client sends `setRecipient(agent, address, false)` or `setAssetOut(agent, address, false)` as extra wallet transactions, each confirmed in the wallet, then `sync`. Because the Gate cannot enumerate its allowlists, `sync` rebuilds `recipients` and `assetsOut` from the `RecipientSet`, `AssetOutSet` and `GrantSet` events filtered by `(owner, agent)` and confirms each address with `isRecipientAllowed` and `isAssetOutAllowed`; the database mirror is never the source.
- A revoked agent offers no edit (the owner creates a new agent). An expired agent can be edited (re-signing `setGrant` with a new `expiresAt`). Editing needs an existing agent in `active` or `expired`.
- Test Connection: the key is shown once and never kept, so the UI cannot replay it. `GET /api/agents/:id/tools` (session) -> `{ url: string; tools: AgentTool[] }` computes exactly what `tools/list` would return for that agent (allowed, published, un-paused actions sorted by name, plus the two built-ins), without a bearer. The key state comes from `Agent.keyState` (revoked or expired shows the 401 copy "key revoked or expired"). A real bearer round trip is only done by pasting a key into an optional "Test a key" field (P1; the key stays in component state and is never stored). `AgentTool = { name; title; description; annotations: { readOnlyHint; destructiveHint; idempotentHint: false; openWorldHint } }`.
- The owner-level committed-total warning ("your agents' daily caps add up to more than your allowance") is computed in the client from `Agent.grant.periodLimit` and the allowance; there is no server endpoint for it.

Approvals (P0, session): `GET /api/approvals?status=pending|all` -> `Approval[]`; `POST /api/approvals/:id/prepare` -> `{ typedData: TypedDataRequest; validBefore: number }`; `POST /api/approvals/:id/approve {signature}` -> `Approval`; `POST /api/approvals/:id/reject` -> `Approval`.
```ts
type Approval = { id: string; agentId: string; agentLabel: string; actionId: string; actionName: string; executionId: string;
  template: TemplateKind; reason: "over_limit_per_tx" | "over_limit_period";
  summary: { title: string; lines: { label: string; value: string }[] };
  token: Address; amountAtomic: string; recipient: Address | null; assetOut: Address | null; minOutAtomic: string | null;
  status: "pending" | "executed" | "rejected" | "expired" | "failed"; errorCode: ErrorCode | null; txHash: Hex | null;
  via: "gate" | "wallet" | null; createdAt: string; expiresAt: string; decidedAt: string | null;
  perTxLimitAtomic: string; remainingInWindowAtomic: string };   // [UI v1.1] snapshot of the cap numbers at proposal time, for the reason chip
```
[UI v1.1] Approval behaviour the UI relies on: `prepare` re-checks allowance and balance and refuses with `no_allowance` or `insufficient_balance` BEFORE the wallet is asked to sign, so the owner never signs something doomed (this answers the UI's question whether Approve should be blocked). Approving after `validBefore` or after the 24 h expiry gives `intent_expired` or `approval_expired` and marks the approval `failed` or `expired`. The queue-full rule (`approval_queue_full`) applies only when the call would otherwise have queued. Execution status `rejected` covers both an executor refusal and an owner rejection; an owner rejection is not counted as a failure in totals. The summary `lines` carry the typed-data fields the UI shows before signing (recipient or output asset, amount, minimum received, expiry).

Quote (P0, public, rate limited per IP): [UI v1.1] `POST /api/dex/quote { amountInAtomic: string, slippageBps?: number }` -> `SwapQuote = { amountInAtomic, amountOutAtomic, minOutAtomic, feeBps: 30, priceImpactBps: number, thinLiquidity: boolean, slippageBps: number }` for QUSDC to WQIE, computed from `quoteSwap` (`@agei/chain`, `getAmountsOut` and the pool reserves). The Studio's swap and quote drawers use it; with a template amount they preview an example amount. `GET` and `DELETE /api/actions/:id` (P1) are unchanged; the UI client port also exposes `actions.remove`.

Callers (no session):
- MCP: `POST /api/mcp/:ownerKey` with `Authorization: Bearer agei_live_...` (an agent key). GET and DELETE return 405. Tools: section 9. Rate limits: per key token bucket 60 calls per minute, body cap 256 KB.
- REST twin (P0): `POST /api/a/:ownerKey/:actionSlug` body = action input JSON. Paid Actions need no bearer and speak x402 (section 5). Free Actions need an agent key that is allowed to call them. A fund-moving Action answers `202` with `{ status: "pending_approval", approvalId }` when it needs approval.
- x402 HTTP wrappers (P1): `GET /api/x402/supported`, `POST /api/x402/verify`, `POST /api/x402/settle`.

History (P0, session): `GET /api/executions?actionId&agentId&status&paid&from&to&cursor&limit` -> `{items: ExecutionSummary[], nextCursor}`; `GET /api/executions/:id` -> `ExecutionDetail`; `GET /api/analytics?range=7d|30d` -> `{calls, successRate, revenueAtomic, payers, spentAtomic, series[]}`. `ExecutionSummary` keeps the UI-phase shape (`caller: "test" | "mcp" | "rest"`, `paid`, `amountAtomic`, `payer`, `txHash`, `errorCode`, `nodeTypes`) and gains `agentId: string | null`, `agentLabel: string | null`, `via: "gate" | "wallet" | null`, `status` with the two new values `pending_approval` and `rejected`, and [UI v1.1] `approvalId: string | null` (links a pending row to its approval) and `summary: string | null` (a plain one-line description of the money step, for example "Paid 0.03 QUSDC to 0x91AF...3C0D", shown in the feed). Pending payments and approvals are reconciled against the chain when read.

Cache and runtime: MCP, REST, test and history routes are dynamic and uncached; `export const runtime = "nodejs"`; `maxDuration` set by R2 after the Vercel limits check (target 30 s).

## 9. MCP: dynamic tool generation from saved actions

`tools/list` for an agent key is computed on every call (stateless): load the Agent, then for each id in `allowedActionIds` whose Action has a published, un-paused version, emit one tool. Tools are sorted by name; `tools/list` is deterministic (the 2026-07-28 spec requires `ttlMs` and `cacheScope`; use `ttlMs: 0`, `cacheScope: "private"`). A revoked or expired key gets 401 `unauthorized` before any tool is listed. A published Action that is not in `allowedActionIds` is invisible to that agent.

```ts
type GeneratedTool = {
  name: string;                    // slug with "-" replaced by "_"
  title: string;                   // Action name
  description: string;             // Action description, then the machine-readable lines below
  inputSchema: JsonSchema;         // from the Trigger inputs, required flags included
  annotations: { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: false; openWorldHint: boolean };
};
```
Description suffix (each on its own line, always in this order):
- `Moves funds: no.` or `Moves funds: yes. Transfers up to 0.05 QUSDC per call, 0.10 per day, to approved recipients only.` / `Swaps up to ... QUSDC to WQIE ...` (numbers come from this agent's grant).
- `Approval: calls above the cap return status "pending_approval"; check it with agei_check_approval.` (only when it moves funds)
- `Price: free.` Paid Actions (those with an `x402_payment` node) are NOT listed as MCP tools in v1 (they are served by the REST twin and `agent-cli`; MCP carriage of x402 payloads is P2), so no MCP description carries a price.
Annotations: `readOnlyHint` = no fund-moving node; `destructiveHint` = a fund-moving node exists; `openWorldHint` = an `api_request` or `x402_call` node exists.

Built-in tools, always present for every valid agent key: `agei_get_permissions` (input `{}`, read-only; returns `AgentPermissions` in plain words: caps, remaining budget, expiry, recipients, open approvals) and `agei_check_approval` (input `{ approvalId: string }`, read-only; returns the Approval status, transaction hash and error code).

`tools/call` of an Action tool: validate the input against the schema, create an Execution (`caller: "mcp"`, `agentId`), run the engine with the agent in context. Results: success -> `content` with a one-sentence text and `structuredContent` = the Action output and, when money moved, `{ transaction, explorerUrl }`; a typed error -> `isError: true` with `structuredContent: { error: { code, message } }`; pending approval -> `isError: false` with `structuredContent: { status: "pending_approval", approvalId, summary, expiresAt }`. The route is `POST /api/mcp/:ownerKey` only (a per-action endpoint is not built).

Connect instructions the UI emits (Claude Code is the verified client; others are labelled "untested"): `claude mcp add --transport http agei-<owner-short> <url> --header "Authorization: Bearer <key>"` and the `.mcp.json` block with `"Authorization": "Bearer ${AGEI_KEY}"`; the Test Connection button performs a real `tools/list` with the key and shows 401 versus OK with the tool names.

## 10. Data model (Postgres, Drizzle; R2)

```
Owner(address pk lowercase, nonce, createdAt)
IntegrationConnection(ownerAddress, integrationId, status connected|disconnected, config jsonb, connectedAt, updatedAt)   unique(ownerAddress, integrationId)
Action(id, ownerAddress, slug unique per owner, name, description, status draft|published|paused, draftGraph jsonb, revision int, currentVersionId, createdAt, updatedAt)
ActionVersion(id, actionId, version, graph jsonb, inputSchema jsonb, outputShape jsonb, pricing jsonb|null, requirements jsonb, toolName, publishedAt)   immutable
AgentGrant(id, ownerAddress, label, delegateMode managed|external, delegateAddress, keyPrefix|null, keyHash|null, keyExpiresAt|null, keyRevokedAt|null,
           allowedActionIds uuid[], grant jsonb (AgentGrantParams mirror), chainStatus pending_chain|active|revoked|expired, lastSyncedBlock, lastUsedAt, createdAt)
Execution(id, actionVersionId|null, agentGrantId|null, caller test|mcp|rest, status succeeded|failed|payment_required|settlement_pending|pending_approval|rejected,
          resourceId bytes32|null, inputHash, errorCode|null, inputSummary jsonb, outputSummary jsonb, txHash|null, via gate|wallet|null, startedAt, durationMs)
NodeRun(id, executionId, nodeId, type, status, durationMs, inputSummary jsonb, outputSummary jsonb, errorCode|null)
Approval(id, ownerAddress, executionId, agentGrantId, nodeId, template transfer|swap, reason, status pending|executed|rejected|expired|failed,
         intent jsonb (kind, token, recipient|null, assetOut|null, amount, minOut, resourceId, nonce), summary jsonb, validAfter|null, validBefore|null,
         signature|null, txHash|null, errorCode|null, via, createdAt, expiresAt, decidedAt|null)
Payment(id, executionId, resourceId unique, payer, payTo, token, amountAtomic, txHash|null, status verified|settled|pending|failed)       (provider side)
Challenge(resourceId unique, actionVersionId, inputHash, requirements jsonb, expiresAt, status issued|settling|settled|failed|expired)
Secret(ownerAddress, name, ciphertext, iv, createdAt)    unique(ownerAddress, name)
```
The chain is the source of truth for grants, allowances, spent amounts and payments; the database holds mirrors for display and the audit trail. Gate events (`Executed`, `GrantSet`, `GrantRevoked`, `AllRevoked`) are re-readable from the chain, so totals can be rebuilt without trusting the database. Secrets are AES-256-GCM with a key derived from `MASTER_KEY` (HKDF `info = "agei/secrets/v1"`); bearer keys are stored as SHA-256 hashes and compared in constant time.

## 11. Package public APIs

`@agei/chain` (R1, milestone R1-M2; names are the contract, signatures may be refined by R1 and then documented in `docs/research/spikes/r1-chain.md`):
- `qie` (viem `Chain` 1990), `qieTransport` (failover across the five RPCs, explicit timeouts, retries), `createQiePublicClient()`.
- `TOKENS` (`QUSDC`, `WQIE`), `TOKEN_DENYLIST`, `isAllowedPaymentToken(address)`, `parseQusdc(decimalString): bigint`, `formatQusdc(atomic): string` (always 6 decimals), `explorerTxUrl(hash)`, `explorerAddressUrl(address)`.
- `GATE_ABI` (generated from the compiled artifact), `GATE_DOMAIN(gate)`, `INTENT_TYPES`, `deployment`, `assertGateReady()`.
- `buildIntent({ owner, agent, kind, token, recipient?, assetOut?, amount, minOut?, resourceId, validForSeconds })`, `hashIntent`, `buildIntentTypedData`, `signIntentWithAccount(account, intent)` (local key: agent-cli, managed delegate, tests), `signIntentWithProvider(provider, from, intent)` (EIP-1193 `eth_signTypedData_v4`: approvals).
- Reads: `readExposure(client, { owner, agent, token })` -> `{ allowance, balance, grant, spent, remainingInWindow, windowEndsAt }`, `readGrant`, `readAllowance(client, { owner, token })`, `isNonceUsed`, `readBalances(client, address)`, and [UI v1.1] `readGrantEvents(client, { owner, agent, fromBlock })` (the `GrantSet`, `RecipientSet`, `AssetOutSet`, `GrantRevoked`, `AllRevoked` logs, used by `sync` to rebuild the allowlists).
- Wallet transaction builders (plain `{ to, data, summary }`): `buildApprove`, `buildSetGrant`, `buildRevokeGrant`, `buildRevokeAll`, `buildSetRecipient`, `buildSetAssetOut`, and `simulateTx(client, request, account)`.
- Executor helpers: `simulateExecute(client, intent, signature)`, `submitExecute(walletClient, intent, signature)`, `decodeGateError(data)` -> `ErrorCode`, `readExecutedEvent(receipt)`.
- DEX and identity: `DEX` constants (router, factory, pair), `quoteSwap(client, { tokenIn, tokenOut, amountIn })` -> `{ amountOut, priceImpactBps, thinLiquidity }`, `buildRouterSwap` (for the wallet fallback), `resolveQieId(client, name)` (proxy read).

`@agei/shared`: the zod schemas and types of sections 5-10, the integration and component catalogue, `encodeHeader`/`decodeHeader`, `ErrorCode`, `errorStatus(code)`, `validateGraph(graph, options?: { secretNames?, connectedIntegrations? })` (used live by the builder's completeness panel and by publish), `resolveTemplate`, the DTOs.
`@agei/server` (used by route handlers and, for session reads only, by Server Components): `getSession`, repositories, `engine.execute`, `adapters`, `executor`, `approvals`, `facilitator`, `publishAction`, `handleMcp`, `handleRest`, `runTest`.

## 12. Approved dependencies (the user's "yes" covers exactly these; anything else: ask the PM)

Versions: re-run `npm view <pkg> version` at install time and pin exact versions; if a combination fails, record it in your spike file and use the fallback ladder (TypeScript 5.9.3 stays; previous minor of the failing package).
- R1: `viem`, `vitest`, `@openzeppelin/contracts@5.1.0` (exact), `forge-std` (pinned tag, installed with `forge install --no-git` so no git submodule is created in the user's repository; OpenZeppelin may come from npm with a remapping).
- R2: `zod` ^4, `drizzle-orm`, `drizzle-kit`, `postgres`, `@electric-sql/pglite` (tests, dev only), `jose`, `viem`, `mcp-handler` 2.4.0, `@modelcontextprotocol/server` 2.4.0, `@modelcontextprotocol/client` 2.4.0, `@x402/core` 2.31.0 (only if spike S-R2-2 says it fits), `ipaddr.js`, `typescript` 5.9.3, `vitest`, `tsx`, `eslint` with its TypeScript plugin, `prettier`.
- R3: the dependencies already in `apps/web/package.json` (Next 16.4.6, React 19.3.1, `@xyflow/react` 13.0.2, `@tanstack/react-query`, `zustand`, `zod`, `viem`, `motion`, `gsap`, `@gsap/react`, `lenis`, `radix-ui`, `lucide-react`, Tailwind 4, CVA, clsx, tailwind-merge) plus the workspace packages `@agei/shared` and `@agei/chain`. There is no `wagmi`: wallet code is viem plus EIP-6963, as built. Any other addition: ask the PM.
- R4: `@modelcontextprotocol/client`, `viem`, `tsx` for `examples/agent-cli` and `scripts/e2e` (Node `parseArgs`, no CLI framework). Slither through `pipx` if available (a tool, not a repository dependency).
- Not approved: Playwright (use `browser-cdp`), Hardhat, Privy, Reown/WalletConnect, ERC-4337 libraries, Permit2, any Stellar or Solana package, ethers, a second MCP SDK.

## 13. Environment variable names (values are NEVER read, written or echoed by any agent; the user sets them in Vercel and in a local `.env.local` that agents never open)

[Testnet v1.2] Network selection: `QIE_NETWORK` and `NEXT_PUBLIC_QIE_NETWORK` (`testnet` or `mainnet`, default `testnet` in this phase), plus the per-field overrides listed in section 2a (`QUSDC_ADDRESS`, `WQIE_ADDRESS`, `DEX_ROUTER_ADDRESS`, `DEX_FACTORY_ADDRESS`, `GATE_ADDRESS`, `QIE_RPC_URLS`, `QIE_CHAIN_ID`). Database switch: `DATABASE_URL` set means hosted Postgres through `postgres`; unset means embedded PGlite persisted at `AGEI_PGLITE_DIR` (default `.data/pglite`, gitignored). Local testnet keys live in the gitignored `.env.testnet` at the repository root (`DEPLOYER_PRIVATE_KEY`, `RELAYER_PRIVATE_KEY`, `OWNER_PRIVATE_KEY`, `AGENT_PRIVATE_KEY`, their `*_ADDRESS` twins, `MASTER_KEY`, `SESSION_SECRET`): scripts load it with `node --env-file=.env.testnet` or `set -a; . ./.env.testnet`, and no agent prints or cats it.
Server (R2 documents them in `.env.example` with empty values): `DATABASE_URL` (pooled), `SESSION_SECRET` (32+ random bytes), `MASTER_KEY` (32 bytes base64; HKDF root for Secrets encryption and for managed delegate keys, with distinct `info` strings), `RELAYER_PRIVATE_KEY` (a fresh key holding only gas money, never the deployer key and never a delegate key), `GATE_ADDRESS` (overrides the deployment record on forks), `QIE_RPC_URLS` (comma list, default the five public RPCs), `QIE_CHAIN_ID` (default 1990; the fork also uses 1990), `APP_BASE_URL`, `QIEDEX_API_URL` (optional, default `https://api.dex.qie.digital`), `QIE_MCP_URL` (optional, default `https://mcp.qie.digital/mcp`).
Client (public): `NEXT_PUBLIC_APP_BASE_URL`, `NEXT_PUBLIC_QIE_CHAIN_ID`, `NEXT_PUBLIC_AGEI_MODE` (`mock` default, `live`), `NEXT_PUBLIC_AGEI_MOCK_CONTROLS` (`0` hides the MOCK panel). The UI-phase names `NEXT_PUBLIC_QAS_MODE` and `NEXT_PUBLIC_QAS_MOCK_CONTROLS` were renamed in the frontend phase ([UI v1.1] `lib/config.ts` reads the AGEI names first and falls back to the old QAS names, because the user may still have them in `.env.local`; remove the fallback after the user confirms; `NEXT_PUBLIC_QAS_STUDIO_EXTENDED_NODES` is gone); the localStorage key `qas.mock.v1` becomes `agei.mock.v1`.
Agent CLI and e2e: `AGENT_PRIVATE_KEY` (external delegate key), `AGENT_OWNER_ADDRESS` (the payer wallet that granted it), `AGEI_URL`, `AGEI_AGENT_KEY` (only for MCP-style calls).
Local development against the fork uses the public anvil test keys; agents may use those in scripts and tests.

## 14. Scripts (root `package.json`, R2 owns the file; each target is implemented by the role that owns the package)

`pnpm dev`, `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test` (all Vitest suites; needs no network), `pnpm test:contracts` (forge on the fork, R1), `pnpm fork:up` / `pnpm fork:fund` (R1: start the pinned anvil fork; give test wallets native QIE through `anvil_setBalance` and QUSDC by impersonating a real holder found through the explorer holders API), `pnpm db:generate` / `pnpm db:migrate` (R2), `pnpm e2e:fork` (R4: the demo path as a script on the fork).

## 15. Test seams

1. Engine seam: `execute(graph, input, ports)` with fake ports (rpc, http, dex, qieId, executor, x402Client, facilitator, clock, secrets): one table-driven Vitest suite covering every node, branching, templating, timeouts, SSRF refusal, the graph rules `write_node_limit`, `work_after_write`, `payment_with_write`, `integration_not_connected`, the pending-approval stop, and the paid path.
2. Gate seam: the Gate's public functions under Foundry on the anvil fork with real QUSDC and the real QIEDEX router and pool (Transfer, Swap, caps, windows, expiry, revoke, allowlists, slippage, owner-signed one-offs, replay, wrong signer, hostile token for reentrancy, router residue).
3. One end-to-end script: `scripts/e2e` through the real HTTP API and `examples/agent-cli`, on the fork in CI and once on mainnet for the demo (run by the user).
Everything else is verified at its boundary (route handlers with a PGlite database for ownership and secrecy rules, the executor against the fork) or visually in a real browser. [UI v1.1] The user confirmed on 2026-11-20 that tests come LATER: the frontend phase ran no test suite and the four mock-engine test files were moved to `_archive/obsolete-tests/`; the seams above stay the plan for the backend and contracts phase.

## Changelog v1.1 (2026-11-20, from the frontend phase)

What the UI as built asks of the backend. Every item is tagged `[UI v1.1]` in the section it changes. The mock layer in `apps/web/src/mocks/**` and the types in `apps/web/src/lib/contracts/**` are the executable reference: `agents.ts` (Agent, Approval, AgentTool, SwapQuote, ExecutionSpec, ExecutorResult), `catalog.ts` (integrations, components), `dto.ts`, `gate.ts`, `dex.ts` (pool math), `examples.ts` (starters).
1. `GET /api/components` is public; unconnected integrations come back `locked`; all nodes available. `canAddNode` and `requirementsOfGraph` move into `@agei/shared` (section 6).
2. New P0 routes: `POST /api/dex/quote` (public, rate limited) and `GET /api/agents/:id/tools` (session) (section 8).
3. `Agent.mcpUrl` (server-computed); `key: string | null` in `{ agent, key }`; the `pending_chain` lifecycle and `regenerate-key` for it; allowlist rebuild from events in `sync`; no edit for revoked agents (section 8).
4. `Approval.perTxLimitAtomic` and `remainingInWindowAtomic`; `prepare` re-checks allowance and balance before the wallet signs; execution status `rejected` for owner rejections (section 8).
5. `ExecutionSummary.approvalId` and `summary` (section 8).
6. Dry-run write nodes return the live output shape with placeholders plus `wouldExecute` (section 6).
7. Not a backend change but a fact the plan must respect: the UI shows exactly the error copy of `lib/contracts/error-copy.ts` and the `approvalReasonCopy` strings; `@agei/shared` ports them unchanged so server messages and UI copy stay one source. A report that verifies UI work must say it used no test seam and attach the screenshots. (The user said "no need test" for the UI-mock phase on 2026-11-19; whether that holds for these seams is open question (a) in 00-plan.md section 14.)

## Changelog v1.2 (2026-11-20, testnet phase)
- Section 2a added (testnet profile, our test equivalents, switch checklist). Deployed testnet stack (R1-M1): AgeiGate `0x9138A9aCc463E9D33490D983472749a223c04A3f`, router `0x45C75193681048643b7697F5104d0e85A2738eF6`, factory `0xA77fCB6adD9094279fAF114c052741F3adCD6EC1`, pair `0xa98aa27F5f4Be2f6d97143379DD5101bF36F26eb`, TestQUSDC `0x8f63Fcbbc31668d07FC0Bff0bDE911C3EaFf921C`, TestWQIE `0x2eFAc1d531C0e9650A04aEB45F30df931941C182`; record in `packages/shared/src/network/deployments.ts` (not `packages/chain`).
- Gate additions accepted: constructor error `RouterNotContract()`; `revokeAll` bumps an epoch, which also clears both allowlists of that agent (re-adding them needs `setGrant` or the setters again); thin-liquidity threshold 100 bps price impact. OZ's `eip712Domain` and standard errors appear in the ABI.
