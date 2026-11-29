# ui-s1-scaffold - S1 (scaffold and shell) report

Written 2026-11-19 by S1. Read this first: **the PM told me mid-package to stop all testing. After that message I ran nothing.** The last full `next build` was NOT run, and typecheck, lint and tests were NOT re-run after my final edits (prettier formatting, a mobile-menu class change, removal of the scratch page). What I did run earlier is listed under "Checks run before the stop", with what was seen. Everything else is untested.

## Run it

```
cd /home/cn/Projects/Competition/Web3/Qie
pnpm install            (already installed; the store is outside /tmp, see "Install")
pnpm --filter @qie/web dev -p 3100
```
Root scripts `dev`, `build`, `typecheck`, `lint`, `test` delegate to `@qie/web`. No dev server is running now (I stopped mine; port 3100 is free).

## What exists

Toolchain: `package.json`, `pnpm-workspace.yaml`, `.nvmrc` (22), `.gitignore`, `.prettierrc.json`, `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`), `eslint.config.mjs` (flat config; loads `eslint-config-next` through `createRequire` from `apps/web` because the root has no `node_modules`; bans `any`, `@ts-ignore`, non-null assertions), `apps/web/{package.json,next.config.ts,tsconfig.json,postcss.config.mjs,components.json,vitest.config.ts}`.

`next.config.ts`: `reactStrictMode`, `productionBrowserSourceMaps: false`, `experimental: { cpus: 4, workerThreads: false }` (both keys exist in the installed `config-schema.js`; they are not in the bundled docs), `devIndicators: false` (the Next badge sat on top of the MOCK pill), `allowedDevOrigins: ["127.0.0.1"]` (so an agent can use `127.0.0.1:3100` and get its own `localStorage`, separate from `localhost:3100`; see open issues).

Install: one `pnpm add` for runtime and one for dev dependencies, exact versions. Runtime: next 16.4.6, react / react-dom 19.3.1, @xyflow/react 13.0.2, zustand 5.1.0, zod 4.6.7, viem 2.58.1, @tanstack/react-query 5.108.1, radix-ui 1.8.1, class-variance-authority 0.7.1, clsx 2.1.1, tailwind-merge 3.7.0, lucide-react 1.76.0, motion 14.14.0. Dev: typescript 5.9.3, tailwindcss + @tailwindcss/postcss 4.3.5, postcss 8.5.33, vitest 5.1.1, eslint 9.39.5 (not 10: `eslint-plugin-react` peers stop at ^9.7), eslint-config-next 16.4.6, typescript-eslint 8.73.0, prettier 3.10.1, @types/node 22.20.5, @types/react and @types/react-dom 19.3.0. pnpm added `minimumReleaseAgeExclude` entries to `pnpm-workspace.yaml` for four packages released within the age gate. I used `npm_config_store_dir=/home/cn/.cache/qie-pnpm-store` because the configured store is on the tmpfs `/tmp` (RAM). I installed no skill, no MCP, no wagmi, gsap, playwright.

### Tokens (`src/styles/tokens.css`, the only place with colour values)

