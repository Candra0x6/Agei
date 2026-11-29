# 05 - Design language extracted from `index.html`

Source: `/home/cn/Projects/Competition/Web3/Qie/index.html` (282 lines, read in full 2026-11-19). It is a pixel-clone of an "aureon" fintech hero page: one screen, no app UI. Everything under "Measured" below is quoted from its CSS/JS. "Extension" marks values this document proposes because the file has no app-UI equivalent. Assets in `assets/`: `fonts/{newsreader,manrope,geist-mono}.woff2` (self-hosted, variable), `hand-left.png`, `hand-right.png`, `coin-1..5.png`, six partner logos.

## 1. Character in one paragraph

Quiet, high-contrast editorial fintech. A warm-light-gray page, near-black serif headlines at large size with tight tracking, a clean humanist sans for reading text, and a monospace voice for everything machine-like (eyebrows, pills, ledger text). Controls are dark pills, never boxes. The only decoration is a faint monospace "ledger" of transaction fields behind the hero, which flickers softly and scrambles under the pointer, plus slowly drifting painted art. Everything is monochrome; hierarchy comes from size, weight, tracking and grey steps, not colour.

## 2. Measured tokens

### Colour (all greys; there is no accent colour)

| Token | Value | Used for |
|---|---|---|
| `--bg` | `#f0f0f0` | page/frame background, `theme-color` |
| outer backdrop | `#0c0c0c` | `html`/`body` behind the frame; frame has `border-radius:6px` and `inset -1px 0 0 #b4b4b4` |
| `--ink` | `#000` | h1, wordmark, hover text |
| `--ink-2` | `#4a4a4a` | nav links |
| sub copy | `#444` | hero paragraph |
| eyebrow | `#666` | mono eyebrow (contrast on `#f0f0f0` about 5.0:1, passes AA) |
| powered label | `#7c7c7c` | "Powered by" (about 3.65:1, **fails AA** for body-size text; fine only because it is decorative at 8.3 px) |
| `--pill` / `--pill-ink` | `#505050` / `#eee` | dark pill button |
| pill hover | `#2a2a2a` | dark pill hover |
| line pill | border `#555`, text `#555`; hover fills `#505050`, text `#eee` | outline pill |
| CTA | bg `#494949`, `box-shadow: inset 0 0 12px rgba(255,255,255,.1)`; hover bg `#2b2b2b` | primary CTA |
| ledger ink | `rgba(0,0,0,a)` with a in {.36,.30,.15,.065}; "hot" `rgba(0,0,0,.42)` | ledger text |
| focus ring | `2px solid #000`, offset 3 px, radius 999 | `:focus-visible` |

### Type

| Role | Family | Weight | Size / line | Tracking | Notes |
|---|---|---|---|---|---|
| Display h1 | Newsreader | 360 (variable axis) | 72 / 73 px | -0.04em | `font-optical-sizing:auto`, centered, two lines, mobile `clamp(30px, 9.6vw, 68px)` / 1.02 |
| Wordmark | Manrope | 700 | 25 / 28 px | -0.065em | lowercase "aureon" (do not reuse) |
| Body / sub | Manrope | 400 | 14.5 / 24.5 px | -0.026em | `#444`; mobile 14 / 1.65, `text-wrap:balance` |
| Nav links | Manrope | 400 | 12.5 px | -0.03em | `#4a4a4a`, hover `#000`, gap 39.2 px |
| Eyebrow | Geist Mono | 400 | 9.6 / 12 px | 0 | uppercase, prefixed `// ` |
| Pills / CTA | Geist Mono | 400 | 9.6-9.8 px | 0 | uppercase, `white-space:nowrap` |
| Label | Geist Mono | 400 | 8.3 / 12 px | +0.1em | uppercase, `#7c7c7c` |
| Ledger | Geist Mono | 400 | 8.6 / 12.49 px | 0 | monospace cell width 0.6em |

Pairing rule that carries to the app: **serif = voice and numbers that matter, sans = reading text and controls labels, mono = anything a machine produced** (ids, addresses, hashes, prices, status, node type, timestamps).

