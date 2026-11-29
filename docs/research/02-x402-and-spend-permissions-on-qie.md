# 02 - x402 on QIE and the on-chain spend-permission contract

Researched 2026-11-19. VERIFIED = observed first-hand today. SPEC = read from the x402 spec text today. DESIGN = this document's recommendation.

## 1. x402 today (SPEC)

- Standard: HTTP 402 payments, Apache-2.0, repo `x402-foundation/x402` (coinbase/x402 is a development fork). npm packages all at **2.31.0**: `@x402/core`, `@x402/evm`, `@x402/fetch`, `@x402/express`, `@x402/next`, `@x402/mcp`, plus others. `x402Version` is 2.
- Headers (each Base64 JSON): `PAYMENT-REQUIRED` (server to client, with the 402), `PAYMENT-SIGNATURE` (client retry), `PAYMENT-RESPONSE` (settlement result).
- Shapes (https://raw.githubusercontent.com/x402-foundation/x402/main/specs/x402-specification-v2.md):
  - `PaymentRequired { x402Version: 2, error?, resource, accepts: PaymentRequirements[], extensions? }`
  - `PaymentRequirements { scheme, network (CAIP-2), amount (atomic string), asset, payTo, maxTimeoutSeconds, extra? }`; reserved `extra` keys: `assetTransferMethod`, `paymentFlow`.
  - `PaymentPayload { x402Version, resource?, accepted, payload, extensions? }`
  - `SettlementResponse { success, errorReason?, payer?, transaction, network, amount? }`; `VerifyResponse { isValid, invalidReason?, payer? }`
  - Facilitator: `POST /verify`, `POST /settle`, `GET /supported`. Error codes are machine-matched; `settlement_pending` is non-terminal and must carry the tx hash.
- Network id is CAIP-2: QIE mainnet is `eip155:1990`. "Any EVM chain is supported" at protocol level; production support means a facilitator exists. Self-hosted facilitator needs an RPC, a gas wallet and the facilitator code (docs.x402.org network-and-token-support).
- Schemes: `exact`, `upto`, `batch-settlement` (EVM). EVM `exact` has three transfer methods: **EIP-3009** (token must implement `transferWithAuthorization`; default), **Permit2** (any ERC-20; proxy `x402ExactPermit2Proxy` at 0x402085c2...20001, needs Permit2 on chain), **ERC-7710** (smart-account delegation).
- Dollar-string pricing (`"$0.01"`) only works for chains with a registered default asset; for others use explicit `{ amount, asset, extra }` (docs.x402.org).
- x402 inside MCP (`@x402/mcp`, README): server wraps a tool with `createPaymentWrapper(resourceServer, { accepts })`; an unpaid call returns `PaymentRequired` as a tool result with `isError: true`; the client retries with `_meta["x402/payment"]`; settlement comes back in `_meta["x402/payment-response"]`. Client factory `createx402MCPClient` has `autoPayment`, `onPaymentRequested`, a default $1 spend cap, 600 s timeout. **`@x402/mcp` depends on `@modelcontextprotocol/sdk ^1.32`** (v1 SDK), which conflicts with `mcp-handler@2` / `@modelcontextprotocol/server@2` (see doc 03).

## 2. Why stock x402 does not work on QIE as-is (VERIFIED)

| x402 EVM method | Needs | QIE mainnet reality |
|---|---|---|
| EIP-3009 `exact` | token with `transferWithAuthorization` | **QUSDC has none** (selector absent, no `DOMAIN_SEPARATOR`, no `nonces`; it is an OZ AccessControl ERC-20) |
| Permit2 `exact` | Permit2 + x402 proxy deployed | **Permit2 not deployed** (`eth_getCode` = 0x); the Arachnid CREATE2 deployer is also absent, so the canonical same-address deploy is not possible without extra work |
| ERC-7710 | smart accounts + Delegation Manager | no ERC-4337 EntryPoint, no manager |
| Native QIE | none of the above | x402 has no native-coin scheme |

So the choice is not "configure `@x402/evm` for chain 1990". It is: write a QIE scheme. This is also the originality story and it lines up with the hackathon's "mainnet contract" requirement.

## 3. Recommended design: `QieAgentGate` + a custom `exact` method (DESIGN)

One small contract is the payment rail AND the PRD section 6.5 permission system. QUSDC only needs `approve`, which every ERC-20 has.

### 3.1 Roles

- **Owner**: a wallet that holds QUSDC and approves the Gate once (`QUSDC.approve(gate, cap)`). The approval is the hard ceiling of exposure.
- **Delegate**: an address that may spend the owner's funds under a policy, by signing an EIP-712 payment intent. Two kinds: the owner itself (a wallet-capable agent or the Studio Test Console) and an **agent key** (a throwaway EOA generated for an agent, never funded, so leaking it is bounded by the policy).
- **Payee**: the action publisher's address (`payTo`).
- **Relayer/facilitator**: the Studio backend. Pays gas, submits `pay()`. It cannot change amount, recipient or token (they are signed) and cannot spend without a valid signature plus policy.

### 3.2 Contract surface (sketch for the builder, not final code)

```
struct Policy {
  bool    active;
  uint48  expiresAt;          // 0 = no expiry
  uint128 perTxLimit;         // token atomic units
  uint128 periodLimit;        // per window
  uint32  periodSeconds;      // e.g. 86400
  bool    payeeAllowlistOn;
}
mapping(address owner => mapping(address delegate => mapping(address token => Policy))) policy;
mapping(address owner => mapping(address delegate => mapping(address token => Spent{uint64 windowStart; uint128 amount}))) spent;
mapping(address owner => mapping(address delegate => mapping(address payee => bool))) payeeAllowed;
mapping(address owner => mapping(bytes32 nonce => bool)) usedNonce;

setPolicy(delegate, token, Policy)      // msg.sender = owner
revokePolicy(delegate, token)           // msg.sender = owner; also pause-all `revokeAll(delegate)`
setPayee(delegate, payee, bool)
pay(Intent i, bytes sig)                // anyone can relay
  // Intent { owner, delegate, token, payTo, amount, resourceId(bytes32), nonce(bytes32), validAfter, validBefore }
  // EIP-712 signed by `delegate`; if delegate == owner no Policy row is needed (owner self-pays)
  // checks: time window, nonce unused, policy active & not expired, amount <= perTxLimit,
  //   rolled window spent + amount <= periodLimit, payee allowlist, signer == delegate
  // effect: SafeERC20.transferFrom(owner, payTo, amount); emit Paid(owner, delegate, token, payTo, amount, resourceId, nonce)
```

- `resourceId = keccak256(actionId, requestHash)` binds a payment to one action call, so a replay against another action fails and the history can join payments to executions.
- Events (`PolicySet`, `PolicyRevoked`, `Paid`) are the audit log the History and Analytics screens can read without a private database.
- No upgradeability, no admin, no pause key. A smaller trust surface is a better story than an upgradeable "admin" contract. Provide `revokeAll` for owners.
- Build constraints from doc 01: solc 0.8.24, `evm_version = "shanghai"`, OpenZeppelin 5.0.x/5.1.x (`SafeERC20`, `EIP712`, `ECDSA`; no transient-storage guard), `nonReentrant` via the classic storage guard.
- Fee-on-transfer or rebasing tokens: QUSDC and WQIE are plain. Allowlist tokens in the Studio UI instead of trusting arbitrary ERC-20s.

### 3.3 Wire format (SPEC-compatible)

PaymentRequirements for QIE:

```
{ "scheme": "exact", "network": "eip155:1990",
  "asset": "0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5",
  "amount": "10000",                       // 0.01 QUSDC, 6 decimals
  "payTo": "<publisher address>", "maxTimeoutSeconds": 120,
  "extra": { "assetTransferMethod": "qie-gate", "gate": "<QieAgentGate address>",
             "name": "QieAgentGate", "version": "1", "resourceId": "0x..." } }
```

Payload: `{ "intent": {...}, "signature": "0x..." }`. `/verify` = signature recovers to `delegate`, time window, nonce unused (`eth_call usedNonce`), balance and allowance of owner >= amount, policy admits it (simulate `pay` with `eth_call`). `/settle` = send `pay()` from the relayer key, wait for 1 confirmation (about 3.6 s), return `{ success, transaction, network: "eip155:1990", payer }`; on timeout return `settlement_pending` with the hash. `GET /supported` lists the scheme and the relayer address. Keep the facilitator as an in-process module with exactly these three entry points so it could be split into a service later; do not add a network hop for the hackathon.

`extra.assetTransferMethod: "qie-gate"` is a custom value. Spec only lists `eip3009`, `permit2`, `erc7710`; the reserved key permits custom values but stock `@x402/evm` clients will reject it. Build a QIE client scheme (and use `@x402/core` types and header encoding so the protocol envelope is still genuine x402). Whether `@x402/core` exposes stable scheme interfaces (`SchemeNetworkClient`/`Server`/`Facilitator`) with these exact names is UNVERIFIED; the first x402 ticket should read `node_modules/@x402/core` types before committing to an adapter, and fall back to hand-written header handling (about 150 lines) if the interfaces are awkward.

### 3.4 Two ways an agent pays (assumption, drives scope)

| Path | Who signs | Client | MVP? |
|---|---|---|---|
| A. Wallet-capable agent / Test Console | the caller's own wallet (QIE Wallet popup via `eth_signTypedData_v4`) or a CLI key | Studio Test Console, `examples/agent-cli` | **Yes (the demo)** |
| B. Managed agent key for chat clients (Claude, Cursor) that cannot sign | an agent key held by Studio, limited by an on-chain Policy | MCP bearer connection | P1 stretch; custody of a bounded key is the trade-off |

Path A proves real x402 end to end. Path B is what makes paid actions usable from a plain MCP client, so build it only after A works and say clearly in the UI that the key is custodial and capped by an on-chain policy the owner can revoke.

### 3.5 Component-to-contract mapping

- **x402 Payment component** (incoming price on a published action): publisher sets price, token, access rule; the runtime returns a 402 requirement and settles via the Gate before running downstream nodes.
- **Token Transfer component** (outgoing): executes `pay()` with the Studio executor as delegate under the owner's Policy, or returns "approval required" if the amount exceeds `perTxLimit`. Never holds user keys.
- **DEX Swap component**: quote with router `getAmountsOut` (VERIFIED callable). Execution needs the owner's own wallet signature for the swap tx (the Gate only does ERC-20 `transferFrom` to a payee), so MVP shows a quote and a prepared transaction for the wallet to sign (the "requires approval" state in PRD 6.5). Router address in doc 01.
- **QIE Wallet component**: resolves the caller's address, reads balances, shows policy status.
- Native QIE is not payable through the Gate. "QIE" payments use WQIE (official `0x0087...9139`); wrapping is a user step. PRD says "QUSDC atau QIE"; ship QUSDC first.

## 4. Threats to design against (DESIGN, for the contract and facilitator tickets)

1. Replay across chains/contracts: EIP-712 domain with chainId 1990 and the Gate address; nonce per owner.
2. Cross-action replay: `resourceId` in the intent, checked by the server against the action it is about to run.
3. Front-running `pay()` by a third party: harmless, the funds go to `payTo` regardless of submitter; the relayer must treat "already used nonce" as success if the Paid event matches.
4. Relayer key compromise: it can only submit signed intents; it holds only gas money. Fund it with a few QIE.
5. Allowance abuse: an unlimited approval plus a leaked agent key is bounded by `periodLimit`; UI must recommend a capped approval and show the live exposure (approval vs policy).
6. Reorgs: wait for confirmation(s) before running the action result delivery; QIE finality claims of 1-2 s are CLAIMED, use 1 confirmation and 3.6 s as the working number.
7. Double delivery: an idempotency key on executions (`resourceId` unique) so a retried HTTP call cannot run the paid action twice.
8. Token spoofing: an allowlist of asset addresses, never accept a token address from the caller. Beware the lookalike WQIE in doc 01.

## 5. Open items for the builder spike

1. Does QIE Wallet render the EIP-712 `Intent` readably and sign with `verifyingContract` = the deployed Gate on chain 1990? (docs say yes.)
2. `@x402/core` scheme interfaces: reuse or hand-roll.
3. `forge verify-contract` against Blockscout 7.0.2 (otherwise upload standard-json through the explorer UI).

## Sources

- x402 spec v2: https://raw.githubusercontent.com/x402-foundation/x402/main/specs/x402-specification-v2.md
- Exact EVM scheme: https://raw.githubusercontent.com/x402-foundation/x402/main/specs/schemes/exact/scheme_exact_evm.md
- docs index and pages: https://docs.x402.org/llms.txt, /core-concepts/network-and-token-support.md, /core-concepts/http-402.md
- `@x402/mcp` README: https://raw.githubusercontent.com/x402-foundation/x402/main/typescript/packages/mcp/README.md
- npm registry checks on 2026-11-19 (`npm view`) for package versions and peer deps
- On-chain probes: see doc 01
