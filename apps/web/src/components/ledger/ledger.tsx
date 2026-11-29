"use client";

import { memo, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { cn } from "@/lib/utils/cn";
import { useFinePointer, useReducedMotion } from "@/lib/utils/use-media-query";
import { LEDGER_VOCABULARY } from "./vocabulary";
import {
  EMPTY_CLEAR,
  HERO_BRIGHT,
  HERO_CLEAR,
  buildLedger,
  createRandom,
  scrambleText,
  type Ellipse,
  type LedgerCell,
  type LedgerMode,
  type LedgerRow,
} from "./layout";

const FONT_SIZE = 9;
const CHAR_WIDTH = FONT_SIZE * 0.6;
const PITCH = 13;
const SCRAMBLE_RADIUS = 140;
const SIZE_STEP = 48;

export type LedgerVariant = "hero" | "texture" | "empty";

export type LedgerProps = {
  variant?: LedgerVariant;
  items?: readonly string[];
  seed?: number;
  bright?: Ellipse | null;
  clear?: Ellipse | null;
  intensity?: number;
  textureAlpha?: number;
  flicker?: boolean;
  scramble?: boolean;
  className?: string;
};

type VariantPreset = {
  mode: LedgerMode;
  bright: Ellipse | null;
  clear: Ellipse | null;
  flickerShare: number;
};

const PRESETS: Record<LedgerVariant, VariantPreset> = {
  hero: { mode: "hero", bright: HERO_BRIGHT, clear: HERO_CLEAR, flickerShare: 0.3 },
  texture: { mode: "texture", bright: null, clear: null, flickerShare: 0.12 },
  empty: { mode: "texture", bright: null, clear: EMPTY_CLEAR, flickerShare: 0.12 },
};

export function Ledger({
  variant = "texture",
  items = LEDGER_VOCABULARY,
  seed = 20261013,
  bright,
  clear,
  intensity = 1,
  textureAlpha = 0.055,
  flicker = false,
  scramble = false,
  className,
}: LedgerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const reducedMotion = useReducedMotion();
  const finePointer = useFinePointer();

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    let frame = 0;
    const measure = () => {
      const width = Math.ceil(node.clientWidth / SIZE_STEP) * SIZE_STEP;
      const height = Math.ceil(node.clientHeight / SIZE_STEP) * SIZE_STEP;
      setSize((previous) =>
        previous && previous.width === width && previous.height === height
          ? previous
          : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    observer.observe(node);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  const preset = PRESETS[variant];
  const rows = useMemo<LedgerRow[]>(() => {
    if (!size) return [];
    return buildLedger({
      width: size.width,
      height: size.height,
      seed,
      items,
      mode: preset.mode,
      bright: bright === undefined ? preset.bright : bright,
      clear: clear === undefined ? preset.clear : clear,
      fadeTop: 0.09,
      textureAlpha,
      intensity,
      flickerShare: preset.flickerShare,
      charWidth: CHAR_WIDTH,
      pitch: PITCH,
    });
  }, [size, seed, items, preset, bright, clear, textureAlpha, intensity]);

  const animated = flicker && !reducedMotion;
  const scrambleEnabled = scramble && finePointer && !reducedMotion;

  useScramble(containerRef, rows, scrambleEnabled);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-animated={animated}
      className={cn("ledger-field", className)}
    >
      <LedgerRows rows={rows} />
    </div>
  );
}

const LedgerRows = memo(function LedgerRows({ rows }: { rows: LedgerRow[] }) {
  return (
    <>
      {rows.map((row) => (
        <div key={row.top} className="ledger-row" style={{ top: row.top }}>
          {row.cells.map((cell) => (
            <LedgerItem key={cell.index} cell={cell} />
          ))}
        </div>
      ))}
    </>
  );
});

function LedgerItem({ cell }: { cell: LedgerCell }) {
  const style: Record<string, string | number> = {
    position: "absolute",
    left: cell.x,
    color: `rgba(0,0,0,${cell.alpha.toFixed(3)})`,
  };
  if (cell.flicker) {
    style["--d"] = `${cell.flicker.duration.toFixed(1)}s`;
    style["--dl"] = `${cell.flicker.delay.toFixed(1)}s`;
    style["--o1"] = cell.flicker.from.toFixed(2);
  }
  return (
    <span
      className="ledger-item"
      data-index={cell.index}
      data-text={cell.text}
      data-flicker={cell.flicker ? "true" : undefined}
      style={style}
    >
      {cell.text}
    </span>
  );
}

function useScramble(
  containerRef: RefObject<HTMLDivElement | null>,
  rows: LedgerRow[],
  enabled: boolean,
) {
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  useEffect(() => {
    if (!enabled) return;
    const container = containerRef.current;
    if (!container) return;

    const random = createRandom(Math.floor(Math.random() * 4294967296));
    const busy = new Set<number>();
    const timers = new Set<ReturnType<typeof setTimeout> | ReturnType<typeof setInterval>>();
    let pointerX = -1e4;
    let pointerY = -1e4;
    let queued = false;

    const sweep = () => {
      queued = false;
      const rect = container.getBoundingClientRect();
      const mx = pointerX - rect.left;
      const my = pointerY - rect.top;
      if (mx < -SCRAMBLE_RADIUS || my < -SCRAMBLE_RADIUS) return;
      if (mx > rect.width + SCRAMBLE_RADIUS || my > rect.height + SCRAMBLE_RADIUS) return;

      for (const row of rowsRef.current) {
        if (Math.abs(row.top + PITCH / 2 - my) > SCRAMBLE_RADIUS) continue;
        for (const cell of row.cells) {
          if (busy.has(cell.index)) continue;
          const dx = cell.x + (cell.text.length * CHAR_WIDTH) / 2 - mx;
          const dy = cell.y - my;
          if (dx * dx + dy * dy > SCRAMBLE_RADIUS * SCRAMBLE_RADIUS) continue;
          const element = container.querySelector<HTMLElement>(`[data-index="${cell.index}"]`);
          if (!element) continue;

          busy.add(cell.index);
          element.dataset.hot = "true";
          element.textContent = scrambleText(cell.text, random);
          let ticks = 0;
          const interval = setInterval(() => {
            ticks += 1;
            element.textContent = ticks > 5 ? cell.text : scrambleText(cell.text, random);
            if (ticks > 5) {
              clearInterval(interval);
              timers.delete(interval);
              const restore = setTimeout(() => {
                delete element.dataset.hot;
                busy.delete(cell.index);
                timers.delete(restore);
              }, 400);
              timers.add(restore);
            }
          }, 110);
          timers.add(interval);
        }
      }
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!queued) {
        queued = true;
        requestAnimationFrame(sweep);
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      for (const timer of timers) {
        clearTimeout(timer);
        clearInterval(timer);
      }
      timers.clear();
      for (const element of container.querySelectorAll<HTMLElement>("[data-hot]")) {
        delete element.dataset.hot;
        element.textContent = element.dataset.text ?? element.textContent;
      }
    };
  }, [containerRef, enabled]);
}
