# ui-b: Builder canvas, nodes, config drawer, Test Console (agent B)

Written 2026-11-19. **Nothing was run, tested or verified.** Per the user's "no need test" instruction I did not run typecheck, lint, tests, `next build`, a dev server, `browser-cdp`, `screen-nav` or `design-review`, and I took no screenshots. Everything below is code written by reading the existing types, the installed `@xyflow/react` 13.0.2 declaration files and the mock layer. Treat every claim as "built to spec, unexecuted". The click-through to run is `docs/ui-flow.md` section 6 (S05 to S12, F16, F19, F23, F26, F27, F30).

## Files created

Route
- `apps/web/src/app/studio/actions/[id]/page.tsx` (Server Component, async `params`, renders `BuilderScreen`; `metadata.title = "Builder"`).

Pure logic, `apps/web/src/lib/builder/` (with Vitest files written but never executed)
- `flow-types.ts` React Flow node/edge types (`FlowNode = Node<{config}, NodeType>`).
- `graph-flow.ts` `toFlowState`, `toGraph`, `graphsEqual`, `WIRE_EDGE_TYPE` (preserves `measured`, `selected` and object identity for unchanged nodes).
- `graph-ops.ts` `addNodeToGraph` (with auto-wire after the selected node), `connectNodes`, `removeNodesFromGraph`, `replaceNodeInGraph`, `nextNodeId`, `suggestPosition`, `seedConfig`.
- `summary.ts` node label, one-line mono summary, payment/permission/quote indicator.
- `config-form.ts` JSON-schema property reader (`schemaProperty`), label and issue helpers, key/value row helpers.
- `template-autocomplete.ts` `{{` trigger detection, filtering, insertion.
- `trace-model.ts` `traceFromEvents`, `deriveRunVisual`, `visualOfRun`, `summaryMessage`, `thinLiquidityOf`, `awaitsApproval`.
- `run-input.ts` Trigger inputs to a form model, input validation and coercion, sample addresses.
- Tests: `graph-flow`, `graph-ops`, `template-autocomplete`, `trace-model`, `config-form`, `run-input`, `summary` (`*.test.ts`).

Store, `apps/web/src/stores/builder/`
- `builder-store.ts` + `index.ts`: one Zustand store. Holds the React Flow nodes/edges and the committed `ActionGraph` (stable reference that changes only on a real commit: add, delete, connect, config edit, drag end, undo/redo). Also history (100 steps, config edits to the same node coalesce for 1.2 s), save status, conflict revision, refusal message, run visual state, fit request.

Builder UI, `apps/web/src/components/builder/`
- `builder-screen.tsx` (client entry: `DesktopGate`, loads the action and the catalog, skeleton, errors), `builder-workspace.tsx` (layout, conflict banner, empty-canvas card), `canvas.tsx`, `node-card.tsx`, `wire-edge.tsx`, `builder.css`, `node-icons.ts`, `palette.tsx`, `palette-dnd.ts`, `toolbar.tsx`, `save-status.tsx`, `completeness-panel.tsx`, `validation-context.tsx`, `config-drawer.tsx`, `config-fields.tsx`, `list-builders.tsx`, `template-input.tsx`, `refusal-notice.tsx`, `use-autosave.ts`, `use-builder-keys.ts`, `use-focus-node.ts`.

Test Console, `apps/web/src/components/console/`
- `test-console.tsx`, `trace-view.tsx`, `run-result.tsx`, `run-input-form.tsx`, `paid-run-panel.tsx`, `token-approval.tsx`, `use-test-run.ts`, `use-paid-run.ts`.

Memory note outside the repo: `/home/cn/.claude/agent-memory/me-frontend/reference-xyflow-13-controlled-flow-gotchas.md`.

## States built (by checklist id)

