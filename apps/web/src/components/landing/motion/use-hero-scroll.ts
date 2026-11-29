import type { RefObject } from "react";
import { gsap, ScrollTrigger, useGSAP } from "./gsap";
import { MOTION_OK } from "./config";

const TEXT_RISE: ReadonlyArray<readonly [string, number]> = [
  [".ln-eyebrow", 40],
  [".ln-h1", 64],
  [".ln-sub", 48],
  [".ln-cta", 30],
];
const LEDGER_DROP = 90;
const FADE_FROM = 0.12;
const FADE_SPAN = 0.62;

type Layer = {
  element: HTMLElement;
  hint: string;
  place: (progress: number) => void;
};

function smooth(value: number): number {
  const t = gsap.utils.clamp(0, 1, value);
  return t * t * (3 - 2 * t);
}

function px(value: number): string {
  return `${value.toFixed(2)}px`;
}

function textLayer(element: HTMLElement, rise: number): Layer {
  return {
    element,
    hint: "translate, opacity",
    place: (p) => {
      element.style.translate = `0 ${px(-rise * p)}`;
      element.style.opacity = (1 - smooth((p - FADE_FROM) / FADE_SPAN)).toFixed(3);
    },
  };
}

function ledgerLayer(element: HTMLElement): Layer {
  return {
    element,
    hint: "translate",
    place: (p) => {
      element.style.translate = `0 ${px(LEDGER_DROP * p)}`;
    },
  };
}

function buildLayers(frame: HTMLElement): Layer[] {
  const layers: Layer[] = [];
  const ledger = frame.querySelector<HTMLElement>(".ln-ledger");

  TEXT_RISE.forEach(([selector, rise]) => {
    const element = frame.querySelector<HTMLElement>(selector);
    if (element) layers.push(textLayer(element, rise));
  });
  if (ledger) layers.push(ledgerLayer(ledger));
  return layers;
}

function resetLayer({ element }: Layer) {
  element.style.translate = "";
  element.style.rotate = "";
  element.style.scale = "";
  element.style.opacity = "";
  element.style.willChange = "";
}

export function useHeroScroll(frameRef: RefObject<HTMLElement | null>) {
  useGSAP(
    () => {
      const frame = frameRef.current;
      if (!frame) return;
      const mm = gsap.matchMedia();

      mm.add(MOTION_OK, () => {
        const layers = buildLayers(frame);
        const place = (progress: number) => layers.forEach((layer) => layer.place(progress));
        const hint = (on: boolean) =>
          layers.forEach((layer) => {
            layer.element.style.willChange = on ? layer.hint : "";
          });

        const trigger = ScrollTrigger.create({
          trigger: frame,
          start: "top top",
          end: "bottom top",
          refreshPriority: 100,
          onToggle: (self) => hint(self.isActive),
          onUpdate: (self) => place(self.progress),
        });
        const visibility = ScrollTrigger.create({
          trigger: frame,
          start: "top bottom",
          end: "bottom top",
          refreshPriority: 100,
          onToggle: (self) => frame.toggleAttribute("data-off", !self.isActive),
        });

        return () => {
          trigger.kill();
          visibility.kill();
          frame.removeAttribute("data-off");
          layers.forEach(resetLayer);
        };
      });

      return () => mm.revert();
    },
    { scope: frameRef },
  );
}
