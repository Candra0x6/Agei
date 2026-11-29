"use client";

import { useRef, type ReactNode } from "react";
import { gsap, useGSAP } from "./gsap";
import { armed, type Teardown } from "./armed";
import { armCards, disarmCards, drawCards, sheen } from "./cards";
import { createSparks } from "./sparks";
import { EASE_OUT, HOW_PRIORITY, PIN_OK, PIN_SCRUB } from "./config";

const VIEWPORTS_PER_STEP = 0.72;
const SWAP_AT = 0.7;
const SWAP_LENGTH = 0.3;
const SETTLE_AT = 0.06;
const ACTIVE_SHIFT = 0.125;

const GRAPH_STOPS: ReadonlyArray<readonly [number, number]> = [
  [74, 34],
  [230, 34],
  [386, 34],
  [386, 102],
  [230, 102],
  [230, 154],
  [74, 154],
];
const GRAPH_COIN_SECONDS = 0.5;

type Counter = { element: HTMLElement; original: string };

function pick<T extends Element>(scope: Element, selector: string): T[] {
  return Array.from(scope.querySelectorAll<T>(selector));
}

function formatCount(value: number, decimals: number): string {
  return value.toFixed(decimals);
}

function addCounter(
  timeline: gsap.core.Timeline,
  counters: Counter[],
  element: HTMLElement,
  at: number,
  duration: number,
) {
  const target = Number(element.dataset.count ?? element.textContent ?? "0");
  const decimals = Number(element.dataset.decimals ?? "0");
  const proxy = { value: 0 };
  counters.push({ element, original: element.textContent ?? "" });
  element.textContent = formatCount(0, decimals);
  timeline.to(
    proxy,
    {
      value: target,
      duration,
      ease: "power2.out",
      onUpdate: () => {
        element.textContent = formatCount(proxy.value, decimals);
      },
    },
    at,
  );
}

function buildGraph(timeline: gsap.core.Timeline, card: HTMLElement) {
  const coin = card.querySelector<SVGCircleElement>(".ln-graph-coin");
  if (!coin) return;
  const [first, ...rest] = GRAPH_STOPS;
  if (!first) return;
  const lengths = rest.map(([x, y], index) => {
    const previous = GRAPH_STOPS[index];
    return Math.abs(x - (previous?.[0] ?? x)) + Math.abs(y - (previous?.[1] ?? y));
  });
  const total = lengths.reduce((sum, length) => sum + length, 0);

  gsap.set(coin, { attr: { cx: first[0], cy: first[1] }, opacity: 0 });
  const run = gsap.timeline();
  run.to(coin, { opacity: 1, duration: 0.02 });
  rest.forEach(([x, y], index) => {
    run.to(coin, { attr: { cx: x, cy: y }, duration: ((lengths[index] ?? 0) / total) * GRAPH_COIN_SECONDS, ease: "none" });
  });
  run.to(coin, { opacity: 0, duration: 0.03 });
  timeline.add(run, 0.04);
}

function buildPublish(timeline: gsap.core.Timeline, card: HTMLElement, at: number) {
  const bars = pick(card, ".ln-sheet-steps li");
  const chip = pick(card, ".ln-sheet-head .ln-chip");
  const seal = pick(card, ".ln-sheet-head .ln-seal");
  const sheet = pick(card, ".ln-sheet");
  const code = pick(card, ".ln-code");
  const copy = pick(card, ".ln-code-copy");
  const row = pick(card, ".ln-sheet-row");

  gsap.set(bars, { scaleX: 0, transformOrigin: "0 50%" });
  gsap.set(chip, { opacity: 0, scale: 0.6 });
  gsap.set(seal, { opacity: 0, scale: 2.4, rotation: -24 });
  gsap.set(code, { clipPath: "inset(0 100% 0 0)" });
  gsap.set([...copy, ...row], { opacity: 0, y: 10 });

  timeline
    .to(row, { opacity: 1, y: 0, duration: 0.15, ease: EASE_OUT }, at)
    .to(bars, { scaleX: 1, duration: 0.2, stagger: 0.03, ease: "power2.out" }, at + 0.02)
    .to(code, { clipPath: "inset(0 0% 0 0)", duration: 0.26, ease: "power2.inOut" }, at + 0.12)
    .to(chip, { opacity: 1, scale: 1, duration: 0.18, ease: "back.out(2.4)" }, at + 0.28)
    .to(seal, { opacity: 1, scale: 0.92, rotation: 0, duration: 0.14, ease: "power4.in" }, at + 0.3)
    .to(seal, { scale: 1, duration: 0.1, ease: "back.out(3)" }, ">")
    .to(sheet, { y: 2, duration: 0.05, yoyo: true, repeat: 1, ease: "power1.out" }, at + 0.44)
    .to(copy, { opacity: 1, y: 0, duration: 0.16, ease: EASE_OUT }, at + 0.34);
}

