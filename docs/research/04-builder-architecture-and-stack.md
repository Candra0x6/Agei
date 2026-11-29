# 04 - Visual builder, execution engine and stack

Researched 2026-11-19. Package versions VERIFIED with `npm view` on that date. Architecture is DESIGN (recommendation), sized for the 2026-11-30 deadline.

## 1. Stack decision (all versions from the npm registry, 2026-11-19)

| Concern | Choice | Version | Why |
|---|---|---|---|
| App framework | Next.js App Router | 16.4.6 (React 19.3.1) | one deployable for UI, API, MCP route, facilitator. The repo `AGENTS.md` warns Next differs from training data: read `node_modules/next/dist/docs/` before coding and use the `work:nextjs-app-router` skill |
| Language | TypeScript strict | 7.0.2 shown on npm; wagmi needs >=5.9.3. Builder must check that tooling (Next, Vitest, Drizzle) accepts TS 7 and otherwise pin 5.9.x | |
| Canvas | `@xyflow/react` (React Flow) | 13.0.2, peers react >=18, MIT | custom nodes, `Handle`, `isValidConnection`, minimap, drag-from-sidebar example. No reason to write a canvas |
| EVM client | `viem` 2.58.1 + `wagmi` 3.7.11 (+ `@tanstack/react-query` 5.108.0) | | QIE Wallet guide shows `defineChain` + `injected()`; chain 1990 is custom so define it, never rely on a built-in chain list |
| Contracts | Foundry (installed: forge 1.8.3, anvil) + OpenZeppelin 5.1.x | OZ latest is 5.6.1 | QUSDC itself is OZ 5.1 compiled for evm berlin, proof that 5.1 runs here. Pin 5.1.x and compile `evm_version = "shanghai"` (doc 01). Hardhat 3.22 is the alternative the QIE docs use; Foundry is faster and already installed |
| MCP | `mcp-handler` 2.4.0 + `@modelcontextprotocol/server` 2.4.0 + `@modelcontextprotocol/client` 2.4.0 | | doc 03 |
| x402 | `@x402/core` 2.31.0 types and header codec; own QIE scheme | | doc 02 |
| DB | Postgres + Drizzle ORM 0.45.4 + `drizzle-kit` 0.31.11 | | typed schema, migrations in repo. Host: Supabase Postgres (Supabase skill is installed; its MCP needs authentication) used only as a database, not for Auth |
| Auth | wallet sign-in: server nonce + `personal_sign` + `jose` 6.2.18 session cookie | | PRD "Registrasi dan akses akun". Email/password adds nothing for a wallet product. `siwe` 3.0.0 is optional |
| State (canvas) | `zustand` 5.1.0 | | React Flow's recommended pattern |
| Styling | Tailwind 4.3.5 with CSS-variable tokens from doc 05; Radix primitives (via shadcn 4.23.0 CLI) restyled | | shadcn defaults are generic; use only for accessible dialog/select/tabs/tooltip behaviour |
| Motion | `motion` 14.14.0 for UI, `gsap` 3.15.1 only for the landing hero if needed | | skills: `work:motion-react`, `gsap-react`; keep the builder UI motion minimal |
| Tests | Vitest 5.1.1 (engine, facilitator, schemas), Foundry tests (Gate), Playwright 1.65.1 or the repo's `browser-cdp` for one end-to-end | | |
| Hosting | Vercel (app, MCP route, relayer) | | Vercel MCP is connected (deploy, logs). Railway MCP is also connected, a fallback if a long-lived worker is needed |

Version note: several of these are very new majors (Next 16, React 19.3, TS 7, Vitest 5, wagmi 3, mcp 2.x). The first ticket must install, typecheck and deploy an empty app to Vercel before anything else, so version incompatibilities surface on day one, not day nine.

## 2. System shape

