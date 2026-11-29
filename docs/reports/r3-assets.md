# r3-assets - every shipped asset and its provenance

Written 2026-11-19 by S1 (scaffold and shell). Scope: `apps/web` as of the end of the S1 package. Other Phase 1 agents add their own rows when they ship an asset; the PM merges them into R4's README in Phase 2.

## Files shipped from `assets/`

Only the three variable fonts. Nothing else from `assets/` is copied, referenced or hotlinked (`hand-left.png`, `hand-right.png`, `coin-1..5.png`, the six `logo-*.png` are not in `apps/web`).

| File in `apps/web/src/fonts/` | Source | SHA-256 (identical to the source file) | Role |
|---|---|---|---|
| `newsreader.woff2` | `assets/fonts/newsreader.woff2` | `6e4f2958c3a7c4a80acde4e5a679abe7e01bc1e30b92be3c7a8b696ef401d101` | voice and numbers that matter (serif) |
| `manrope.woff2` | `assets/fonts/manrope.woff2` | `8c2def024c1bf31aacf3624ae3c4d701269b4ec3dc765c04830839f0d36b2d9e` | reading text and control labels (sans) |
| `geist-mono.woff2` | `assets/fonts/geist-mono.woff2` | `684ad5b531f81d43c1e8c7038262d5db7cdc1f68006e04d6c7769efa8d33c8cc` | everything machine-made (mono) |

Loaded through `next/font/local` in `apps/web/src/fonts/index.ts` (variables `--font-newsreader`, `--font-manrope`, `--font-geist-mono`, mapped to `--serif`, `--sans`, `--mono` in `src/styles/tokens.css`).

### Real variable axes (read from the files' `fvar` tables with fontTools on 2026-11-19)

| Font | Axes | Declared to `next/font` as |
|---|---|---|
| Newsreader (version 1.003, name "Newsreader 16pt") | `wght` 200-800, `opsz` 6-72 | `weight: "200 800"` (`opsz` is reached through `font-optical-sizing: auto`) |
| Manrope (version 4.505) | `wght` 200-800 | `weight: "200 800"` |
| Geist Mono (version 1.701) | `wght` 100-900 | `weight: "100 900"` |

Each file is a Latin subset of 262-282 glyphs. The arrow U+2192 is NOT in any of the three (the UI uses icons, never an arrow character). The middle dot, em dash and guillemets `«»` are present.

### Font licence check (SIL Open Font License 1.1)

| Font | Evidence in the file (`name` table) | Upstream licence (GitHub licence API, 2026-11-19) | Verdict |
|---|---|---|---|
| Newsreader | copyright "2020 The Newsreader Project Authors (productiontype/Newsreader)", licence URL `http://scripts.sil.org/OFL` | `productiontype/Newsreader`: OFL-1.1 (`OFL.txt`) | OFL 1.1, free to embed, self-host and redistribute with the app; not sold on its own |
| Manrope | copyright "2019 The Manrope Project Authors (googlefonts/manrope)", licence URL `https://openfontlicense.org` | `googlefonts/manrope`: OFL-1.1 (`OFL.txt`) | OFL 1.1, same |
| Geist Mono | copyright "2024 The Geist Project Authors (vercel/geist-font)", licence URL `https://openfontlicense.org` | `vercel/geist-font`: OFL-1.1 (`LICENSE.txt`) | OFL 1.1, same |

Obligations for Phase 2 and the README: keep the copyright notices (they live inside the woff2 files), and credit the three font families in the README's acknowledgements. The OFL does not require the licence text to ship with a web font served from the same origin, but R4 should add the three licence texts to the repository's `THIRD_PARTY.md` to be safe. Not checked: whether the subsets were cut with a Reserved Font Name change (the `name` tables still carry the original names, so no renaming issue arises).

## Brand and art made for this product (no external source)

| Asset | Where | Provenance |
|---|---|---|
| Wordmark `agentstudio` + mono `on QIE` suffix | `src/components/brand/wordmark.tsx` | Text set in Manrope 700 at -0.065em (the recipe, not the source's wordmark); suffix in Geist Mono. No image file. |
| Ledger texture | `src/components/ledger/**` | Generated at runtime from the product's own vocabulary (`vocabulary.ts`); deterministic LCG (seed 20261013 is the reference page's seed; the item list is original). No image file. |
| Icons | `lucide-react` 1.76.0 (ISC licence) | Imported per icon; no file copied into the repo. |
| Hero motif (CSS/SVG node graph) | built by agent A in `src/components/landing/**` | Not part of S1. Agent A adds its row. |

## Nothing else

`apps/web/public` does not exist yet (no favicon, no og image, no raster). No third-party image, logo, hand, coin or partner mark is shipped. A case-insensitive search of `apps/web` (excluding `node_modules`, `.next`) and of `docs/reports` for the reference page's brand name returns nothing (command and output in `docs/reports/ui-s1-scaffold.md`).
