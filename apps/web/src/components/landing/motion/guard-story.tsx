"use client";

import { useRef, type ReactNode } from "react";
import { gsap, useGSAP } from "./gsap";
import { armed, type Teardown } from "./armed";
import { sheen } from "./cards";
import { createSparks, type Sparks } from "./sparks";
import { EASE_OUT, FLOW_OK, FLOW_SCRUB_SECONDS, GUARD_PRIORITY, PIN_OK, PIN_SCRUB } from "./config";

const PIN_VIEWPORTS = 1.7;
const SEQUENCE_UNITS = 5.6;
const CURSOR_FROM_X = 84;
const CURSOR_FROM_Y = 70;

type Counter = { element: HTMLElement; original: string };
type TriggerVars = Exclude<gsap.AnimationVars["scrollTrigger"], gsap.DOMTarget | undefined>;

function pick<T extends Element>(scope: Element, selector: string): T[] {
  return Array.from(scope.querySelectorAll<T>(selector));
}

function counterOf(card: Element, index: number): HTMLElement | null {
  return pick<HTMLElement>(card, "[data-count]")[index] ?? null;
}

function addCount(
  timeline: gsap.core.Timeline,
  counters: Counter[],
  element: HTMLElement | null,
  to: number,
  at: number,
  duration: number,
  ease: string,
  track: { value: number },
) {
  if (!element) return;
  const decimals = Number(element.dataset.decimals ?? "0");
  timeline.to(
    track,
    {
      value: to,
      duration,
      ease,
      onUpdate: () => {
        element.textContent = track.value.toFixed(decimals);
      },
    },
    at,
  );
  if (!counters.some((counter) => counter.element === element)) {
    counters.push({ element, original: element.textContent ?? "" });
  }
}

function buildSequence(card: HTMLElement, host: HTMLElement, sparks: Sparks, scrollTrigger: TriggerVars, counters: Counter[]): boolean {
  const limits = pick<HTMLElement>(card, ".ln-limit");
  const [perCall, perDay] = limits;
  const solid = card.querySelector<HTMLElement>(".ln-guard-frame-solid");
  const dashed = card.querySelector<HTMLElement>(".ln-guard-frame-dashed");
  const avatar = card.querySelector<HTMLElement>(".ln-avatar");
  const revoke = card.querySelector<HTMLElement>(".ln-revoke");
  const revokeOn = card.querySelector<HTMLElement>(".ln-revoke-on");
  const revoked = card.querySelector<HTMLElement>(".ln-revoked-chip");
  const cursor = card.querySelector<HTMLElement>(".ln-guard-cursor");
  const active = card.querySelector<HTMLElement>(".ln-chip-active");
  const limitChip = card.querySelector<HTMLElement>(".ln-chip-limit");
  const codeChip = card.querySelector<HTMLElement>(".ln-chip-code");
  const over = card.querySelector<HTMLElement>(".ln-bar-over");
  const seal = card.querySelector<HTMLElement>(".ln-seal");
  if (!perCall || !perDay || !solid || !dashed || !avatar || !revoke || !revokeOn) return false;
  if (!revoked || !cursor || !active || !limitChip || !codeChip || !over || !seal) return false;

  const fills = pick<HTMLElement>(card, ".ln-bar-fill");
  const [callFill, dayFill] = fills;
  if (!callFill || !dayFill) return false;
  const dayBar = perDay.querySelector<HTMLElement>(".ln-bar");

  gsap.set(fills, { x: 0, xPercent: -100 });
  gsap.set(over, { opacity: 0 });
  gsap.set(limitChip, { opacity: 0, scale: 0.7 });
  gsap.set(codeChip, { opacity: 0, scale: 0.8 });
  gsap.set(revoked, { opacity: 0, scale: 0.8 });
  gsap.set(cursor, { opacity: 0, x: CURSOR_FROM_X, y: CURSOR_FROM_Y });
  gsap.set(seal, { opacity: 0, scale: 2.4, rotation: -24 });

  const origin = (element: HTMLElement, fromRight: boolean) => {
    const hostBox = host.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    return { x: (fromRight ? box.right - 14 : box.left + box.width / 2) - hostBox.left, y: box.top + box.height / 2 - hostBox.top };
  };
  [counterOf(perCall, 0), counterOf(perDay, 0)].forEach((element) => {
    if (!element) return;
    counters.push({ element, original: element.textContent ?? "" });
    element.textContent = (0).toFixed(Number(element.dataset.decimals ?? "0"));
  });

  const callCount = { value: 0 };
  const dayCount = { value: 0 };
  const timeline = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger });

  timeline.to(callFill, { xPercent: -40, duration: 1.2, ease: "power1.inOut" }, 0.1);
  addCount(timeline, counters, counterOf(perCall, 0), 0.03, 0.1, 1.2, "power1.inOut", callCount);
  timeline.to(dayFill, { xPercent: 0, duration: 1.5, ease: "power1.inOut" }, 1.1);
  addCount(timeline, counters, counterOf(perDay, 0), 0.1, 1.1, 1.5, "power1.inOut", dayCount);
  timeline.to(over, { opacity: 1, duration: 0.2 }, 2.45);

  if (dayBar) timeline.to(dayBar, { scaleY: 1.9, duration: 0.12, yoyo: true, repeat: 1, ease: "power2.out" }, 2.6);
  timeline
    .to(card, { x: -7, duration: 0.06 }, 2.6)
    .to(card, { x: 6, duration: 0.08 }, ">")
    .to(card, { x: -4, duration: 0.08 }, ">")
    .to(card, { x: 0, duration: 0.1 }, ">")
    .to(limitChip, { opacity: 1, scale: 1, duration: 0.25, ease: "back.out(2.4)" }, 2.7)
    .call(
      () => {
        sheen(card);
        if (dayBar) {
          const at = origin(dayBar, true);
          sparks.burst(host, at.x, at.y, "coin", 6);
        }
      },
      [],
      2.62,
    );

  timeline.to(cursor, { opacity: 1, x: 0, y: 0, duration: 0.7, ease: "power2.out" }, 3.1);
  timeline
    .to(revoke, { scale: 0.9, duration: 0.12, ease: "power2.in" }, 3.8)
    .to(cursor, { scale: 0.85, duration: 0.12, ease: "power2.in" }, 3.8)
    .to(revokeOn, { opacity: 1, duration: 0.1 }, 3.82)
    .to(seal, { opacity: 1, scale: 0.92, rotation: 0, duration: 0.14, ease: "power4.in" }, 3.84)
    .to(seal, { scale: 1, duration: 0.1, ease: "back.out(3)" }, ">")
    .call(
      () => {
        const at = origin(seal, false);
        sparks.burst(host, at.x, at.y, "star", 5);
      },
      [],
      3.98,
    )
    .to(revoke, { scale: 1, duration: 0.2, ease: "back.out(3)" }, 3.95)
    .to(cursor, { scale: 1, duration: 0.2, ease: "back.out(3)" }, 3.95);

  timeline
    .to(solid, { opacity: 0, duration: 0.5 }, 4.1)
    .to(dashed, { opacity: 1, duration: 0.5 }, 4.1)
    .to(card, { scale: 0.985, duration: 0.2, yoyo: true, repeat: 1, ease: "power2.out" }, 4.1)
    .to(revoke, { opacity: 0, duration: 0.2 }, 4.2)
    .to(revoked, { opacity: 1, scale: 1, duration: 0.28, ease: "back.out(2.4)" }, 4.25)
    .to(active, { opacity: 0, duration: 0.25 }, 4.2)
    .to(limitChip, { opacity: 0, duration: 0.2 }, 4.3)
    .to(codeChip, { opacity: 1, scale: 1, duration: 0.25, ease: "back.out(2.2)" }, 4.4)
    .to(fills, { xPercent: -100, duration: 0.7, stagger: 0.1, ease: "power2.inOut" }, 4.2)
    .to(over, { opacity: 0, duration: 0.3 }, 4.3)
    .to(avatar, { opacity: 0.4, duration: 0.4 }, 4.3)
    .to(cursor, { opacity: 0, duration: 0.3 }, 4.45);

  addCount(timeline, counters, counterOf(perCall, 0), 0, 4.2, 0.7, "power2.inOut", callCount);
  addCount(timeline, counters, counterOf(perDay, 0), 0, 4.3, 0.7, "power2.inOut", dayCount);
  timeline.to({}, { duration: SEQUENCE_UNITS - 5.2 }, 5.2);
  return true;
}

