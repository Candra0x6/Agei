export type Ellipse = { cx: number; cy: number; rx: number; ry: number };

export type LedgerMode = "hero" | "texture";

export type LedgerOptions = {
  width: number;
  height: number;
  seed: number;
  items: readonly string[];
  mode: LedgerMode;
  bright: Ellipse | null;
  clear: Ellipse | null;
  fadeTop: number;
  textureAlpha: number;
  intensity: number;
  flickerShare: number;
  charWidth: number;
  pitch: number;
};

export type LedgerFlicker = { duration: number; delay: number; from: number };

export type LedgerCell = {
  index: number;
  text: string;
  x: number;
  y: number;
  alpha: number;
  flicker: LedgerFlicker | null;
};

export type LedgerRow = { top: number; cells: LedgerCell[] };

export const HERO_BRIGHT: Ellipse = { cx: 0.515, cy: 0.246, rx: 0.33, ry: 0.169 };
export const HERO_CLEAR: Ellipse = { cx: 0.48, cy: 0.484, rx: 0.295, ry: 0.124 };
export const EMPTY_CLEAR: Ellipse = { cx: 0.5, cy: 0.5, rx: 0.32, ry: 0.3 };

const GOLDEN = 0.6180339887;

export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function smoothstep(a: number, b: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function ellipseDistance(x: number, y: number, e: Ellipse): number {
  const dx = (x - e.cx) / e.rx;
  const dy = (y - e.cy) / e.ry;
  return Math.sqrt(dx * dx + dy * dy);
}

export function buildLedger(options: LedgerOptions): LedgerRow[] {
  const { width, height, seed, items, mode, bright, clear, charWidth, pitch } = options;
  if (width <= 0 || height <= 0 || items.length === 0) return [];

  const random = createRandom(seed);
  const rowCount = Math.floor((height - 4) / pitch);
  const count = items.length;
  let golden = 0.37;
  const rows: LedgerRow[] = [];

  for (let k = 0; k <= rowCount; k += 1) {
    const centreY = pitch * k + pitch / 2 + 2;
    const gapPx = 26 + Math.floor(random() * 10);
    const gapChars = Math.max(2, Math.round(gapPx / charWidth));
    const startX = 40 + Math.floor(random() * 108);
    const firstItem = Math.floor(random() * count);
    const cells: LedgerCell[] = [];
    let cursor = startX - Math.floor(random() * 6) * charWidth * 6;
    let itemIndex = firstItem;

    while (cursor < width) {
      const text = items[itemIndex % count] ?? "";
      const left = cursor;
      const midX = left + (text.length * charWidth) / 2;
      cursor += (text.length + gapChars) * charWidth;
      itemIndex += 1;
      if (left + text.length * charWidth < 0) continue;

      const nx = midX / width;
      const ny = centreY / height;
      const hole = clear ? ellipseDistance(nx, ny, clear) : 2;
      const clearWeight = clear ? smoothstep(0.95, 1.35, hole) : 1;

      golden = (golden + GOLDEN) % 1;
      let alpha: number;
      if (mode === "texture") {
        alpha = options.textureAlpha * (0.7 + 0.6 * golden);
      } else {
        const brightWeight = bright
          ? (1 - smoothstep(0.85, 1.2, ellipseDistance(nx, ny, bright))) *
            smoothstep(options.fadeTop, options.fadeTop + 0.03, ny)
          : 1;
        if (golden < 0.04 * brightWeight) alpha = 0.36;
        else if (golden < 0.36 * brightWeight) alpha = 0.3;
        else if (golden < 0.68 * brightWeight) alpha = 0.15;
        else alpha = 0.065;
      }
      alpha *= Math.max(0, Math.min(1, clearWeight * 1.15)) * options.intensity;

      const flickerDraw = random();
      const flickerDuration = 4 + random() * 7;
      const flickerDelay = -random() * 9;
      const flickerFrom = 0.25 + random() * 0.4;
      if (alpha < 0.012) continue;

      cells.push({
        index: -1,
        text,
        x: left,
        y: centreY,
        alpha,
        flicker:
          flickerDraw < options.flickerShare
            ? { duration: flickerDuration, delay: flickerDelay, from: flickerFrom }
            : null,
      });
    }
    rows.push({ top: centreY - pitch / 2, cells });
  }

  let counter = 0;
  for (const row of rows) {
    for (const cell of row.cells) {
      cell.index = counter;
      counter += 1;
    }
  }
  return rows;
}

const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";

export function scrambleText(text: string, random: () => number): string {
  let out = "";
  for (const char of text) {
    out += /[A-Z0-9]/.test(char) ? (GLYPHS[Math.floor(random() * GLYPHS.length)] ?? char) : char;
  }
  return out;
}