- S05 palette: all ten components from `useComponents`, grouped Core / QIE / Flow / Payments, each tile with description, `needs` chips and a `permission` chip; Trigger and x402 Payment tiles show a visible reason and are `aria-disabled` when already in the graph (click also raises the refusal notice).
- S06 add and configure: drag from a tile (HTML5 drag, `screenToFlowPosition`), or click a tile (placed to the right of the selected node and auto-wired to its first free output when valid). Selecting a node opens its settings panel (right overlay, not modal) generated from `configSchema` + `uiHints` for all ten types.
- S07 refusals, all with a visible reason (canvas notice at the top plus the Wires section of the drawer): second Trigger / second Payment (palette and drop), cycle, wire into Trigger, output to output, input to input, Condition branch reuse, payment after work, wire out of Respond, self loop, already connected. "Wire into Trigger" and "out of Respond" are reachable by dragging because the Trigger has a dashed ghost input handle and Respond a dashed ghost output handle that always refuse. The drawer also has a keyboard path: per output, a "Connect to a node" select and per-wire remove buttons.
- S08 undo/redo (toolbar and Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y outside text fields), delete selected node or wire (toolbar and Delete/Backspace), delete from the drawer, replace with another type (keeps wires that are still valid, toast says how many were dropped), fit view, autosave chip (Saved / Unsaved changes / Saving / Not saved + Retry / Conflict), edits flushed on unmount, `beforeunload` guard while dirty, state restored from the server draft on load.
- S09 completeness panel (left column, collapsible): live `validateGraph` problems and `secret_unknown` warnings; each item focuses its node (select + fit view); `no_trigger` / `no_respond` items offer an Add button. The toolbar shows Complete or "N problems". Nodes show problem and warning badges.
- S10, S11 Test Console (bottom panel, collapsible, opened by the toolbar "Test console" button or by running): input form from the Trigger inputs (address validation, "Use a funded wallet" and "Use an empty wallet" chips ending `a1` and `a0`), dry run default, live trace with node status, duration, redacted input/output, skipped branches, the simulated payment line ("Simulated, would charge 0.010000 QUSDC. Nothing moves in a test run."), the executing node highlighted on the canvas with a dashed outline and a running wire dash, final result JSON or a typed error through `describeError` with the code tag, Stop, and re-run. The autosave is flushed before every run because the mock runs the server draft.
- S12 "Run with payment" (owner self-pay): first call returns the price, then an authorization card with Pay, To, From, Network, Valid for, Request id and the Gate line, wallet-network guard with Switch network, "Sign and pay" (mock wallet prompt through `signTypedData`), second call with the payment, success shows "Payment settled" with Amount and a mode-aware `TxLink`. Wallet rejection, `settlement_pending` (card with the tx hash and an automatic check every 2 s, up to 6 checks, then a manual "Check again"), and every typed fault (F23: `intent_expired`, `replayed_nonce`, `resource_mismatch`, `invalid_signature`, `unsupported_token`, `wrong_network`, `settlement_failed`) plus `no_allowance`, `insufficient_balance` (with an Open Permissions link) and `rate_limited` (F27) appear as `ErrorState` with a retry when `describeError` says it is retryable. Run with payment is disabled, with a reason, when the graph has no x402 Payment node.
- F16 invalid graph: problem badges on nodes, completeness list, Run buttons disabled with "Fix N problems in the completeness list before running."
- F19 draft conflict: on a 409 the autosave stops and a warning banner offers "Reload the latest" (refetches the action and adopts its graph) or "Keep my version" (adopts `details.currentRevision` and saves over it).
- F26 node faults: failing node shows the typed error with code, the engine message and the hint, in the trace and in the result block with a "Show <node>" button.
- F30 narrow: `DesktopGate` shows `DesktopNotice` below 900 px with links to Dashboard, Publish, Connect, Pricing (the permissions tab), History.
- P1: Token Transfer `approval_required` in a dry run shows an "Approval needed" card (token, amount, recipient, network); it simulates the transfer, opens the wallet prompt, waits for the receipt and re-runs the dry run with `approvals`. DEX quote shows a "Thin liquidity" warning with the price impact and the "quote, not a swap" label.
- "Insert the Wallet Insight example": in the toolbar (when the graph is empty or the action looks like wallet-insight, with a confirm when the graph is not empty) and in the empty-canvas card.
- Drawer content per type: Trigger inputs-builder, Respond fields-builder, API Request method / URL / headers record builder / body / response type / timeout, QIE Wallet address and token checklist, QIE ID name plus the disabled Trust Score row "Not available on QIE yet" (never a number), x402 Payment amount with six-decimal preview, token fixed to QUSDC (disabled), pay to owner or another address, Condition with the eight operators (right side disabled for `exists`), MCP Connector with "Use the QIE MCP server" preset, tool select for the preset, arguments builder and secret picker (names from `useSecrets`, link to Settings when none), Token Transfer and DEX Swap with their permission notes. Every field has inline zod validation from `parseNodeConfig`, template autocomplete (`listTemplateTokens`, combobox/listbox pattern, "{ }" insert button), node rename (`config.title`) and note (`config.note`), the node reference id with copy.
- Motion: node settle 150 ms, wire draw (length measured once into a CSS variable), running dash only while a run is active and only on the wire entering the executing node, all disabled by the `prefers-reduced-motion` media rule and by a `data-motion="reduced"` flag set from `matchMedia`; fit-view durations are 0 under reduced motion. Ledger texture behind the canvas at the shared 5.5 % default.

