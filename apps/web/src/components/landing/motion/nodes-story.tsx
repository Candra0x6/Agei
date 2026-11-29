"use client";

import { useRef, type ReactNode } from "react";
import { gsap, useGSAP } from "./gsap";
import { armed, type Teardown } from "./armed";
import { armCards, disarmCards, drawCards, sheen } from "./cards";
import { createSparks } from "./sparks";
import { EASE_OUT, NODES_PRIORITY, PIN_OK, PIN_SCRUB } from "./config";

const SAMPLES = 240;
const PIN_PER_PATH_PIXEL = 1.1;
const PIN_MAX_VIEWPORTS = 3;
const LIFT = 24;
const BASE_SCALE = 0.94;
const PEAK_SCALE = 0.13;
const BASE_OPACITY = 0.55;
const REACH = 0.6;
const COIN_ABSORB_PX = 34;
const ACTIVATE_AT = 0.62;

type Point = { x: number; y: number };

type Geometry = {
  xs: Float32Array;
  ys: Float32Array;
  nodeX: number[];
  nodeY: number[];
  length: number;
  trackWidth: number;
  viewWidth: number;
  reach: number;
};

function smoothstep(value: number): number {
  const t = gsap.utils.clamp(0, 1, value);
  return t * t * (3 - 2 * t);
}

function buildPath(points: Point[]): string {
  const [first, ...rest] = points;
  if (!first) return "";
  let d = `M${first.x} ${first.y}`;
  let previous = first;
  for (const point of rest) {
    const half = (point.x - previous.x) / 2;
    d += `C${previous.x + half} ${previous.y} ${point.x - half} ${point.y} ${point.x} ${point.y}`;
    previous = point;
  }
  return d;
}