```mermaid
flowchart LR
  subgraph Browser
    UI[Studio UI: Dashboard, Builder, Connect, History]
    W[QIE Wallet EIP-1193]
  end
  subgraph Vercel[Next.js app]
    API[Route handlers: auth, actions, publish, connections, history]
    ENG[Execution engine: run graph]
    MCP[MCP route /api/mcp/owner/action]
    REST[REST twin /api/a/owner/action x402 HTTP]
    FAC[In-process facilitator: verify, settle, supported]
  end
  DB[(Postgres)]
  subgraph QIE[QIE mainnet 1990]
    GATE[QieAgentGate]
    QUSDC[QUSDC]
    DEX[QIEDEX router]
    ID[QIE ID records]
  end
  AGENT[Agent: Claude Code, agent-cli, any MCP client]
  QMCP[mcp.qie.digital read-only]
  EXT[External HTTPS APIs]
  UI --> API
  UI <--> W
  W -->|approve, setPolicy, sign intents| GATE
  AGENT -->|tools/call + bearer| MCP
  AGENT -->|HTTP + PAYMENT-SIGNATURE| REST
  MCP --> ENG
  REST --> ENG
  ENG --> FAC
  FAC -->|pay via relayer key| GATE
  GATE -->|transferFrom| QUSDC
  ENG -->|getAmountsOut| DEX
  ENG --> QMCP
  ENG --> EXT
  API --> DB
  ENG --> DB
```

Single deployable on purpose. Everything that can be a module in one repo stays a module. Extract the facilitator only if time remains.

## 3. Domain model (names to reuse; glossary seed)

```mermaid
erDiagram
  OWNER ||--o{ ACTION : creates
  ACTION ||--o{ ACTION_VERSION : "publishes as"
  ACTION_VERSION ||--o{ EXECUTION : runs
  OWNER ||--o{ CONNECTION : issues
  CONNECTION }o--o{ ACTION : "scoped to"
  OWNER ||--o{ POLICY_MIRROR : "caches on-chain"
  ACTION_VERSION ||--o| PRICING : prices
  EXECUTION ||--o{ NODE_RUN : traces
  EXECUTION ||--o| PAYMENT : settles
  OWNER ||--o{ SECRET : stores
```

- `OWNER`: wallet address (lowercase), nonce, created_at.
- `ACTION`: slug unique per owner, name, description, status `draft | published | paused`, current draft graph (JSON), current published version id.
- `ACTION_VERSION`: immutable snapshot: graph JSON, input/output JSON Schema, pricing, policy refs, version number.
- `CONNECTION`: bearer key hash, prefix, scopes, expiry, last used, revoked_at.
- `EXECUTION`: action version, caller (connection id or payer address), idempotency key, status, started/finished, error code, redacted input/output summary, tx hash if any. `NODE_RUN`: per node status, duration, redacted I/O.
- `PAYMENT`: resource id, payer, payTo, token, amount, tx hash, status `verified | settled | pending | failed`.
- `POLICY_MIRROR`: read-through cache of on-chain Policy for display; the chain is the source of truth and every enforcement decision reads or simulates the chain.
- `SECRET`: owner-scoped encrypted values for API Request nodes (AES-GCM with an env master key; never returned to the client).
- Events from the Gate (`Paid`, `PolicySet`, `PolicyRevoked`) are re-readable from the chain, so Analytics can be rebuilt without trusting the DB.

## 4. Action graph and engine contract

```
ActionGraph = { version: 1, nodes: Node[], edges: Edge[] }
Node  = { id, type: NodeType, position, config: unknown /* validated per type */ }
Edge  = { id, source, sourceHandle?, target, targetHandle? }
```

- Exactly one `trigger` node (the agent request; defines the input schema), at least one `respond` node (defines the output). Everything between is a component node. Edge handles carry typed values; `Condition` has `true` and `false` handles.
- Engine semantics (keep them boring so they are testable): validate graph (acyclic, single trigger, all required config present, every referenced secret exists), topologically order, run nodes with per-node timeout and shared run budget, each node returns `{ ok, output } | { ok: false, code, message }`; templating `{{trigger.amount}}`, `{{nodeId.output.field}}`, `{{secret.NAME}}` resolved by a pure function with no `eval`. No loops in MVP (DAG only), no parallel branches beyond fan-out of independent branches.
- Highest test seam (propose to the user): `execute(graph, input, ctx) -> { status, output, trace }` with chain and HTTP injected through a `Ports` interface (rpc, fetch, mcpClient, clock, facilitator). One seam covers the engine, every component, the permission rejection path and the paid path.

### Component catalog (PRD 6.3) mapped to reality on QIE