function buildPay(timeline: gsap.core.Timeline, card: HTMLElement, at: number) {
  const rows = pick(card, ".ln-pay-row");
  rows.forEach((row, index) => {
    const wire = row.querySelector<HTMLElement>(".ln-pay-wire");
    const dot = row.querySelector<HTMLElement>(".ln-pay-dot");
    const chip = row.querySelector<HTMLElement>(".ln-chip");
    if (!wire || !dot || !chip) return;
    const reverse = wire.dataset.reverse === "true";
    const travel = () => Math.max(0, wire.clientWidth - 6) * (reverse ? -1 : 1);
    const start = at + index * 0.1;

    gsap.set(row, { opacity: 0, x: -24 });
    gsap.set(chip, { opacity: 0, scale: 0.7 });
    gsap.set(dot, { opacity: 0, x: 0 });

    timeline
      .to(row, { opacity: 1, x: 0, duration: 0.1, ease: EASE_OUT }, start)
      .to(dot, { opacity: 1, duration: 0.02 }, start + 0.08)
      .to(dot, { x: travel, duration: 0.14, ease: "none" }, start + 0.08)
      .to(dot, { opacity: 0, duration: 0.02 }, start + 0.22)
      .to(chip, { opacity: 1, scale: 1, duration: 0.12, ease: "back.out(2.6)" }, start + 0.2);
  });
}

function buildMonitor(timeline: gsap.core.Timeline, card: HTMLElement, at: number, counters: Counter[]) {
  const tiles = pick(card, ".ln-mon-tile");
  const spark = pick(card, ".ln-mon-spark");
  const call = pick(card, ".ln-mon-call");
  const chip = pick(card, ".ln-mon-call .ln-chip");

  gsap.set(tiles, { opacity: 0, y: 26 });
  gsap.set(spark, { clipPath: "inset(0 100% 0 0)" });
  gsap.set(call, { opacity: 0, y: 18 });
  gsap.set(chip, { scale: 0.6 });

  timeline.to(tiles, { opacity: 1, y: 0, duration: 0.22, stagger: 0.08, ease: EASE_OUT }, at);
  pick<HTMLElement>(card, "[data-count]").forEach((element, index) => addCounter(timeline, counters, element, at + 0.04 + index * 0.08, 0.4));
  timeline
    .to(spark, { clipPath: "inset(0 0% 0 0)", duration: 0.4, ease: "power2.inOut" }, at + 0.2)
    .to(call, { opacity: 1, y: 0, duration: 0.2, ease: EASE_OUT }, at + 0.5)
    .to(chip, { scale: 1, duration: 0.2, ease: "back.out(3)" }, at + 0.62);
}