## Exported for agent C

`@/components/console/trace-view` exports `TraceView` (a client leaf with no store or port dependency):

```
TraceView({ runs: NodeRun[]; runningNodeId?: string | null; titles?: Record<nodeId, label>;
            pendingNodeIds?: string[]; emptyLabel?: string; onSelectNode?: (nodeId) => void; className? })
```
It renders an ordered list with type, title, status pill, duration, the simulated or awaiting-payment line, typed node errors, the thin-liquidity warning and collapsible redacted Input / Output. Feed it `ExecutionDetail.trace` or live events. Helpers in `@/lib/builder/trace-model`: `traceFromEvents(events)` returns `{ runs, runningNodeId, result }`. `@/components/console/use-test-run` is a drop-in streaming hook that, unlike `useRunTest`, returns an outcome from `run()` (`done`, `error` or `aborted`) so a flow can continue after it.

## Deviations and decisions

- I wrote `useTestRun` instead of using `useRunTest`: the paid flow needs the outcome (result, error or abort) of each call, and `useRunTest.run()` returns `null` for both abort and error. It repeats the same query invalidations.
- The settings panel is an inline right overlay, not the shared Radix `Drawer`, so the canvas stays interactive. Escape closes it.
- The Trigger and Respond ghost handles go beyond `handlesOf` (the saved graph never contains edges to them); they exist only to make the two refusal rules reachable by mouse.
- Headings inside the action frame use `h2` (Components, Completeness, Test console, node settings); `h3` below that.
- Palette tile and drawer descriptions use 13 px (`text-control`) as secondary text; body copy is 14 px, mono labels 11 px.
- Promote to shared (PM): `TemplateInput` (autocomplete input) and `RecordBuilder`/`NamedFieldsBuilder`/`InputsBuilder` in `components/builder`; the paid-run flow (`use-paid-run.ts`, `paid-run-panel.tsx`) overlaps with C's planned `<WalletAction>` (it signs typed data rather than sending a transaction, and `token-approval.tsx` sends a transfer). I did not depend on C's component.

## Things the reader should know before running

- Paid run success in the mock needs agent A to hold QUSDC and an allowance to the Gate: the `demo-ready` preset gives A 2 QUSDC and an allowance of 0.1; on `fresh` the run fails naturally with `no_allowance`, which is the intended F10 branch.
- The mock runs the saved server draft, so the console flushes autosave first and refuses to run (with a notice) when the save failed or conflicts.
- Visual run state on the canvas is cleared when the graph changes (a commit resets it), by design.

## Not built or known gaps

- No multi-node keyboard moves beyond React Flow defaults; no copy/paste of nodes; no node resize; no edge reconnect UI beyond delete and re-add.
- The completeness panel is a section of the left column, not a popover; the console height is fixed (clamped), not draggable.
- Settings panel does not move the viewport so the node stays visible when it sits under the panel (focus from the completeness list does center it).
- The paid-run precheck does not read exposure (balance, allowance) before asking the wallet to sign; it relies on the mock facilitator's typed errors.
- Token Transfer resume is offered for dry runs only (a paid run would need a second payment).
- No automated accessibility run, no reduced-motion emulation, no 1440 / 1024 / 390 screenshots (all cancelled by the revision).

## Risks I could not check without running (look here first if something breaks)

1. `@xyflow/react` 13.0.2 typing: `nodeTypes` is built with `Object.fromEntries` (typed loosely on purpose) and `NodeCard` is `memo`-wrapped; `NodeProps<FlowNode>` and the `ReactFlow` generics were inferred from the declaration files, not compiled.
2. `onNodesChange` / `onEdgesChange` are consumed as `NodeChangeset` / `EdgeChangeset` (`toArray()`, `applyTo()`) per the 13.0.2 declarations and the minified call site.
3. Connection refusals rely on `onConnectEnd` reporting `isValid === false` with `toNode` / `toHandle` set (read from `@xyflow/system` source).
4. React Flow `base.css` is loaded together with unlayered overrides in `builder.css`; check the canvas colours against the tokens and that the OS dark mode does not flip it (`color-scheme: light` is forced).
5. `react-hooks` 7 lint rules (set-state-in-effect, refs) were respected by design (the only render-time `setState` is the documented "adjust state while rendering" in `RecordBuilder`), but lint was not run.
6. Tailwind arbitrary values such as `h-[clamp(300px,46%,460px)]` and `data-[run=running]:outline-dashed` were not compiled.
7. TypeScript strictness: no `any`, no `@ts-ignore`, no non-null assertions, no comments were written (grepped), but `tsc` was never run.