Root variables: `--bg #f0f0f0`, `--backdrop #0c0c0c`, `--ink #000`, `--ink-2 #4a4a4a`, `--ink-sub #444`, `--ink-3 #666`, `--ink-4 #7c7c7c` (16 px and up only), `--pill #505050`, `--pill-ink #eee`, `--pill-hover #2a2a2a`, `--cta #494949`, `--cta-hover #2b2b2b`, `--cta-glow`, `--line #555`, `--surface #f7f7f7`, `--surface-raised #fff`, `--surface-sunken #e8e8e8`, `--hairline rgba(0,0,0,.10)`, `--hairline-strong rgba(0,0,0,.28)`, `--scrim`, `--ok #1f6f3f`, `--bad #a32121`, `--ok-wash`, `--bad-wash`, `--ledger-ink-{strong,medium,soft,faint,hot}`, `--ledger-texture-opacity`, `--focus-ring*`, `--duration-{settle,hover,lift}`, `--size-{target,target-touch,cta,handle}`, `--shell-nav-height`, `--serif/--sans/--mono` (fed by `next/font`). Tailwind theme (utilities): colours `bg ink ink-2 ink-sub ink-3 ink-4 pill pill-ink pill-hover cta cta-hover line surface surface-raised surface-sunken hairline hairline-strong scrim ok bad ok-wash bad-wash`; radii `rounded-pill/frame/card/node/field`; sizes `text-label (11) text-control (13) text-body (14) text-lead (14.5) text-heading (20) text-title (28) text-numeral (40) text-numeral-lg (56)`; `ease-out-soft`; animations `animate-dialog-in overlay-in drawer-in pop-in toast-in spin-slow skeleton wire-run` (`wire-run` is ready for agent B's wire dash). `cn()` knows these custom size and radius names (otherwise tailwind-merge drops them).

Base classes (`src/styles/base.css`): `.display`, `.serif-number`, `.mono-label`, `.eyebrow` (prefixes `// `), `.lead`, `.mono-value`, `.scroll-region`; focus ring `2px solid #000`, offset 3 px; one reduced-motion rule (`animation: none`, `transition: none`). Ledger CSS in `src/styles/ledger.css`.

Fonts: `src/fonts/index.ts` (`next/font/local`). Real axes read from the files: Newsreader `wght 200-800` + `opsz 6-72`, Manrope `wght 200-800`, Geist Mono `wght 100-900`. None has the arrow character U+2192: never type an arrow in UI text. Licence check: `docs/reports/r3-assets.md`.

### Import map for the other agents (no barrel files; import by file)

`@/components/ui/*`
- `button` `Button` props: `variant` primary|outline|destructive|ghost|link, `size` sm|md|lg (lg = the 41 px CTA), `asChild`, `loading`, `loadingLabel`, `dot` (leading 4 px dot, CTA style), `iconOnly` (needs `aria-label`), `leading`, `trailing`; `buttonVariants`.
- `field` `Field` props `label hint error required optional labelHidden inline` and `useFieldControl()`. `Input` (`mono`), `Textarea` (`mono`), `SimpleSelect` (`options value onValueChange placeholder aria-label`) and the composable `Select SelectTrigger SelectContent SelectItem SelectValue SelectGroup SelectLabel SelectSeparator`, `Switch`, `Checkbox` all read the surrounding `Field` for id, `aria-describedby`, `aria-invalid`.
- `dialog`: `Dialog DialogTrigger DialogContent(size sm|md|lg|xl, hideClose) DialogHeader DialogBody DialogFooter DialogTitle DialogDescription DialogClose`, plus `SimpleDialog` (`title description size footer trigger`). A `DialogContent` without a description needs `aria-describedby={undefined}`.
- `drawer`: `Drawer DrawerTrigger DrawerContent(width sm|md|lg|xl) DrawerHeader DrawerBody DrawerFooter DrawerTitle DrawerDescription DrawerClose` (right side, Radix focus trap and restore).
- `popover`, `dropdown-menu` (`DropdownMenuItem destructive`), `tabs`, `link-tabs` (`LinkTabs items aria-label`, route tabs with `aria-current`), `tooltip` (`<Tooltip content>child</Tooltip>`, no global provider needed), `table` (`TableContainer label` makes the scroller a focusable region, `Table TableHeader TableBody TableRow(interactive) TableHead TableCell TableCaption`), `progress` (`value|null`, `label` required), `copy-button` (`value label iconOnly variant size`), `stepper` (`steps[{id,label,description,state todo|current|done|blocked}] orientation onSelect`).

`@/components/feedback/*`
- `status-pill` `StatusPill status label` with draft published paused succeeded failed pending simulated revoked expired active running skipped (text plus icon; colour only on succeeded and failed).
- `amount` `Amount atomic unit(QUSDC|QIE) size(xs..xl) signed muted`, uses S2's `formatQusdc` / `formatQie`; `formatAmount`.
- `explorer-link` `AddressLink address label full copy`, `TxLink hash label full copy`: in mock mode they open a "Mock transaction" / "Mock address" dialog (hash, network, the URL it would open in live mode); in live mode a real explorer link. Mode comes from `config.mode`.
- `empty-state` `EmptyState title description action icon textured headingLevel` (ledger `empty` variant). `error-state` `ErrorState error onRetry retrying retryLabel note action compact` (uses `describeError`, shows the code as a mono tag). `skeleton` `Skeleton SkeletonRegion SkeletonRows`. `banner` `Banner tone info|warning|error title action`. `toast` `toast.info/success/error(title,{description,durationMs})`, `ToastHost` (already mounted in the root layout). `confirm-dialog` `ConfirmDialog trigger|open title description confirmLabel destructive onConfirm` (Radix alert dialog; a rejected `onConfirm` is shown through `describeError` inside the dialog). `key-reveal` `KeyReveal secret label stored onStoredChange`, `KeyRevealDialog open secret label onDone` (cannot be closed by Escape or outside click; Done stays disabled until "I stored this key" is ticked). `desktop-notice` `DesktopNotice`, `DesktopGate` (children on 900 px and up, notice below). `code-block` `CodeBlock code label copyable wrap maxHeight`.

`@/components/brand/wordmark` `Wordmark href size showSuffix`, `WordmarkMark`. `@/components/ledger` `Ledger variant hero|texture|empty, bright, clear, intensity, textureAlpha, flicker, scramble` (client component, `aria-hidden`, generated from a pure, unit-tested `layout.ts`; flicker and scramble only when asked, mouse and pen only, off under reduced motion, also reacts live to the media query).

`@/components/shell/*` `PageContainer(width narrow|default|wide)`, `PageHeader(title eyebrow description actions meta headingLevel)`, `NotFoundState`, `RoutePlaceholder`.

`@/lib/utils/cn`, `use-media-query` (`useMediaQuery useReducedMotion useFinePointer useIsNarrow`), `use-online`.

### Shell and routes

- `app/layout.tsx`: fonts, metadata, `viewport.themeColor #f0f0f0`, skip link to `#main`, `Providers` from S2, `ToastHost`. `app/not-found.tsx`, `app/error.tsx` (Next 16 `{ error, retry }`).
- `app/studio/layout.tsx` renders `StudioShell`: waits for `useMockReady()` and the session (skeleton), redirects a signed-out visitor to `/signin`, top nav (Dashboard, Library, History, Analytics, Permissions, Settings, overflow menu with Components and Connections; a drawer menu below 1024 px), chain pill (`QIE 1990`, or `Wrong network` plus Switch), address pill and menu (copy, settings, sign out), MOCK badge, banners (offline, wrong network with Switch, RPC down with Retry from `useBlockNumber`), session-ended modal (cannot be dismissed; button goes to `/signin?reason=expired|account_changed|wallet_disconnected`, the reason comes from S2's `signedOutReason`, falling back to `expired` if a session that existed is gone). `studio/loading.tsx`, `error.tsx`, `not-found.tsx` exist.
- `app/studio/actions/[id]/layout.tsx` (async params) renders `ActionFrame`: loading skeleton, "Action not found" for `not_found` and `forbidden`, retryable error otherwise, header with name, status pill, slug, and link tabs Builder / Permissions / Publish / Connect. The frame is a flex column; its content area is `flex-1 min-h-0`, so the builder can fill the rest of the viewport. The frame's action name is the page `h1`: pages inside an action must use `h2` (`PageHeader headingLevel={2}`).
- Placeholder `page.tsx` for every route of `03a` section 5: `/`, `/signin`, `/studio`, `/studio/actions/[id]` (+ `permissions`, `publish`, `connect`), `/studio/permissions`, `/studio/connections`, `/studio/history`, `/studio/analytics`, `/studio/library`, `/studio/settings`, `/studio/components`, `/studio/components/[type]`. Each shows its title in the real layout. The landing placeholder (`/`) also carries one example of every button and type role, so agent A can compare. Owners overwrite these files.

## Checks run before the stop (what I saw; none repeated after the last edits)

| Check | Result when it ran |
|---|---|
| `pnpm --filter @qie/web typecheck` (`next typegen && tsc --noEmit`) | green after S2's contracts, hooks, queries and ports had landed (it failed earlier only on S2's then-missing files). Not re-run after the final edits. |
| `pnpm --filter @qie/web lint` | 0 errors, 1 warning, in S2's `src/mocks/use-focus-trap.ts` (`react-hooks/exhaustive-deps` on `restoreTo.current`). I fixed my one error (`prefer-const` in `ledger/layout.ts`) afterwards and did not re-run. |
| `vitest run src/components` | 1 file, 6 tests passed (ledger layout: deterministic for a seed, seed changes output, clear zone stays empty, texture alpha range, empty box, scramble keeps punctuation). Not re-run in the whole suite. |
| `next build` | **not run** (the plan was to run it once at the end). |
| Dev server | started on 3100, `/s1-scratch` (a temporary page, deleted) and `/studio...` returned 200; stopped by me. |

Browser checks done with `browser-cdp` (own tab, closed) and screenshots by `screen-nav snap` under `docs/reports/ui-shots/s1/` before the stop. They were on a temporary scratch page of primitives (now deleted) and on the real shell:
- Scratch page: all button variants, status pills, fields (hint, error, select, switch, checkbox), stepper, progress, tabs, table, dialog, toast trigger, banners, code block, empty state, Amount in all sizes, AddressLink / TxLink (mock dialog opened), ConfirmDialog (a failing `onConfirm` showed the `rpc_unavailable` copy inside the dialog), KeyRevealDialog (Done disabled until the checkbox), ErrorState, DesktopNotice, ledger.
- Real shell as account A on the `demo-ready` preset: `/studio`, `/studio/actions/act_fff41a8a/publish` and `/connect` (action frame, tabs, status pill), `/studio/actions/nope` ("Action not found"), `/studio/doesnotexist` (studio not-found), mobile menu at 390 px (links 44 px high), wrong-network banner and chain pill, RPC-down banner, "Your session expired" modal after "Expire session now".
- Measured on the scratch page at 1440 px: CTA (`Button size=lg dot`) 41 px high, background `rgb(73,73,73)`, text `rgb(238,238,238)`, inset glow `rgba(255,255,255,0.1) 12px`, 999 px radius, padding-left 24 px, gap 15 px, dot 4x4 `#eee`, Geist Mono 12 px uppercase (the source is 9.8 px; raised to the app minimum). Dark pill (`size=md`) 36 px high. Outline pill: transparent, text and 1 px border `rgb(85,85,85)`, 36 px high. h1 (`.display`): Newsreader, 72 px / 73 px, weight 360, letter-spacing -2.88 px (-0.04em), optical sizing auto, colour black. Body: Manrope 14 px / 22 px, weight 400, `#f0f0f0` page. `.lead`: Manrope 14.5 px / 24.5 px, `rgb(68,68,68)`, -0.377 px. `.eyebrow`: Geist Mono 11 px / 16 px, `rgb(102,102,102)`, uppercase, `::before` content `"// "`. Fonts all reported `loaded`. I did NOT re-measure these on the real `/` placeholder: my last attempt was the run I stopped. The button letter-spacing bug I found there (inherited -0.168 px on mono) was fixed (`tracking-normal`) but not re-measured.
- Reduced motion (CDP `Emulation.setEmulatedMedia`) on the scratch page: normal run had 193 flickering ledger items and 181 running animations; reduced run had `data-animated="false"`, `animation-name: none`, `transition: none 0s` on the CTA and 0 running animations. Pointer scramble: 54 items scrambled and all restored in the normal run, 0 under reduced motion.
- Focus: tab focus ring computed `solid 2px rgb(0,0,0)`, offset 3 px. Dialog: focus stays inside after five Tabs, Escape closes, focus returns to the trigger.
- 390 px: no horizontal overflow on the scratch page and on the real action page.
Screenshots exist for the above in `docs/reports/ui-shots/s1/` (some show the scratch page that no longer exists).

## Not verified (say so plainly)

Nothing below was run: `next build`; any re-run of typecheck, lint or the full test suite after the last edits; a second look at every placeholder route (I loaded `/studio`, the action routes, and the not-found routes, not `/studio/history`, `analytics`, `library`, `settings`, `permissions`, `connections`, `components`, `components/[type]`, `/signin`, `/` after the shell landed); `design-review` per screen; Table, Popover, Tabs, Tooltip, DropdownMenu in the real shell; Toast auto-dismiss and pause on hover; touch-size rules (they use `pointer-coarse:` and CDP emulation did not enable a coarse pointer, so the 44 px targets are untested); `DesktopGate` below 900 px; the ledger `texture` / `empty` variants on real screens; `/studio/*` redirect to `/signin` for a signed-out visitor (I saw it happen once, but not as a deliberate check).

## Open issues and requests for the PM

1. A shared origin means shared state: other agents driving `localhost:3100` in the user's Brave share `localStorage` `qas.mock.v1`. During my checks my signed-in session vanished and the active account flipped to B, almost certainly from another agent. Use `http://127.0.0.1:3100` for isolated state (works because of `allowedDevOrigins`). I left both origins' mock state as my last scripts left it (demo-ready preset, account A signed in on `127.0.0.1`); use the MOCK panel's Reset to clear.
2. `docs/reports/ui-mock-layer.md` line 18 contains the forbidden brand word (in a sentence saying it is absent) and breaks the "grep finds nothing" rule; S2 should reword it. I did not edit it.
3. S2's `use-focus-trap.ts` lint warning (above).
4. Sign-in page contract: the shell sends signed-out visitors to `/signin` and session endings to `/signin?reason=expired|account_changed|wallet_disconnected`. Agent A must handle all three. S2's `useAccountSessionSync` is mounted in S2's `Providers`, not in the shell.
5. I ran `git status` once by mistake (it only printed "not a git repository"; nothing changed). No other git command was run.
6. `next dev` regenerated `apps/web/AGENTS.md` (the Next agent-rules block, expected). `apps/web/tsconfig.tsbuildinfo` and `next-env.d.ts` are generated and ignored by `.gitignore`.
7. No change needed to `03a` or `03b`. Suggestion: add to `03a` section 4 that agents should use `127.0.0.1:3100` for isolated mock state.