function buildStory(root: HTMLElement, section: HTMLElement, pinned: boolean): Teardown | null {
  const card = root.querySelector<HTMLElement>('[data-guard="live"]');
  if (!card) return null;
  const counters: Counter[] = [];
  const sparks = createSparks();

  const scrollTrigger: TriggerVars = pinned
    ? {
        trigger: section,
        start: "top top",
        end: () => `+=${Math.round(window.innerHeight * PIN_VIEWPORTS)}`,
        pin: true,
        scrub: PIN_SCRUB,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        refreshPriority: GUARD_PRIORITY,
      }
    : { trigger: card, start: "top 72%", end: "bottom 32%", scrub: FLOW_SCRUB_SECONDS };

  if (!buildSequence(card, root, sparks, scrollTrigger, counters)) {
    sparks.dispose();
    return null;
  }

  if (pinned) {
    gsap.from(root, {
      opacity: 0,
      y: 60,
      duration: 1.1,
      ease: EASE_OUT,
      clearProps: "transform,opacity",
      scrollTrigger: { trigger: section, start: "top 82%", once: true },
    });
  }

  return () => {
    sparks.dispose();
    counters.forEach(({ element, original }) => {
      element.textContent = original;
    });
  };
}

export function GuardStory({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = rootRef.current;
      const section = root?.closest("section");
      if (!root || !section) return;
      const mm = gsap.matchMedia();
      mm.add(PIN_OK, () => armed(section, () => buildStory(root, section, true)));
      mm.add(FLOW_OK, () => armed(section, () => buildStory(root, section, false)));
      return () => mm.revert();
    },
    { scope: rootRef },
  );

  return (
    <div ref={rootRef} className="ln-guards" aria-hidden="true">
      {children}
    </div>
  );
}
