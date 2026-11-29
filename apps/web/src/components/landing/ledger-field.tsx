"use client";

import { useEffect, useRef } from "react";
import {
  LEDGER_CHAR_WIDTH,
  LEDGER_DESIGN_HEIGHT,
  STAGE_WIDTH,
  buildLedger,
  isNarrowWidth,
  type LedgerRow,
} from "./ledger-model";

const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
const SCRAMBLE_RADIUS = 140;
const SCRAMBLE_TICKS = 5;
const SCRAMBLE_TICK_MS = 110;
const SCRAMBLE_COOLDOWN_MS = 400;
const REBUILD_WIDTH_DELTA = 200;
const REBUILD_HEIGHT_DELTA = 100;

type LiveCell = {
  element: HTMLSpanElement;
  text: string;
  x: number;
  y: number;
  busy: boolean;
};

function scrambleText(text: string): string {
  let output = "";
  for (const char of text) {
    output += /[A-Z0-9]/.test(char)
      ? (GLYPHS[Math.floor(Math.random() * GLYPHS.length)] ?? char)
      : char;
  }
  return output;
}

function paintRows(root: HTMLElement, rows: LedgerRow[]): LiveCell[] {
  const live: LiveCell[] = [];
  const fragment = document.createDocumentFragment();

  for (const row of rows) {
    const rowElement = document.createElement("div");
    rowElement.className = "ln-row";
    rowElement.style.top = `${row.top}px`;
    rowElement.style.left = `${row.left}px`;

    for (const cell of row.cells) {
      if (cell.padding > 0) rowElement.appendChild(document.createTextNode(" ".repeat(cell.padding)));
      const element = document.createElement("span");
      element.className = "ln-it";
      element.textContent = cell.text;
      element.style.setProperty("--a", cell.alpha.toFixed(3));
      if (cell.flicker) {
        element.classList.add("f");
        element.style.setProperty("--d", `${cell.flicker.duration.toFixed(1)}s`);
        element.style.setProperty("--dl", `${cell.flicker.delay.toFixed(1)}s`);
        element.style.setProperty("--o1", cell.flicker.from.toFixed(2));
      }
      rowElement.appendChild(element);
      live.push({ element, text: cell.text, x: cell.x, y: cell.y, busy: false });
    }
    fragment.appendChild(rowElement);
  }

  root.replaceChildren(fragment);
  return live;
}

export function LedgerField({ items }: { items: readonly string[] }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const frameElement = root.closest(".ln-frame");
    const cancelers = new Set<() => void>();
    let live: LiveCell[] = [];
    let built: { width: number; height: number } | null = null;
    let pointerX = -1e4;
    let pointerY = -1e4;
    let sweepQueued = false;
    let frame = 0;

    const cancelAll = () => {
      cancelers.forEach((cancel) => cancel());
      cancelers.clear();
    };

    const rebuild = (width: number, height: number) => {
      cancelAll();
      live = paintRows(root, buildLedger(items, width, height));
      built = { width, height };
    };

    const scrambleCell = (cell: LiveCell) => {
      cell.busy = true;
      cell.element.classList.add("hot");
      cell.element.style.opacity = "1";
      cell.element.textContent = scrambleText(cell.text);

      let ticks = 0;
      let cooldown = 0;
      const interval = window.setInterval(() => {
        ticks += 1;
        cell.element.textContent = ticks > SCRAMBLE_TICKS ? cell.text : scrambleText(cell.text);
        if (ticks > SCRAMBLE_TICKS) {
          window.clearInterval(interval);
          cooldown = window.setTimeout(() => {
            cell.element.classList.remove("hot");
            cell.element.style.opacity = "";
            cell.busy = false;
            cancelers.delete(cancel);
          }, SCRAMBLE_COOLDOWN_MS);
        }
      }, SCRAMBLE_TICK_MS);

      const cancel = () => {
        window.clearInterval(interval);
        window.clearTimeout(cooldown);
      };
      cancelers.add(cancel);
    };

    const sweep = () => {
      sweepQueued = false;
      const rect = root.getBoundingClientRect();
      const scale = root.clientWidth > 0 ? rect.width / root.clientWidth : 1;
      const localX = (pointerX - rect.left) / scale;
      const localY = (pointerY - rect.top) / scale;

      for (const cell of live) {
        if (cell.busy) continue;
        const dx = cell.x + (cell.text.length * LEDGER_CHAR_WIDTH) / 2 - localX;
        const dy = cell.y - localY;
        if (dx * dx + dy * dy > SCRAMBLE_RADIUS * SCRAMBLE_RADIUS) continue;
        scrambleCell(cell);
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (calm.matches || event.pointerType === "touch" || frameElement?.hasAttribute("data-off")) return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!sweepQueued) {
        sweepQueued = true;
        frame = window.requestAnimationFrame(sweep);
      }
    };

    const observer = new ResizeObserver(() => {
      const width = root.clientWidth || STAGE_WIDTH;
      const height = root.clientHeight || LEDGER_DESIGN_HEIGHT;
      const previous = built;
      const narrow = isNarrowWidth(width);
      const shouldRebuild =
        previous === null ||
        narrow !== isNarrowWidth(previous.width) ||
        Math.abs(width - previous.width) > REBUILD_WIDTH_DELTA ||
        Math.abs(height - previous.height) > REBUILD_HEIGHT_DELTA;
      if (shouldRebuild) rebuild(width, height);
    });

    observer.observe(root);
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.cancelAnimationFrame(frame);
      cancelAll();
      root.replaceChildren();
    };
  }, [items]);

  return <div ref={rootRef} className="ln-ledger" aria-hidden="true" />;
}