function buildStory(root: HTMLElement, section: HTMLElement): Teardown | null {
  const cards = pick<HTMLElement>(root, ".ln-step");
  const labels = pick<HTMLElement>(root, ".ln-how-label");
  const dots = pick<HTMLElement>(root, ".ln-how-dot");
  const line = root.querySelector<HTMLElement>(".ln-how-line");
  const fill = root.querySelector<HTMLElement>(".ln-how-fill");
  const coin = root.querySelector<HTMLElement>(".ln-how-coin");
  const [build, publish, pay, monitor] = cards;
  if (!line || !fill || !coin || !build || !publish || !pay || !monitor) return null;
  if (labels.length !== cards.length || dots.length !== cards.length) return null;

  const counters: Counter[] = [];
  const last = cards.length - 1;
  const lineWidth = () => line.offsetWidth;
  const stage = root.querySelector<HTMLElement>(".ln-steps");
  const sparks = createSparks();
  armCards(cards);
  let activeIndex = 0;
  const markActive = (index: number) => {
    cards.forEach((card, position) => {
      card.dataset.active = position === index ? "true" : "false";
    });
  };
  markActive(activeIndex);

  const wires = pick(build, ".ln-graph-wire");
  const nodes = pick(build, ".ln-graph > g");
  gsap.set(wires, { strokeDasharray: 1, strokeDashoffset: 1 });
  gsap.set(nodes, { opacity: 0 });
  gsap.set(cards.slice(1), { opacity: 0, y: 70, scale: 1.04, rotation: 1.5 });
  gsap.set(fill, { scaleX: 0, transformOrigin: "0 50%" });
  gsap.set(coin, { x: 0 });
  gsap.set(labels, { opacity: 0.32 });
  gsap.set(dots, { opacity: 0.25, scale: 1 });
  gsap.set([labels[0], dots[0]], { opacity: 1 });

  gsap.from(root, {
    opacity: 0,
    y: 60,
    duration: 1.1,
    ease: EASE_OUT,
    clearProps: "transform,opacity",
    onStart: () => drawCards([build]),
    scrollTrigger: { trigger: section, start: "top 82%", once: true },
  });

  gsap
    .timeline({ scrollTrigger: { trigger: section, start: "top 72%", once: true } })
    .to(wires, { strokeDashoffset: 0, duration: 0.8, stagger: 0.18, ease: "power2.inOut" })
    .to(nodes, { opacity: 1, duration: 0.45, stagger: 0.1, ease: EASE_OUT }, 0.1);

  const timeline = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: section,
      start: "top top",
      end: () => `+=${Math.round(window.innerHeight * VIEWPORTS_PER_STEP * cards.length)}`,
      pin: true,
      scrub: PIN_SCRUB,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      refreshPriority: HOW_PRIORITY,
      onUpdate: (self) => {
        const next = Math.min(last, Math.floor(self.progress * cards.length + ACTIVE_SHIFT));
        if (next === activeIndex) return;
        activeIndex = next;
        markActive(next);
      },
    },
  });

  buildGraph(timeline, build);
  buildPublish(timeline, publish, 1 + SETTLE_AT);
  buildPay(timeline, pay, 2 + SETTLE_AT);
  buildMonitor(timeline, monitor, 3 + SETTLE_AT, counters);

  cards.slice(0, last).forEach((card, index) => {
    const next = cards[index + 1];
    const label = labels[index];
    const nextLabel = labels[index + 1];
    const dot = dots[index];
    const nextDot = dots[index + 1];
    if (!next || !label || !nextLabel || !dot || !nextDot) return;
    const at = index + SWAP_AT;
    const share = (index + 1) / last;
    timeline
      .to(card, { opacity: 0, y: -70, scale: 0.93, rotation: -1.5, duration: SWAP_LENGTH, ease: "power2.in" }, at)
      .to(next, { opacity: 1, y: 0, scale: 1, rotation: 0, duration: SWAP_LENGTH + 0.05, ease: "power2.out" }, at + 0.05)
      .to(coin, { x: () => lineWidth() * share, duration: SWAP_LENGTH + 0.05, ease: "power2.inOut" }, at)
      .to(fill, { scaleX: share, duration: SWAP_LENGTH + 0.05, ease: "power2.inOut" }, at)
      .to(label, { opacity: 0.55, duration: 0.2 }, at)
      .to(nextLabel, { opacity: 1, duration: 0.2 }, at + 0.12)
      .to(nextDot, { opacity: 1, scale: 1.5, duration: 0.2, ease: "back.out(2)" }, at + 0.12)
      .to(dot, { scale: 1, duration: 0.2 }, at + 0.12)
      .call(
        () => {
          drawCards([next]);
          sheen(next);
          if (stage) sparks.burst(stage, next.offsetLeft + next.offsetWidth / 2, next.offsetTop + 36, "star", 5);
        },
        [],
        at + 0.2,
      );
  });
  timeline.to({}, { duration: 0.4 }, cards.length - 0.4);

  return () => {
    sparks.dispose();
    disarmCards(cards);
    cards.forEach((card) => delete card.dataset.active);
    counters.forEach(({ element, original }) => {
      element.textContent = original;
    });
  };
}

export function HowStory({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = rootRef.current;
      const section = root?.closest("section");
      if (!root || !section) return;
      const mm = gsap.matchMedia();
      mm.add(PIN_OK, () => armed(section, () => buildStory(root, section)));
      return () => mm.revert();
    },
    { scope: rootRef },
  );

  return (
    <div ref={rootRef} className="ln-how-story">
      {children}
    </div>
  );
}
