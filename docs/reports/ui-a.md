# ui-a - Agent A (landing, sign-in, dashboard) report

Written 2026-11-19. **Nothing was run, tested or verified.** Per the user's "no need test" revision I ran no typecheck, lint, test, build, dev server, browser or screenshot. Every file below was written by reading the S1 and S2 sources and the Next 16 docs, and has never been compiled or loaded. Treat all of it as unverified until the user runs `docs/ui-flow.md` section 6 (S01, S02, S03, S04, S25, S26 and the sign-in failure rows F01 to F08).

All paths are under `/home/cn/Projects/Competition/Web3/Qie/apps/web`.

## Files

Replaced S1 placeholders:
- `src/app/page.tsx` landing (Server Component, imports `landing.css`).
- `src/app/signin/page.tsx` sign-in (async Server Component, reads `searchParams.reason`, renders the client screen).
- `src/app/studio/page.tsx` dashboard (Server Component rendering one client screen).

Created:
- `src/components/landing/`: `landing.css` (hero graph geometry and keyframes, `.reveal`), `constants.ts`, `landing-nav.tsx`, `hero.tsx`, `hero-graph.tsx` (the only client file), `value-sections.tsx`, `paid-call-strip.tsx`, `example-actions.tsx`, `contract-strip.tsx`, `landing-footer.tsx`.
- `src/components/signin/`: `signin-screen.tsx` (client), `signin-state.ts` (pure phase derivation, step list, copy, `parseReason`).
- `src/components/dashboard/`: `dashboard-screen.tsx`, `summary-tiles.tsx`, `action-list.tsx`, `action-row-menu.tsx`, `recent-activity.tsx`, `create-action-dialog.tsx`, `format.ts`.

Nothing outside the owned paths was edited. Shared components and hooks were only imported.

## States built

Landing
- Nav: wordmark, anchor links (Build, Authorize, Execute, Paid call, Examples; hidden below 1024 px), dark "Open Studio" pill, outline "GitHub" pill (hidden below 640 px, repeated in the footer).
- Hero: eyebrow, serif h1, sans sub, dark CTA with dot plus an outline "How a paid call works", ledger background in `hero` variant with a custom bright band and a clear zone around the headline, "Built on" mono row (no logos).
- Node-graph motif: three pill nodes (Trigger, x402 0.010000 QUSDC, Respond) with 8 px typed handles, a hairline wire that draws in, one coin travelling the wire (hidden behind each node as it passes, each node ringed as the coin arrives). Horizontal from 768 px, vertical stack below. Parked coin and fully drawn wire without motion.
- Reduced motion, two layers: CSS (`@media (prefers-reduced-motion)` removes every motif animation, and the base rule in `base.css` still applies), and JS (`HeroGraph` reads `useReducedMotion()` into `data-motion`, and an IntersectionObserver pauses the loop while the motif is off screen). The ledger already handles flicker and scramble through S1's hooks.
- Three value sections (Build visually, Authorize securely, Execute and monetize) each with an illustrative specimen built from `Amount`, `StatusPill`, `Progress` and labelled "Illustration ... not live data".
- "How a paid call works" strip: 402, sign intent, Gate, result, with chevron connectors (no arrow characters, the fonts lack U+2192).
- Example actions: Wallet Insight (0.010000 QUSDC), QIE Name Resolver (free), Swap quote desk (0.005000, marked as an idea). The first two match the seeded templates.
- Contract strip: reads "not deployed yet (mock)" from `MOCK_GATE.label`, the mock Gate address and the QUSDC address as `AddressLink` (the explorer link slot; in mock mode it opens S1's "Mock address" dialog).
- Footer, 390 px layout via responsive classes only.
- P1 scroll reveals: CSS only. `.reveal` uses a scroll-driven `animation-timeline: view()` inside `@supports` and `prefers-reduced-motion: no-preference`, so content is visible by default and unsupported browsers just show it. No `motion` import was needed.

Sign-in (driven only by `useSession` and `useWallet`)
- Phases: loading, no_provider (install link plus "Check again"), disconnected, connecting, wrong_network, switching, network switched confirmation, ready_to_sign, preparing, signing (shows the exact message from `signInProgress.message`), verifying, success (redirects to `/studio`, with a fallback link).
- Failures, each with a stage note and Retry through `ErrorState`: connect rejected, switch rejected, sign rejected, and any other port error (copy from `describeError`).
- Notices: `?reason=expired|account_changed|wallet_disconnected` and `session.signedOutReason` both show a banner; `account_changed` also names the wallet's current account from `useSessionNotice`.
- Connected account panel with chain badge and "Use a different account" (disconnects the wallet). In mock mode a hint points to the MOCK panel.
- Stepper of three steps, an `aria-live` status line announcing each phase.

Dashboard
- Summary tiles (actions with published count, calls 7 d with success rate, revenue 7 d in serif numerals), each with its own loading skeleton and Retry on failure.
- Action list: name link, slug, status pill, price or Free, execution count, 24 h revenue, row menu (Open in builder, Duplicate, Pause with confirm, Resume; Pause is disabled for drafts). Table-like grid from 768 px, cards below.
- Recent activity (last 5 executions, deep link to `/studio/history?exec=<id>`), with loading, empty and error states.
- Empty state with ledger texture and a create button, loading skeleton, error state with Retry.
- Create-action dialog: name, live slug preview and tool name, optional description with counter, validation (empty, over 60 characters, slug rules, slug already taken from the loaded list, server `validation_failed` with `details.field: "name"` mapped to the name field, any other server error in a banner), creates then routes to `/studio/actions/<id>`.
- Session guard: the existing `StudioShell` already redirects signed-out visitors to `/signin` and shows the ended-session dialog. The dashboard does not duplicate it.

## Not completed or uncertain

- Nothing was compiled. Likely first failures to look for: a type mismatch in a hook return, a Tailwind class that did not resolve, or an ESLint rule I could not see.
- Two links are placeholders: `GITHUB_URL = https://github.com` in `components/landing/constants.ts` (no repository URL exists in the docs) and `QIE_SITE_URL = https://qie.digital` in `components/signin/signin-state.ts` (no QIE Wallet install URL exists in the docs). Replace both.
- The wallet gives no way to preview the sign-in message before the nonce is requested, so the message appears only while signing.
- Landing hero ledger clear-zone and bright ellipses are fractions I chose without seeing the render; they may need tuning at 1440 and 390.
- `.eyebrow` is `white-space: nowrap`, so keep eyebrow strings short.
- The hero coin and ring use CSS container query units (`cqw`, `cqh`) inside keyframes; this relies on current Chromium and Safari behaviour and was not checked.
- Duplicate shows a toast only and does not route to the copy.
- No design-review run, no Lighthouse, no screenshots.

## Notes for the PM

- Promote to shared if wanted: a local chain badge (signin) is a near copy of the shell's `ChainPill` style without the switch action.
- `docs/ui-flow.md` S01 and S02 reference the ledger and coin states; the coin parks at 30 percent of the wire under reduced motion.
