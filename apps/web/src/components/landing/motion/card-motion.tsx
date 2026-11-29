"use client";

import { gsap, useGSAP } from "./gsap";
import { POINTER_FINE } from "./config";

const TILT_PERSPECTIVE = 900;
const TILT_TARGETS: ReadonlyArray<readonly [string, number]> = [
  [".ln-node-card", 5],
  [".ln-built-mark", 6],
  [".ln-guard", 3],
  [".ln-feed", 1.4],
];

function attachTilt(card: HTMLElement, max: number): () => void {
  const toX = gsap.quickTo(card, "rotationX", { duration: 0.5, ease: "power3.out" });
  const toY = gsap.quickTo(card, "rotationY", { duration: 0.5, ease: "power3.out" });

  const onEnter = () => {
    gsap.set(card, { transformPerspective: TILT_PERSPECTIVE });
  };
  const onMove = (event: PointerEvent) => {
    const box = card.getBoundingClientRect();
    const nx = (event.clientX - box.left) / box.width - 0.5;
    const ny = (event.clientY - box.top) / box.height - 0.5;
    toY(nx * 2 * max);
    toX(-ny * 2 * max);
  };
  const onLeave = () => {
    toX(0);
    toY(0);
  };

  card.addEventListener("pointerenter", onEnter);
  card.addEventListener("pointermove", onMove);
  card.addEventListener("pointerleave", onLeave);
  return () => {
    card.removeEventListener("pointerenter", onEnter);
    card.removeEventListener("pointermove", onMove);
    card.removeEventListener("pointerleave", onLeave);
    gsap.set(card, { rotationX: 0, rotationY: 0 });
  };
}

export function CardMotion() {
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(POINTER_FINE, () => {
      const cleanups = TILT_TARGETS.flatMap(([selector, max]) =>
        Array.from(document.querySelectorAll<HTMLElement>(selector)).map((card) => attachTilt(card, max)),
      );
      return () => cleanups.forEach((cleanup) => cleanup());
    });
    return () => mm.revert();
  }, []);

  return null;
}