function buildStory(root: HTMLElement, section: HTMLElement): Teardown | null {
  const track = root.querySelector<HTMLElement>(".ln-nodes-track");
  const cards = Array.from(root.querySelectorAll<HTMLElement>(".ln-node-card"));
  const icons = Array.from(root.querySelectorAll<HTMLElement>(".ln-node-icon"));
  const rings = Array.from(root.querySelectorAll<HTMLElement>(".ln-node-ring"));
  const base = root.querySelector<SVGPathElement>(".ln-wire-base");
  const ink = root.querySelector<SVGPathElement>(".ln-wire-ink");
  const coin = root.querySelector<HTMLElement>(".ln-nodes-coin");
  if (!track || !base || !ink || !coin || cards.length < 2 || icons.length !== cards.length || rings.length !== cards.length) return null;
  const wireInk = ink;
  const stageTrack = track;

  const setTrackX = gsap.quickSetter(track, "x", "px");
  const setCoinX = gsap.quickSetter(coin, "x", "px");
  const setCoinY = gsap.quickSetter(coin, "y", "px");
  const setCoinScale = gsap.quickSetter(coin, "scale");
  const cardSetters = cards.map((card, index) => {
    const ring = rings[index] ?? card;
    return {
      y: gsap.quickSetter(card, "y", "px"),
      scale: gsap.quickSetter(card, "scale"),
      opacity: gsap.quickSetter(card, "opacity"),
      ringOpacity: gsap.quickSetter(ring, "opacity"),
      ringScale: gsap.quickSetter(ring, "scale"),
    };
  });

  const state = { progress: 0 };
  let geometry: Geometry | null = null;
  const sparks = createSparks();
  const reached = cards.map(() => false);
  armCards(cards);

  const measure = () => {
    const list = root.querySelector<HTMLElement>(".ln-nodes");
    const originX = list?.offsetLeft ?? 0;
    const originY = list?.offsetTop ?? 0;
    const points = cards.map((card, index) => {
      const icon = icons[index];
      return {
        x: originX + card.offsetLeft + card.offsetWidth / 2,
        y: originY + card.offsetTop + (icon ? icon.offsetTop + icon.offsetHeight / 2 : card.offsetHeight / 2),
      };
    });
    const d = buildPath(points);
    base.setAttribute("d", d);
    ink.setAttribute("d", d);

    const length = ink.getTotalLength();
    const xs = new Float32Array(SAMPLES + 1);
    const ys = new Float32Array(SAMPLES + 1);
    for (let i = 0; i <= SAMPLES; i++) {
      const point = ink.getPointAtLength((length * i) / SAMPLES);
      xs[i] = point.x;
      ys[i] = point.y;
    }
    const first = points[0];
    const second = points[1];
    const pitch = first && second ? second.x - first.x : 400;
    geometry = {
      xs,
      ys,
      nodeX: points.map((point) => point.x),
      nodeY: points.map((point) => point.y),
      length,
      trackWidth: track.offsetWidth,
      viewWidth: root.clientWidth,
      reach: pitch * REACH,
    };
    render(state.progress, false);
  };

  function render(progress: number, fx: boolean) {
    if (!geometry) return;
    const { xs, ys, nodeX, nodeY, trackWidth, viewWidth, reach } = geometry;
    const exact = gsap.utils.clamp(0, 1, progress) * SAMPLES;
    const index = Math.min(SAMPLES - 1, Math.floor(exact));
    const blend = exact - index;
    const x = (xs[index] ?? 0) + ((xs[index + 1] ?? 0) - (xs[index] ?? 0)) * blend;
    const y = (ys[index] ?? 0) + ((ys[index + 1] ?? 0) - (ys[index] ?? 0)) * blend;

    setTrackX(-gsap.utils.clamp(0, Math.max(0, trackWidth - viewWidth), x - viewWidth / 2));
    wireInk.style.strokeDashoffset = String(1 - progress);

    let nearest = Infinity;
    nodeX.forEach((centerX, i) => {
      const distance = Math.abs(x - centerX);
      nearest = Math.min(nearest, distance);
      const weight = 1 - smoothstep(distance / reach);
      const setters = cardSetters[i];
      if (!setters) return;
      setters.y(-LIFT * weight);
      setters.scale(BASE_SCALE + PEAK_SCALE * weight);
      setters.opacity(BASE_OPACITY + (1 - BASE_OPACITY) * weight);
      setters.ringOpacity(weight);
      setters.ringScale(1.3 - 0.3 * weight);
      const active = weight > ACTIVATE_AT;
      if (active && !reached[i]) {
        const card = cards[i];
        if (card) drawCards([card]);
        if (fx && card) {
          sheen(card);
          sparks.burst(stageTrack, centerX, nodeY[i] ?? 0, "mix", 6);
        }
      }
      reached[i] = active;
    });

    setCoinX(x);
    setCoinY(y);
    setCoinScale(smoothstep(nearest / COIN_ABSORB_PX));
  }

  gsap.set(coin, { opacity: 1 });
  gsap.from(root, {
    opacity: 0,
    y: 60,
    duration: 1.1,
    ease: EASE_OUT,
    clearProps: "transform,opacity",
    scrollTrigger: { trigger: section, start: "top 82%", once: true },
  });

  gsap.to(state, {
    progress: 1,
    ease: "none",
    onUpdate: () => render(state.progress, true),
    scrollTrigger: {
      trigger: section,
      start: "top top",
      end: () => {
        measure();
        const length = geometry?.length ?? 0;
        return `+=${Math.round(Math.min(length * PIN_PER_PATH_PIXEL, window.innerHeight * PIN_MAX_VIEWPORTS))}`;
      },
      pin: true,
      scrub: PIN_SCRUB,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      refreshPriority: NODES_PRIORITY,
    },
  });

  return () => {
    sparks.dispose();
    disarmCards(cards);
    gsap.set([track, coin, ...cards, ...rings], { clearProps: "transform,opacity" });
    ink.style.strokeDashoffset = "";
    base.removeAttribute("d");
    ink.removeAttribute("d");
  };
}

export function NodesStory({ children }: { children: ReactNode }) {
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
    <div ref={rootRef} className="ln-nodes-view">
      {children}
    </div>
  );
}