| Component | What it does on QIE | MVP | Needs |
|---|---|---|---|
| Trigger (agent request) | declares inputs, auth, price | P0 | (not in PRD list, required) |
| Respond | declares outputs | P0 | |
| API Request | GET/POST HTTPS with template, SSRF guard, secrets | P0 | doc 03 section 5 |
| Condition | compare values; optional oracle read | P0 | oracle addresses UNVERIFIED (doc 01) |
| x402 Payment | price + token + access rule; runs Gate verify/settle before downstream nodes | P0 | doc 02 |
| QIE Wallet | caller address, balances (QUSDC, WQIE, QIE), policy status | P0 | RPC reads |
| QIE ID | resolve and match `name.qie`; Trust Score shown as unavailable | P1 | `mcp.qie.digital` (verified live) |
| MCP Connector | call a remote MCP tool | P1 | `@modelcontextprotocol/client` 2.4.0; demo target is the QIE MCP server |
| Token Transfer | `pay()` through the Gate under the owner's Policy, "approval required" over limit | P1 | doc 02 |
| DEX Swap | quote via router `getAmountsOut`; prepared tx for wallet signing | P1 (quote) / P2 (execute) | router 0x08cd...53ef observed, thin liquidity |

Ship P0 with real behaviour before P1 appears on the palette. A palette tile whose node does nothing real is worse than a missing tile ("real UI only": changes must land in real connected screens, no off flags).

## 5. UI map (PRD section 8 to routes)

`/` landing, `/signin` (wallet connect + sign), `/app` dashboard, `/app/actions/[id]` builder (canvas + palette + config drawer + test console + publish stepper), `/app/actions/[id]/permissions`, `/app/actions/[id]/connect`, `/app/library`, `/app/history`, `/app/analytics`, `/app/settings`. Component Details is the config drawer, not a page. Publish is a 6-step stepper mirroring PRD 6.8: completeness check, review permissions and pricing, run test, publish, copy endpoint, connect.

## 6. Auth and wallet flow (DESIGN)

1. Detect provider via EIP-6963 `rdns: me.qiewallet`, fall back to `window.qie` then `window.ethereum`. Prompt to switch/add chain 1990 on user action.
2. `POST /api/auth/nonce {address}` returns a nonce; the client signs a human-readable message (domain, address, chain 1990, nonce, issued-at, expiry) with `personal_sign`; `POST /api/auth/verify` recovers the signer with viem `verifyMessage`, sets an httpOnly, SameSite=Lax, 12 h `jose` JWT cookie, rotates the nonce.
3. Mutating routes check the cookie and ownership of the action; MCP routes use bearer keys only (never the cookie).
4. On `accountsChanged` the client drops the session and re-prompts. Never rely on a `disconnect` event (doc 01).

## 7. Deployment and operations

- Env: `RELAYER_PRIVATE_KEY` (a fresh key funded with a few QIE, used only for `pay()`; never the deployer key), `GATE_ADDRESS`, `QIE_RPC_URLS` (comma list, use rpc1 then failover through rpc2..5), `DATABASE_URL`, `SESSION_SECRET`, `MASTER_KEY` for secrets. Use `vercel:env` / `vercel:env-vars`.
- Relayer nonce safety on serverless: one tx at a time per relayer key, serialised with a Postgres advisory lock around read-nonce-and-send; on contention queue or return `settlement_pending`. A second relayer key doubles throughput if needed.
- RPC hygiene: explicit timeouts, round-robin failover, no `eth_createAccessList`, no Multicall3, batch with `Promise.all`.
- Contract deployment is a one-time irreversible mainnet action: fork-test first, deploy from a dedicated deployer key, record the address and tx in the README, verify source on the explorer, and have the user (not an agent) run the final `forge script --broadcast`. Agents prepare and rehearse on the anvil fork; they do not hold or request the user's keys.
- Observability: execution rows are the audit trail; add `vercel:custom-metrics` only if time.

## 8. Risks (ordered by schedule impact)

1. 11 days. Cut line: P0 only (see spec). Landing polish, library templates, analytics charts and DEX execution are the first things to drop.
2. Mainnet-only: every payment test spends real QUSDC; use 0.001-0.01 QUSDC prices and a fork for CI.
3. Four novel integrations at once (QIE scheme, mcp 2.x, React Flow 13, wagmi 3). Spike each in T00/T01 before building features on top.
4. "AI-generated with minimal effort" disqualifier: keep PRs reviewable, write a README that explains the Gate design and threat model, show the Foundry tests. This is the best evidence of real engineering.

## Sources

- npm registry (`npm view`) 2026-11-19 for every version above
- https://reactflow.dev/learn (React Flow 13, MIT, custom nodes/handles/validation, SSR page)
- https://github.com/vercel/mcp-handler
- QIE Wallet integration guide, docs 01-03 of this folder
