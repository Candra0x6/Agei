# 03 - Publishing actions as MCP tools and connecting agents

Researched 2026-11-19. VERIFIED = observed today (npm registry, spec text, live probe). CLAIMED = read in docs. NOT RE-VERIFIED = general knowledge not re-checked today.

## 1. Protocol state (VERIFIED from the spec changelog)

Source: https://modelcontextprotocol.io/specification/2026-07-28/changelog

Current spec revision is **2026-07-28** (previous 2025-11-25). What matters for a hosted action server:

- **Stateless.** No `initialize` handshake, no `Mcp-Session-Id`. Every request carries `io.modelcontextprotocol/protocolVersion` and client capabilities in `_meta`. Servers MUST implement `server/discover`. This fits serverless (Vercel) perfectly: no sticky sessions, no Redis.
- Streamable HTTP is the transport; SSE resumability and GET streams are gone (`subscriptions/listen` replaces them); HTTP+SSE is deprecated. POSTs carry `Mcp-Method` and `Mcp-Name` headers.
- `tools/list` results need `ttlMs` and `cacheScope`, and SHOULD be deterministic in order. Results carry `resultType`.
- Multi Round-Trip Requests replace server-initiated requests; relevant for "approval required" (return `input_required`, client retries with the human's answer). A good fit for PRD 6.5 "persetujuan pengguna", but client support is UNVERIFIED, so do not depend on it for MVP.
- Auth: OAuth 2.1 with `iss` validation (RFC 9207); Dynamic Client Registration is deprecated in favour of Client ID Metadata Documents. Building a full OAuth authorization server is NOT hackathon-sized.
- Older clients still speak 2025-era stateless Streamable HTTP and the QIE server itself answered `initialize` with 2025-06-18, so the ecosystem is mixed. Serve both.

## 2. Library choice (VERIFIED via `npm view`, 2026-11-19)

| Package | Version | Note |
|---|---|---|
| `mcp-handler` | 2.4.0 | Vercel's Next.js adapter. 2.x serves 2026-07-28 natively and older clients statelessly from the same route; `redisUrl`, `basePath`, `maxDuration`, SSE options removed |
| `@modelcontextprotocol/server` | 2.4.0 | required by `mcp-handler@2` with `zod@^4.2`, Node 20+ |
| `@modelcontextprotocol/client` | 2.4.0 | for the engine's MCP Connector node and tests |
| `@modelcontextprotocol/sdk` | 1.32.2 | the v1 SDK; `mcp-handler@1` and `@x402/mcp@2.31` depend on it |
| `zod` | 4.6.7 | |

Recommended: **`mcp-handler@^2` + `@modelcontextprotocol/server@^2`**, and write the x402 payment step ourselves (doc 02), because (a) `@x402/mcp` is pinned to SDK v1 and would pull a second MCP SDK and (b) stock x402 schemes do not work with QUSDC anyway. Keep the payment transport identical to `@x402/mcp` (`_meta["x402/payment"]` request, `_meta["x402/payment-response"]` result, unpaid call returns `PaymentRequired` in an `isError` tool result with `structuredContent`) so a future switch costs nothing. Whether the v2 server handler context exposes the request `_meta` is UNVERIFIED; mcp-handler docs show `ctx.http?.authInfo`. Spike item (ticket 05): read the v2 types before wiring the paid path. Fallback that avoids the question entirely: carry the payment in an HTTP header on the MCP request (`PAYMENT-SIGNATURE`) read in the route wrapper.

Route shape (CLAIMED from the mcp-handler README): `app/api/mcp/[slug]/route.ts` exporting the handler as GET and POST; wrap with `withMcpAuth(handler, verifyToken, { required: true, requiredScopes, resourceMetadataPath })`; `verifyToken(req, bearer)` returns `{ token, scopes, clientId, extra }`; tools read it from `ctx.http?.authInfo`. GET/DELETE session routes return 405 by design. `/.well-known/oauth-protected-resource` is served by `protectedResourceHandler`.

## 3. How a visual action becomes an MCP tool (DESIGN)

- Publishing an action creates an immutable **action version** (graph JSON snapshot, input schema, output schema, price, policy). The MCP server for an owner or a single action lists one tool per published, non-paused action version.
- Tool metadata is generated from PRD 6.4 fields: `name` = slug (stable, `[a-z0-9_]{1,64}`), `description` = action description + a machine-readable line for price and permissions ("costs 0.01 QUSDC per call, requires approval above 5 QUSDC"), `inputSchema` = JSON Schema from the Trigger node's declared inputs (the same Zod/JSON Schema object the runtime validates with), `outputSchema` from the final node, annotations `readOnlyHint` derived from whether any node writes (transfer/swap) and `openWorldHint` true if an API Request node exists.
- Endpoints: `https://<host>/api/mcp/<ownerSlug>` (all of an owner's published actions) and `https://<host>/api/mcp/<ownerSlug>/<actionSlug>` (one action). Plus the REST twin `POST /api/a/<ownerSlug>/<actionSlug>` that speaks pure HTTP x402 (`402` + `PAYMENT-REQUIRED`). Both call the same executor.
- Never let the tool input become a code path: inputs are validated against the schema, then substituted only into declared template slots of nodes.

## 4. Credentials and "Connect Agent" (PRD 6.7)

- MVP credential: **per-connection bearer API key**, format `qas_live_<random 32 bytes base64url>`, shown once, stored as SHA-256 hash with prefix, scopes `["action:<id>:run"]` or `["owner:<id>:run"]`, optional expiry, last-used timestamp, revoke and regenerate buttons. Exactly the PRD's "membuat ulang atau mencabut kredensial".
- Config the Connect page must emit (CLAIMED from https://code.claude.com/docs/en/mcp):
  - Claude Code: `claude mcp add --transport http <name> <url> --header "Authorization: Bearer <key>"`
  - `.mcp.json`: `{ "mcpServers": { "<name>": { "type": "http", "url": "<url>", "headers": { "Authorization": "Bearer ${QAS_KEY}" } } } }`
  - Setting your own `Authorization` header disables Claude Code's OAuth fallback; the docs warn the token is not validated at add time, so the Connect page needs a "Test connection" button that makes a real `tools/list` call and shows 401 vs OK.
- Other clients (Cursor, VS Code, Windsurf, Gemini CLI, Claude Desktop): NOT RE-VERIFIED today. Cursor and VS Code accept a URL plus headers in their MCP JSON in general; Claude Desktop and claude.ai custom connectors historically need OAuth or the `mcp-remote` bridge. Ship snippets for Claude Code and a generic `mcp-remote`/curl block, label the rest "untested", and make the **MCP Inspector** test (`npx @modelcontextprotocol/inspector`, NOT RE-VERIFIED) plus our own Test Console the acceptance tests. Answer to PRD 12 Q6 (priority client): Claude Code first, because it is the one with a verified bearer header path.
- Security: constant-time hash compare, per-key rate limit (token bucket in Postgres or Vercel firewall/WAF rules), body size cap, structured audit log, redact secrets from History (PRD 6.10), CORS locked to known origins for the Studio UI while MCP routes allow any origin but require the bearer.

## 5. Execution engine constraints that come from this transport

- A tool call must answer inside the function time limit. Plan for a linear/branching DAG with a hard per-run budget (for example 25 s wall time, 8 nodes, 1 MB payload) and fail with a typed error, not a hang. Vercel function duration limits are plan-dependent; read the current limits with the `vercel:vercel-functions` skill before choosing numbers (NOT RE-VERIFIED).
- Chain waits: one confirmation is about 3.6 s on QIE, so a run with one on-chain step fits easily; two sequential settled transfers is the practical maximum for a synchronous call.
- **API Request node is an SSRF hole by default.** Block private, loopback, link-local and metadata IP ranges after DNS resolution, cap redirects and response size, allow http(s) only, and strip user-supplied `Authorization` from logs. Secrets referenced as `{{secret.NAME}}`, stored encrypted per owner, never rendered in the UI or History.
- **MCP Connector node** calls other MCP servers with the engine's `@modelcontextprotocol/client` (v2.4.0). Demo target that exists today and needs no key: `https://mcp.qie.digital/mcp` (6 read-only tools, doc 01). Treat tool output as untrusted data (prompt-injection hygiene): it is passed on as values, never executed or interpolated into other nodes' code.
- Idempotency: executions keyed by `(actionVersionId, idempotencyKey)`; paid calls keyed by x402 `resourceId`/nonce, so a retry never double-charges or double-runs.

## 6. Testing the connection without a third-party client

- Test Console in the Studio (browser): runs `tools/list` and `tools/call` against the real published endpoint with the real bearer, and signs the x402 intent with the connected QIE Wallet. This is both the PRD "Menguji workflow" and the demo.
- `examples/agent-cli` (Node, `@modelcontextprotocol/client` + viem): reads a private key from env, calls a paid action, pays through the Gate, prints the tx hash and explorer link. This is the "autonomous agent" for the track and for the demo video.

## 7. Risks

1. `mcp-handler@2` and `@modelcontextprotocol/server@2` are new majors; docs are README-level. Budget a spike. Pin exact versions.
2. v2 `ctx` shape for `_meta` (see above).
3. No OAuth means no one-click claude.ai connector. Say so in the PRD answer; promise it for Phase 2.
4. Paid actions from chat clients that cannot sign need the managed agent key (doc 02, path B). Without it, Claude Code users can only run free actions, and paid ones from the CLI/Console.

## Sources

- https://modelcontextprotocol.io/specification/2026-07-28/changelog
- https://github.com/vercel/mcp-handler and docs/AUTHORIZATION.md
- https://code.claude.com/docs/en/mcp (first 100k of 157k characters read)
- https://docs.x402.org/guides/mcp-server-with-x402.md and the `@x402/mcp` README
- npm registry checks 2026-11-19; live JSON-RPC probe of https://mcp.qie.digital/mcp
