"use client";

import { useRef, type ReactNode } from "react";
import { gsap, useGSAP } from "./gsap";
import { EASE_SETTLE, MOTION_OK, POINTER_FINE } from "./config";
import { revealLines } from "./split";

const TEXTURE_TRAVEL = 70;
const MAGNET_PULL = 0.38;
const MAGNET_SECONDS = 0.5;
const CTA_START = "clamp(top 72%)";

function buildReveal(section: HTMLElement): () => void {
  const title = section.querySelector(".ln-cta-title");
  const magnets = Array.from(section.querySelectorAll<HTMLElement>(".ln-magnet"));
  const texture = section.querySelector<HTMLElement>(".ln-texture-in");
  const trigger = () => ({ trigger: section, start: CTA_START, once: true });
  let cleanup = () => {};

  if (title) cleanup = revealLines(title, { duration: 1.3, stagger: 0.16, skewY: 3, ease: EASE_SETTLE, scrollTrigger: trigger() });
  if (magnets.length > 0) {
    gsap.from(magnets, {
      opacity: 0,
      y: 26,
      scale: 0.82,
      duration: 0.9,
      delay: 0.55,
      stagger: 0.12,
      ease: "back.out(1.8)",
      clearProps: "transform,opacity",
      scrollTrigger: trigger(),
    });
  }
  if (texture) {
    gsap.fromTo(
      texture,
      { y: -TEXTURE_TRAVEL },
      {
        y: TEXTURE_TRAVEL,
        ease: "none",
        scrollTrigger: {
          trigger: section,
          start: "top bottom",
          end: "bottom top",
          scrub: true,
          onToggle: (self) => {
            texture.style.willChange = self.isActive ? "transform" : "";
          },
        },
      },
    );
  }
  return () => {
    cleanup();
    if (texture) texture.style.willChange = "";
  };
}

function buildMagnets(section: HTMLElement): () => void {
  const cleanups = Array.from(section.querySelectorAll<HTMLElement>(".ln-magnet")).map((field) => {
    const inner = field.querySelector<HTMLElement>(".ln-magnet-in");
    if (!inner) return () => {};
    const toX = gsap.quickTo(inner, "x", { duration: MAGNET_SECONDS, ease: "power3.out" });
    const toY = gsap.quickTo(inner, "y", { duration: MAGNET_SECONDS, ease: "power3.out" });

    const onMove = (event: PointerEvent) => {
      const box = field.getBoundingClientRect();
      toX((event.clientX - (box.left + box.width / 2)) * MAGNET_PULL);
      toY((event.clientY - (box.top + box.height / 2)) * MAGNET_PULL);
    };
    const onLeave = () => {
      toX(0);
      toY(0);
    };
    field.addEventListener("pointermove", onMove);
    field.addEventListener("pointerleave", onLeave);
    return () => {
      field.removeEventListener("pointermove", onMove);
      field.removeEventListener("pointerleave", onLeave);
      gsap.set(inner, { clearProps: "transform" });
    };
  });
  return () => cleanups.forEach((cleanup) => cleanup());
}

export function CtaMotion({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const section = ref.current;
      if (!section) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => buildReveal(section));
      mm.add(POINTER_FINE, () => buildMagnets(section));
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <section ref={ref} id="start" aria-labelledby="start-title" className="ln-cta-sec">
      {children}
    </section>
  );
}

