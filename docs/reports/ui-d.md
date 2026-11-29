# ui-d - Agent D report (History, Analytics, Settings, Library, Components)

Written 2026-11-19. **Nothing was run, tested or verified.** Per the user's "no need test" and the 03a revision note, I ran no typecheck, lint, test, `next build`, dev server, browser, screenshot or design review. Everything below was written by reading the existing types and components in `src/lib/**` and `src/components/**` and checking it against them by eye. Expect the first typecheck or lint run to find a few mistakes; treat every claim of "works" below as "written to work".

The only commands I ran were read-only: `cat`/`ls`/`grep` to read the repo, one `grep` that the new lucide icon names exist in the installed package, and two small in-place string edits of my own files (`python3`). No git command, no `.env*` access, no install.

## Files created or replaced (all inside the ownership map)

Routes (the S1 placeholders are replaced):
- `apps/web/src/app/studio/history/page.tsx` (Server Component, `Suspense` around the client screen, metadata)
- `apps/web/src/app/studio/analytics/page.tsx` (same pattern)
- `apps/web/src/app/studio/settings/page.tsx` (Server Component composing four client leaves)
- `apps/web/src/app/studio/library/page.tsx`
- `apps/web/src/app/studio/components/page.tsx` (Server Component, static catalog)
- `apps/web/src/app/studio/components/[type]/page.tsx` (async `params`, `notFound()` for an unknown type, `generateStaticParams` for the ten types, `generateMetadata`)

`src/components/history/`: `history-screen.tsx`, `history-screen-fallback.tsx`, `history-filters.ts` (pure URL <-> filter mapping), `history-filter-bar.tsx`, `history-results.tsx` (table from 768 px, cards below), `execution-drawer.tsx`, `node-trace.tsx`, `node-chips.tsx`, `format.ts`.
`src/components/analytics/`: `analytics-screen.tsx`, `analytics-screen-fallback.tsx`, `daily-chart.tsx` (SVG), `chart-math.ts`, `use-element-width.ts`.
`src/components/settings/`: `settings-section.tsx`, `wallet-card.tsx`, `secrets-panel.tsx`, `session-card.tsx`, `mock-data-note.tsx`, `report-error.ts`.
`src/components/library/`: `library-screen.tsx`, `my-action-card.tsx`, `template-card.tsx`, `template-dialog.tsx`.
`src/components/component-docs/`: `component-grid.tsx`, `component-detail.tsx`, `add-in-builder-link.tsx`, `needs-chips.tsx`, `permission-indicator.tsx`, `schema-fields.ts`.

## What I reused instead of writing

`PageContainer`, `PageHeader`; `Button`, `Field`, `Input`, `SimpleSelect`, `Dialog*`, `Drawer*`, `Table*`; `StatusPill`, `Amount`, `TxLink`, `AddressLink`, `EmptyState`, `ErrorState`, `Skeleton*`, `Banner`, `CodeBlock`, `CopyButton`, `ConfirmDialog`, `toast`; the hooks `useExecutions` (infinite), `useExecution`, `useActions`, `useAction`, `useAnalytics`, `useLibrary`, `useUseTemplate`, `useDuplicateAction`, `useSecrets`, `usePutSecret`, `useDeleteSecret`, `useSession`, `useWallet`; `describeError`, `ERROR_COPY`, `COMPONENTS`, `componentFor`, `defaultConfig`, `walletInsightGraph`, `qieNameResolverGraph`, `SECRET_NAME_PATTERN`, `formatQusdc`. No new dependency, no shared file edited, nothing imported from `@/mocks`.

## States built (by route)

History `/studio/history`
- Filters (action, status, payment, from, to) live in the URL (`action`, `status`, `paid=1|0`, `from`, `to`) and are read back from the URL, so a pasted URL reproduces the view. Invalid values are ignored. Dates are local-day boundaries. "Clear filters" and a reversed-range error on the To field.
- Loading skeleton; error with retry (full-page when nothing loaded, compact below the rows if "Load more" fails); empty ledger state when there is no history; separate "nothing matches" state with Clear filters.
- Table (md and up) and card list (below md) with time, action, caller, status (pill with text and icon, plus the human title and mono code on failures), node chips, payment pill, amount, tx link. "Load more" with cursor and a live count.
- Detail drawer deep-linkable by `?exec=<id>`: header, error banner with copy, node trace (numbered steps, per-node duration bar and value, skipped and simulated pills, node errors with title and hint, collapsible input and output), payment block (status, amount, payer, payee, tx link, network, block, resourceId with copy, and a plain "nothing was charged" line where it applies), input and output JSON, a note when `«secret:NAME»` markers are present. Its own loading skeleton and error (a bad id shows the `not_found` copy with retry).

Analytics `/studio/analytics`
- 7 d / 30 d toggle (`aria-pressed`, synced to `?range=30d`), four tiles in serif numerals (calls, success rate, revenue, payers), two monochrome SVG charts (calls as bars, revenue as a line; separate scales, no dual axis, ink only, 4 px rounded bar ends, 2 px line, hover crosshair and tooltip), a collapsible text-alternative table of every day, a per-action table, loading skeleton, error with retry, empty state when the range has no calls.

