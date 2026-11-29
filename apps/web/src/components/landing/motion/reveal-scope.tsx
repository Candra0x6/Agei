"use client";

import { useRef, type ReactNode } from "react";
import { gsap, useGSAP } from "./gsap";
import { EASE_OUT, EASE_SETTLE, FLOW_OK, MOTION_OK, REVEAL_START } from "./config";
import { armCards, disarmCards, drawCards } from "./cards";
import { revealLines } from "./split";

const CLEAR = "transform,opacity";

type GroupKind = "rise" | "pop";

const tilt = (index: number) => (index % 2 === 0 ? -2 : 2);

const GROUP_VARS: Record<GroupKind, gsap.TweenVars> = {
  rise: { opacity: 0, y: 40, rotation: tilt, duration: 1, ease: "back.out(1.3)", stagger: 0.1 },
  pop: {
    opacity: 0,
    y: 30,
    scale: 0.86,
    rotation: tilt,
    duration: 0.95,
    ease: "back.out(1.5)",
    stagger: { each: 0.07, from: "center" },
  },
};

function isGroupKind(value: string | undefined): value is GroupKind {
  return value === "rise" || value === "pop";
}

function revealHead(root: HTMLElement): Array<() => void> {
  const head = root.querySelector<HTMLElement>(".ln-sec-head");
  if (!head) return [];
  const trigger = () => ({ trigger: head, start: REVEAL_START, once: true });
  const eyebrow = head.querySelector(".ln-sec-eyebrow");
  const title = head.querySelector(".ln-sec-title");
  const line = head.querySelector(".ln-sec-line");
  const cleanups: Array<() => void> = [];

  if (eyebrow) gsap.from(eyebrow, { opacity: 0, y: 14, duration: 0.8, ease: EASE_OUT, clearProps: CLEAR, scrollTrigger: trigger() });
  if (title) cleanups.push(revealLines(title, { duration: 1.15, stagger: 0.1, ease: EASE_SETTLE, scrollTrigger: trigger() }));
  if (line) gsap.from(line, { opacity: 0, y: 18, duration: 0.9, delay: 0.25, ease: EASE_OUT, clearProps: CLEAR, scrollTrigger: trigger() });
  return cleanups;
}

function revealGroups(root: HTMLElement): Array<() => void> {
  const armed: Element[] = [];

  root.querySelectorAll<HTMLElement>("[data-reveal-group]").forEach((group) => {
    const kind = group.dataset.revealGroup;
    const items = Array.from(group.querySelectorAll("[data-reveal]"));
    if (items.length === 0) return;
    armCards(items);
    armed.push(...items);
    gsap.from(items, {
      ...GROUP_VARS[isGroupKind(kind) ? kind : "rise"],
      clearProps: CLEAR,
      onStart: () => drawCards(items),
      scrollTrigger: { trigger: group, start: REVEAL_START, once: true },
    });
  });

  root.querySelectorAll<HTMLElement>("[data-reveal]").forEach((item) => {
    if (item.closest("[data-reveal-group]")) return;
    armCards([item]);
    armed.push(item);
    gsap.from(item, {
      opacity: 0,
      y: 48,
      rotation: -1,
      duration: 1.1,
      ease: "back.out(1.2)",
      clearProps: CLEAR,
      onStart: () => drawCards([item]),
      scrollTrigger: { trigger: item, start: REVEAL_START, once: true },
    });
  });

  return [() => disarmCards(armed)];
}

function revealFlow(root: HTMLElement): Array<() => void> {
  const items = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal-flow]"));
  armCards(items);
  items.forEach((item) => {
    gsap.from(item, {
      opacity: 0,
      y: 36,
      rotation: -1.4,
      duration: 0.9,
      ease: "back.out(1.3)",
      clearProps: CLEAR,
      onStart: () => drawCards([item]),
      scrollTrigger: { trigger: item, start: "top 90%", once: true },
    });
  });
  return [() => disarmCards(items)];
}

function drawRule(section: HTMLElement | null) {
  const rule = section?.querySelector<HTMLElement>(".ln-sec-rule");
  if (!section || !rule) return;
  gsap.set(rule, { scaleX: 0 });
  gsap.to(rule, {
    scaleX: 1,
    ease: "none",
    scrollTrigger: { trigger: section, start: "top 98%", end: "top 58%", scrub: true },
  });
}

export function RevealScope({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = ref.current;
      if (!root) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        drawRule(root.closest("section"));
        const cleanups = [...revealHead(root), ...revealGroups(root)];
        return () => cleanups.forEach((cleanup) => cleanup());
      });
      mm.add(FLOW_OK, () => {
        const cleanups = revealFlow(root);
        return () => cleanups.forEach((cleanup) => cleanup());
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
