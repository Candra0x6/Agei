export const STAGE_WIDTH = 1457;

export const LEDGER_FONT_SIZE = 8.6;
export const LEDGER_CHAR_WIDTH = LEDGER_FONT_SIZE * 0.6;
export const LEDGER_PITCH = 12.49;
export const LEDGER_DESIGN_HEIGHT = 730;

const RANDOM_SEED = 20261013;
const GOLDEN_START = 0.37;
const GOLDEN_STEP = 0.6180339887;
const MIN_ALPHA = 0.012;

type RowSeed = readonly [firstItem: number, x: number, gap: number];

const ROW_SEEDS: Readonly<Record<number, RowSeed>> = {
  4: [21, 131, 28],
  5: [3, 49, 27],
  6: [14, 144, 34],
  7: [24, 141, 35],
  8: [6, 143, 28],
  9: [16, 146, 30.5],
  10: [26, 77, 29],
  11: [8, 75, 28],
  12: [18, 58, 26],
  13: [1, 114, 30],
};

export type LedgerFlicker = {
  duration: number;
  delay: number;
  from: number;
};

export type LedgerCell = {
  text: string;
  x: number;
  y: number;
  alpha: number;
  padding: number;
  flicker: LedgerFlicker | null;
};

export type LedgerRow = {
  top: number;
  left: number;
  cells: LedgerCell[];
};

function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function ellipseDistance(
  x: number,
  y: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): number {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  return Math.sqrt(dx * dx + dy * dy);
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function weigh(x: number, y: number, width: number): { weight: number; clear: number } {
  const hole = ellipseDistance(x, y, width / 2 - 28, 293, 430, 92);
  const clear = smoothstep(0.95, 1.35, hole);
  const bright =
    (1 - smoothstep(0.85, 1.2, ellipseDistance(x, y, width / 2 + 22, 182, 480, 125))) * smoothstep(68, 92, y);
  return { weight: bright * clear, clear };
}

export function isNarrowWidth(width: number): boolean {
  return width < STAGE_WIDTH * 0.99;
}

export function buildLedger(
  items: readonly string[],
  width: number,
  height: number,
): LedgerRow[] {
  const count = items.length;
  if (count === 0) return [];

  const random = createRandom(RANDOM_SEED);
  const narrow = isNarrowWidth(width);
  const lastRow = Math.floor((height - 4) / LEDGER_PITCH);
  const rows: LedgerRow[] = [];
  let golden = GOLDEN_START;

  for (let k = 0; k <= lastRow; k++) {
    const centerY = 7.3 + LEDGER_PITCH * k;
    const seeded = ROW_SEEDS[k];
    let first: number;
    let startX: number;
    let gap: number;
    if (seeded) {
      [first, startX, gap] = seeded;
    } else {
      first = (1 + 10 * (k - 13) + 280) % count;
      startX = 40 + Math.floor(random() * 108);
      gap = 26 + Math.floor(random() * 10);
    }

    const gapChars = Math.round(gap / LEDGER_CHAR_WIDTH);
    const lead = Math.ceil(startX / (LEDGER_CHAR_WIDTH * 20)) + 1;
    const firstIndex = (((first - lead) % count) + count) % count;
    const slots: { text: string; position: number }[] = [];
    let position = 0;
    const slotCount = lead + Math.ceil(width / (LEDGER_CHAR_WIDTH * 22)) + 4;
    for (let j = 0; j < slotCount; j++) {
      const text = items[(firstIndex + j) % count] ?? "";
      slots.push({ text, position });
      position += text.length + gapChars;
    }

    const anchor = slots[lead];
    const shift = startX - (anchor ? anchor.position : 0) * LEDGER_CHAR_WIDTH;
    const cells: LedgerCell[] = [];
    let previousEnd = 0;

    for (const slot of slots) {
      const x = shift + slot.position * LEDGER_CHAR_WIDTH;
      if (x > width) continue;
      const centerX = x + (slot.text.length * LEDGER_CHAR_WIDTH) / 2;
      const designX = narrow ? 700 : centerX;
      const designY = narrow ? 210 + (centerY / height - 0.22) * 412 : centerY;
      const { weight, clear } = weigh(designX, designY, narrow ? STAGE_WIDTH : width);

      golden = (golden + GOLDEN_STEP) % 1;
      let alpha: number;
      if (golden < 0.04 * weight) alpha = 0.36;
      else if (golden < 0.36 * weight) alpha = 0.3;
      else if (golden < 0.68 * weight) alpha = 0.15;
      else alpha = 0.065;
      alpha *= Math.max(0, Math.min(1, clear * 1.15));
      if (alpha < MIN_ALPHA) continue;

      const padding = Math.max(0, slot.position - previousEnd);
      let flicker: LedgerFlicker | null = null;
      if (random() < 0.3) {
        flicker = {
          duration: 4 + random() * 7,
          delay: -random() * 9,
          from: 0.25 + random() * 0.4,
        };
      }
      cells.push({ text: slot.text, x, y: centerY, alpha, padding, flicker });
      previousEnd = slot.position + slot.text.length;
    }

    rows.push({ top: centerY - LEDGER_PITCH / 2, left: shift, cells });
  }

  return rows;
}