Settings `/studio/settings`
- Wallet card (address with copy, network, wrong-network banner with Switch to QIE, Disconnect behind a confirm, Connect when not connected). Secrets: names and added-date only, add form validated against `SECRET_NAME_PATTERN` (name is uppercased as typed), value field is a password input that is cleared on success, "replaces its value" hint for an existing name, delete behind a confirm that names the effect, loading, error, empty, `{{secret.NAME}}` usage hint and example. Session card with Sign out. "Mock data" note (only in mock mode) that points to the MOCK pill; I did not duplicate its preset or reset controls.

Library `/studio/library`
- My actions cards (status, slug, node count and node chips fetched per card, price, calls, Open builder, Duplicate with toast), empty state, Templates (Wallet Insight, QIE Name Resolver as returned by the port) with a detail dialog (price, what each node does, what using it does) and "Use as starting point" -> `useUseTemplate` -> `router.push('/studio/actions/<id>')`, error toast on failure, skeleton, error with retry.

Components `/studio/components` and `/studio/components/[type]` (P1)
- List grouped by category with name, type, description, needs chips, permission indicator. Detail: description, handles, settings fields (derived from the descriptor's `configSchema` and `uiHints`, reserved `title` and `note` excluded), outputs (from `outputShape`), needs and permission text, a real example node (taken from the Wallet Insight or QIE Name Resolver example graph, else `defaultConfig`), how to reference its output, and a link to the most recent draft or the dashboard.

## Gaps and risks (be honest)

1. Nothing was executed, so type errors, lint errors (`react-hooks` v7 rules, `consistent-type-imports`), a wrong Tailwind class or a runtime bug are all possible. Highest-risk spots: `daily-chart.tsx` (SVG geometry, pointer handling), `use-element-width.ts` (callback ref returning a cleanup, a React 19 feature), `schema-fields.ts` (reading the zod-generated JSON Schema as `unknown`), the `Button asChild` usages.
2. Sign out from Settings: `StudioShell` keeps its "I am signing out" flag internal, so after `session.signOut()` the shell may briefly show the "Your session expired" modal before my `router.replace('/signin')` lands. Fix belongs to S1 (expose the shell's sign-out through context or treat `intentionalSignOut` as no modal). Disconnecting the wallet instead shows the shell's "Your wallet disconnected" modal, which is intended.
3. `Button asChild` ignores `leading` and the `dot` marker (S1's component only renders them on the real `<button>` path). I put the one icon I needed inside the child `Link`. Several of my CTA links pass `dot` as S1's own `NotFoundState` does, so they get the padding but no dot. Worth a look in S1's `Button`.
4. History "Payment" pill is derived from the summary (`paid`, `status`, `amountAtomic`, `caller`) because `ExecutionSummary` has no payment-status field: settled if `paid`, settling if `settlement_pending`, simulated for a test run with a price, not charged for other unpaid priced calls, free otherwise. The drawer shows the real `payment.status`.
5. Revenue chart axis labels use 1 to 3 decimals so they fit; the tooltip and the table use the full 6 decimals via `formatQusdc`. The chart hover is pointer-only (mouse, pen, touch); keyboard and screen-reader users use the table.
6. The history date filter converts local-day boundaries to ISO; a viewer in another time zone sees the same URL select a slightly different instant range.
7. Library fetches `useAction(id)` once per card to show node chips (the summary has no node list). Fine for a handful of actions; a `nodeTypes` field on `ActionSummary` in Phase 2 would remove the extra requests.
8. The Components pages read the static `COMPONENTS` export directly in Server Components instead of `useComponents`. Same data, no round trip; in Phase 2 it keeps working as long as `@/lib/contracts` keeps exporting `COMPONENTS`.
9. The builder link text says the component is added "from the palette on the left", copied from the 03 design inventory; agent B owns the real layout.
10. Responsive behaviour is by construction only (single column below 640 px, cards instead of the history table below 768 px, `break-anywhere` on addresses and hashes, tables inside labelled scroll regions for the per-action and daily tables). The 390 px check, the 44 px touch targets and the reduced-motion behaviour (I add no animation of my own; the chart has none) are all unverified.
11. No unit tests were written for the pure helpers (`history-filters.ts`, `chart-math.ts`, `schema-fields.ts`); they are good candidates when testing is switched back on.

## Candidates to promote to shared (PM routes these)

`NodeChips` and `NeedsChips` (also useful in the builder palette), `PermissionIndicator`, `reportError` (describeError to toast), the label-over-value `Row` pattern repeated in the drawer and wallet card.

## Click-through checklist this unlocks (for the user)

S19 History (rows, filters, Load more, `?exec=` deep link, tx dialog), S20 Analytics (7 d and 30 d, tiles, chart, table), S21 Library (templates, detail, use as starting point), S22 Components (list, one detail), S23 Settings (add secret with validation, value never shown, delete with confirm, sign out, mock note), F28 (MOCK panel: history list = fails -> History error state with Retry), F29 (latency = slow -> skeletons). Use the `busy` preset for History pagination and Analytics data, `fresh` for the empty states.

Nothing was run, tested or verified.
