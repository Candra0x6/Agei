import { gsap } from "./motion/gsap";
import { createSparks, type Sparks } from "./motion/sparks";
import { POINTER_HOME, type Point } from "./step-demo-layout";

export type Tl = gsap.core.Timeline;

export type Ctx = {
  stage: HTMLElement;
  tl: Tl;
  sparks: Sparks;
  resets: Array<() => void>;
  one: <T extends Element = HTMLElement>(selector: string) => T;
  all: <T extends Element = HTMLElement>(selector: string) => T[];
};

const FADE_OUT_SECONDS = 0.5;
const FADE_IN_SECONDS = 0.5;

export function createCtx(root: HTMLElement, loopPause: number): Ctx | null {
  const stage = root.querySelector<HTMLElement>(".sd-canvas");
  if (!stage) return null;
  const tl = gsap.timeline({ repeat: -1, repeatDelay: loopPause, paused: true, defaults: { ease: "power2.out" } });
  const resets: Array<() => void> = [];
  tl.eventCallback("onRepeat", () => resets.forEach((reset) => reset()));
  return {
    stage,
    tl,
    sparks: createSparks(),
    resets,
    one: <T extends Element = HTMLElement>(selector: string): T => {
      const found = stage.querySelector<T>(selector);
      if (!found) throw new Error(`step demo: missing ${selector}`);
      return found;
    },
    all: <T extends Element = HTMLElement>(selector: string): T[] => Array.from(stage.querySelectorAll<T>(selector)),
  };
}

export function sceneIn(ctx: Ctx) {
  ctx.tl.fromTo(ctx.stage, { opacity: 0 }, { opacity: 1, duration: FADE_IN_SECONDS, ease: "power1.out" }, 0);
}

export function sceneOut(ctx: Ctx, at: number) {
  ctx.tl.to(ctx.stage, { opacity: 0, duration: FADE_OUT_SECONDS, ease: "power1.in" }, at);
  return at + FADE_OUT_SECONDS;
}

export type Carry = { el: Element; offset: Point };

export type Pointer = {
  show: (at: number, from?: Point) => void;
  hide: (at: number) => void;
  move: (at: number, to: Point, duration?: number, carry?: Carry) => number;
  click: (at: number) => void;
};

const TRAIL_LAG_SECONDS = 0.05;

export function createPointer(ctx: Ctx, id: string): Pointer {
  const { tl } = ctx;
  const cur = ctx.one(`[data-cur="${id}"]`);
  const ripple = ctx.one(`[data-cur="${id}"] .sd-ripple`);
  const dots = ctx.all(`[data-dot="${id}"]`);
  const parts = [cur, ...dots];
  gsap.set(cur, { transformOrigin: "0 0" });
  tl.set(parts, { x: POINTER_HOME.x, y: POINTER_HOME.y, opacity: 0 }, 0);
  tl.set(cur, { scale: 1 }, 0);

  return {
    show(at, from = POINTER_HOME) {
      tl.set(parts, { x: from.x, y: from.y }, at);
      tl.to(cur, { opacity: 1, duration: 0.3 }, at);
      tl.to(dots, { opacity: (index: number) => 0.5 - index * 0.14, duration: 0.3 }, at);
    },
    hide(at) {
      tl.to(parts, { opacity: 0, duration: 0.35 }, at);
    },
    move(at, to, duration = 0.9, carry) {
      tl.to(cur, { x: to.x, duration, ease: "power2.inOut" }, at);
      tl.to(cur, { y: to.y, duration, ease: "power3.inOut" }, at);
      dots.forEach((dot, index) => {
        const lag = TRAIL_LAG_SECONDS * (index + 1);
        tl.to(dot, { x: to.x, duration, ease: "power2.inOut" }, at + lag);
        tl.to(dot, { y: to.y, duration, ease: "power3.inOut" }, at + lag);
      });
      if (carry) {
        tl.to(carry.el, { x: to.x + carry.offset.x, duration, ease: "power2.inOut" }, at);
        tl.to(carry.el, { y: to.y + carry.offset.y, duration, ease: "power3.inOut" }, at);
      }
      return at + duration;
    },
    click(at) {
      tl.to(cur, { scale: 0.8, duration: 0.09, ease: "power2.out" }, at);
      tl.to(cur, { scale: 1, duration: 0.4, ease: "back.out(3)" }, at + 0.09);
      tl.fromTo(ripple, { scale: 0.3, opacity: 0.9 }, { scale: 1.8, opacity: 0, duration: 0.6, ease: "power2.out" }, at);
    },
  };
}

export function press(tl: Tl, el: Element, at: number, depth = 0.94) {
  tl.to(el, { scale: depth, duration: 0.09, ease: "power2.out" }, at);
  tl.to(el, { scale: 1, duration: 0.45, ease: "back.out(3)" }, at + 0.09);
}

export function hover(tl: Tl, el: Element, glow: Element | null, at: number, lift = -3) {
  tl.to(el, { y: lift, duration: 0.22, ease: "power2.out" }, at);
  if (glow) tl.to(glow, { opacity: 0.55, scale: 1, duration: 0.22 }, at);
}

export function unhover(tl: Tl, el: Element, glow: Element | null, at: number) {
  tl.to(el, { y: 0, duration: 0.3, ease: "power2.inOut" }, at);
  if (glow) tl.to(glow, { opacity: 0, duration: 0.3 }, at);
}

export function pulse(tl: Tl, glow: Element, at: number, grow = 1.16) {
  tl.fromTo(glow, { opacity: 0.9, scale: 1 }, { opacity: 0, scale: grow, duration: 0.7, ease: "power2.out" }, at);
}

export function spring(tl: Tl, el: Element, at: number, from: gsap.TweenVars = { scale: 0.6, opacity: 0 }, to: gsap.TweenVars = {}) {
  tl.fromTo(el, from, { scale: 1, opacity: 1, duration: 0.55, ease: "back.out(2.6)", ...to }, at);
}

export function count(ctx: Ctx, el: HTMLElement, from: number, to: number, at: number, duration: number, decimals: number) {
  const proxy = { value: from };
  const write = () => {
    el.textContent = proxy.value.toFixed(decimals);
  };
  ctx.resets.push(() => {
    proxy.value = from;
    write();
  });
  write();
  ctx.tl.fromTo(proxy, { value: from }, { value: to, duration, ease: "power2.out", onUpdate: write }, at);
}

export function setText(ctx: Ctx, el: HTMLElement, text: string, at: number, initial: string) {
  el.textContent = initial;
  ctx.resets.push(() => {
    el.textContent = initial;
  });
  ctx.tl.call(
    () => {
      el.textContent = text;
    },
    [],
    at,
  );
}

export function burst(ctx: Ctx, at: number, point: Point, kind: "star" | "coin" | "mix" = "star", amount = 5) {
  ctx.tl.call(() => ctx.sparks.burst(ctx.stage, point.x, point.y, kind, amount), [], at);
}