### Shape, spacing

- Radius: pills `999px`; frame `6px`; no cards or boxes in the source at all.
- Pill height 32.8 px, CTA 41 px tall x 130.5 px wide, padding-left 23.5 px, leading 4 px dot (`#eee`) with 15 px gap.
- Source layout is a fixed 1457 x 925 absolute-positioned "stage" scaled by `--k = width/1457`, with a separate reflow under 860 px. **Do not copy this pattern for the app** (it is a pixel-clone technique). Use normal responsive layout with the tokens above.

## 3. Components present

1. **Nav**: wordmark left, four centered text links, dark pill "Log in" + outline pill "Contact us" right.
2. **Hero stack**: mono eyebrow, serif h1 (two lines), sans sub (two lines), dark CTA pill with dot.
3. **Logo strip**: "Powered by" mono label over a marquee (32 s linear, edge mask `linear-gradient(90deg, transparent -3%, #000 12%, #000 88%, transparent 97%)`).
4. **Ledger field**: 12.49 px row pitch of mono items such as `STATUS: CONFIRMED`, `AMOUNT: 248,950.00 USD`, `SETTLEMENT_ID`, `BLOCK_HASH: 0xA91F82C7`, `API_RESPONSE: 200 OK`, `ENCRYPTION: AES-256`. Opacity is weighted by position: bright in an ellipse above the headline, fully cleared in an ellipse around the headline so text stays legible. Deterministic LCG (seed 20261013) so the field is stable across loads.
5. **Art layer**: two painted hands (7-8 s alternate `translate` drift of about 7 px) and five gold coins that bob (5-6.6 s ease-in-out alternate, translate -5..+6 px with 2.5-4 deg rotation, staggered negative delays).

## 4. Motion language (measured)

| Motion | Spec |
|---|---|
| Art drift | `ease-in-out infinite alternate`, 7-8 s, translate only |
| Coin bob | 5.2-6.6 s, `translate3d(0,-5px..6px,0) rotate(+-r)` |
| Ledger flicker | 30% of items animate opacity from 0.25-0.65 to 1, 4-11 s alternate, random negative delay |
| Pointer scramble | within 140 px of the pointer a ledger item swaps its letters/digits for random glyphs (`A-Z0-9` minus I/O), 6 ticks x 110 ms, lit to `.42`, restores after 400 ms; mouse and pen only, not touch |
| CTA hover | `translateY(-2px)`, `.25s cubic-bezier(.2,.7,.2,1)`, background darkens to `#2b2b2b` |
| Link/pill hover | colour/background `.2s` |
| Marquee | 32 s linear |
| Reduced motion | everything above is disabled, scramble is skipped |

Performance habits in the source worth keeping: `will-change:transform` only on moving art, transforms only (no layout animation), `requestAnimationFrame`-throttled pointer handler, passive listener, `aria-hidden` on decoration, alt text only on the first marquee copy.

## 5. How it becomes QIE Agent Studio (Extension, proposals for the builder to confirm in review)

