import { describe, expect, it } from "vitest";
import { LEDGER_VOCABULARY } from "./vocabulary";
import {
  HERO_BRIGHT,
  HERO_CLEAR,
  buildLedger,
  createRandom,
  scrambleText,
  type LedgerOptions,
} from "./layout";

const base: LedgerOptions = {
  width: 1200,
  height: 600,
  seed: 20261013,
  items: LEDGER_VOCABULARY,
  mode: "hero",
  bright: HERO_BRIGHT,
  clear: HERO_CLEAR,
  fadeTop: 0.09,
  textureAlpha: 0.05,
  intensity: 1,
  flickerShare: 0.3,
  charWidth: 5.4,
  pitch: 13,
};

describe("buildLedger", () => {
  it("is deterministic for a seed", () => {
    expect(buildLedger(base)).toEqual(buildLedger(base));
  });

  it("changes with the seed", () => {
    expect(buildLedger({ ...base, seed: 7 })).not.toEqual(buildLedger(base));
  });

  it("keeps the clear zone empty", () => {
    const rows = buildLedger(base);
    const cells = rows.flatMap((row) => row.cells);
    const centre = cells.filter(
      (cell) =>
        Math.abs(cell.x / base.width - HERO_CLEAR.cx) < 0.1 &&
        Math.abs(cell.y / base.height - HERO_CLEAR.cy) < 0.05,
    );
    expect(cells.length).toBeGreaterThan(50);
    expect(centre.length).toBe(0);
  });

  it("returns nothing for an empty box", () => {
    expect(buildLedger({ ...base, width: 0 })).toEqual([]);
  });

  it("uses the texture alpha in texture mode", () => {
    const rows = buildLedger({ ...base, mode: "texture", bright: null, clear: null });
    const alphas = rows.flatMap((row) => row.cells.map((cell) => cell.alpha));
    expect(Math.max(...alphas)).toBeLessThan(0.07);
    expect(Math.min(...alphas)).toBeGreaterThan(0.02);
  });
});

describe("scrambleText", () => {
  it("keeps punctuation and length", () => {
    const out = scrambleText("TX: 0xAB", createRandom(1));
    expect(out).toHaveLength(8);
    expect(out.slice(2, 4)).toBe(": ");
    expect(out.slice(5, 6)).toBe("x");
  });
});
