"use client";

import { gsap, useGSAP } from "./gsap";
import { EASE_SETTLE, MOTION_OK, POINTER_FINE } from "./config";

const DECO_START = "top 88%";
const TINY_START = "top 94%";

function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function buildDecos(): void {
  document.querySelectorAll<HTMLElement>("[data-deco]").forEach((deco) => {
    const section = deco.closest("section");
    const image = deco.querySelector("img");
    if (!section || !image) return;
    const speed = num(deco.dataset.speed, 36);

    gsap.from(image, {
      opacity: 0,
      scale: 0.94,
      duration: 1.5,
      ease: EASE_SETTLE,
      transformOrigin: "50% 60%",
      scrollTrigger: { trigger: deco, start: DECO_START, once: true },
    });
    gsap.fromTo(
      deco,
      { y: -speed },
      {
        y: speed,
        ease: "none",
        scrollTrigger: {
          trigger: section,
          start: "top bottom",
          end: "bottom top",
          scrub: true,
          onToggle: (self) => deco.toggleAttribute("data-live", self.isActive),
        },
      },
    );
  });
}

function buildTinies(): void {
  document.querySelectorAll<HTMLElement>("[data-tiny]").forEach((tiny) => {
    const speed = num(tiny.dataset.speed, 24);
    gsap.from(tiny, {
      opacity: 0,
      scale: 0.78,
      rotation: num(tiny.dataset.spin, -10),
      duration: 1.1,
      ease: "back.out(1.6)",
      scrollTrigger: { trigger: tiny, start: TINY_START, once: true },
    });
    gsap.fromTo(
      tiny,
      { y: -speed },
      {
        y: speed,
        ease: "none",
        scrollTrigger: {
          trigger: tiny,
          start: "top bottom",
          end: "bottom top",
          scrub: true,
          onToggle: (self) => tiny.toggleAttribute("data-live", self.isActive),
        },
      },
    );
  });
}

function buildPointer(): () => void {
  const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-tiny]")).flatMap((tiny) => {
    const inner = tiny.querySelector<HTMLElement>(".ln-tiny-px");
    if (!inner) return [];
    return [
      {
        tiny,
        depth: num(tiny.dataset.depth, 14),
        toX: gsap.quickTo(inner, "x", { duration: 0.9, ease: "power3.out" }),
        toY: gsap.quickTo(inner, "y", { duration: 0.9, ease: "power3.out" }),
      },
    ];
  });
  let width = window.innerWidth;
  let height = window.innerHeight;

  const onResize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
  };
  const onMove = (event: PointerEvent) => {
    const nx = event.clientX / width - 0.5;
    const ny = event.clientY / height - 0.5;
    targets.forEach(({ tiny, depth, toX, toY }) => {
      if (!tiny.hasAttribute("data-live")) return;
      toX(nx * depth * 2);
      toY(ny * depth * 2);
    });
  };

  window.addEventListener("resize", onResize);
  window.addEventListener("pointermove", onMove, { passive: true });
  return () => {
    window.removeEventListener("resize", onResize);
    window.removeEventListener("pointermove", onMove);
    gsap.set(
      targets.map(({ tiny }) => tiny.querySelector(".ln-tiny-px")),
      { clearProps: "transform" },
    );
  };
}

export function ArtMotion() {
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      buildDecos();
      buildTinies();
    });
    mm.add(POINTER_FINE, buildPointer);
    return () => mm.revert();
  }, []);

  return null;
}