- **Brand**: new lowercase wordmark in the Manrope 700 / -0.065em recipe (for example "agentstudio" with a small mono "on QIE" suffix). Never "aureon". Replace hands and coins: the hackathon bans simple clones, and the PNGs belong to the cloned page. Options in priority order: (a) a CSS/SVG node-graph motif (three pill nodes joined by a hairline, one coin glyph travelling the wire) built from the same grey tokens, free and on brand; (b) generated painted art through the Figma `generate_image` or the `imagegen-frontend` skill (paid credits, user decision); (c) keep the file untouched as a reference page only.
- **Ledger texture, reused with real data**: swap the fake items for the product's own vocabulary: `ACTION: swap_and_pay`, `x402: SETTLED 0.010000 QUSDC`, `GATE: POLICY_OK`, `PER_TX_LIMIT: 5.00`, `TX: 0x...`, `CHAIN: 1990`, `BLOCK: 12019048`. Use it on the landing hero and as the faint builder-canvas background and empty states. It also lets the landing read as "this is a payments rail" at a glance. Never let it sit under readable controls without the clear-zone mask.
- **App shell (Extension)**: page `#f0f0f0`; surfaces are `#f7f7f7`/`#fff` panels with a 1 px `rgba(0,0,0,.10)` hairline instead of shadows; the left palette and right config drawer are panels, the canvas is the bare `#f0f0f0` with the ledger dots/texture at 4-6% opacity.
- **Buttons**: primary = the dark pill (`#494949`, inset glow, hover `#2b2b2b`, -2 px lift); secondary = outline pill (`#555`); destructive = same outline pill with text and border `#000` plus a confirm step (revoke, pause, unpublish). No colour-coded buttons.
- **Status without colour traps (Extension)**: Draft, Published, Paused as mono uppercase pills: Draft = outline `#555`; Published = filled `#000` with a 4 px dot like the CTA; Paused = outline with dashed border. Success/failure in History may add one muted signal colour each (suggest `#1f6f3f` and `#a32121`, contrast checked at design review) but always paired with a text label and icon.
- **Node cards**: pill-radius headers are wrong for dense cards; use 10-12 px radius cards with the node type in mono uppercase eyebrow, the node title in Manrope 600 14 px, and values in mono. Handles are 8 px black dots; the selected node gets the 2 px black focus ring (the source's ring style). Wires are 1.5 px `#000` at 60%, animated dash only while a test run is executing.
- **Numbers**: spend limits, prices, balances, counts in Newsreader at large size (for example `0.010000 QUSDC` with the unit in mono). This is the product's signature on the dashboard and permission screens.
- **Minimum sizes**: the source's 8.3-9.8 px mono is a landing-hero flourish. In the app use at least 11 px (labels) and 12-13 px (controls); keep body text at 14 px or above; `#7c7c7c` text only at 16 px+ or replace with `#666`. Target WCAG 2.1 AA (the `design-review` skill checks it).
- **Motion in the app**: calm. Builder gets: node drop settle (150 ms), wire draw, test-run trace highlighting node by node, and the CTA lift. Richer motion (ledger flicker, scramble, art drift) stays on the landing and empty states. Honour `prefers-reduced-motion` exactly as the source does, including the scramble.
- **Responsive**: source reflows under 860 px. The builder canvas is a desktop-first tool; for narrow screens show Dashboard, History, Connect and Permissions normally and show a "open on desktop to edit the graph" notice on the canvas route instead of a broken editor.

## 6. Token block to seed `globals.css` (Measured values, plus clearly named extensions)

```
:root{
  --bg:#f0f0f0; --ink:#000; --ink-2:#4a4a4a; --ink-3:#666; --ink-4:#7c7c7c;
  --pill:#505050; --pill-ink:#eee; --cta:#494949; --cta-hover:#2b2b2b; --pill-hover:#2a2a2a;
  --line:#555; --backdrop:#0c0c0c;
  --serif:"Newsreader",Georgia,"Times New Roman",serif;
  --sans:"Manrope",system-ui,-apple-system,"Segoe UI",sans-serif;
  --mono:"Geist Mono",ui-monospace,"SFMono-Regular",Menlo,Consolas,monospace;
  /* extensions, confirm in design review */
  --surface:#f7f7f7; --surface-raised:#fff; --hairline:rgba(0,0,0,.10);
  --ok:#1f6f3f; --bad:#a32121;
  --ease-out-soft:cubic-bezier(.2,.7,.2,1);
}
```

Fonts are already local woff2 variable files with ranges 200-800 (Newsreader, Manrope) and 100-900 (Geist Mono); in Next use `next/font/local` pointing at those files (move them into the app's `public/fonts` or `src/fonts`; check licences: Newsreader, Manrope and Geist Mono are all OFL, NOT RE-VERIFIED today).

## 7. Tooling implication

The reference is already code, so no Figma file or raster slicing is needed. `work:frontend:slicer` and `figma` extraction add nothing here. The relevant skills are `frontend-design` (avoid the generic shadcn look), `pixel-perfect` (only for the landing hero if it must stay faithful to this file), `design-review` (AA, focus, responsive) and `work:animation-qa` (motion bugs).
