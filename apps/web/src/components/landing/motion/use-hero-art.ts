import type { RefObject } from "react";
import { gsap, ScrollTrigger, useGSAP } from "./gsap";
import { MOTION_OK, POINTER_FINE } from "./config";
import { createSparks } from "./sparks";

const HAND_DRIFT = 240;
const HAND_DROP = 30;
const HAND_TILT = 5;
const OBJECT_SPREAD = 0.62;
const OBJECT_RISE = 36;
const OBJECT_GROW = 0.08;
const HAND_PARALLAX = 6;
const TILT_MAX = 16;
const LIFT_Z = 46;
const LIFT_SCALE = 1.07;
const PERSPECTIVE = 900;
const FOLLOW = 0.1;
const CLUSTER_CENTER = 402;

type Rig = {
  element: HTMLElement;
  depth: number;
  spread: number;
  rise: number;
  spin: number;
  grow: number;
};

type State = { progress: number; tx: number; ty: number; x: number; y: number };

function px(value: number): string {
  return `${value.toFixed(2)}px`;
}

function rigs(frame: HTMLElement): Rig[] {
  const list: Rig[] = [];
  frame.querySelectorAll<HTMLElement>("[data-hand]").forEach((hand) => {
    const side = Number(hand.dataset.hand) || 1;
    list.push({
      element: hand,
      depth: HAND_PARALLAX,
      spread: side * HAND_DRIFT,
      rise: HAND_DROP,
      spin: side * HAND_TILT,
      grow: 0,
    });
  });
  frame.querySelectorAll<HTMLElement>("[data-obj]").forEach((object) => {
    const left = parseFloat(object.style.left);
    const width = parseFloat(object.style.width);
    const center = ((left + width / 2) / 100) * (CLUSTER_CENTER * 2) - CLUSTER_CENTER;
    list.push({
      element: object,
      depth: Number(object.dataset.depth) || 12,
      spread: center * OBJECT_SPREAD,
      rise: -OBJECT_RISE,
      spin: Number(object.dataset.spin) || 8,
      grow: OBJECT_GROW,
    });
  });
  return list;
}

function place(list: Rig[], state: State) {
  for (const rig of list) {
    const p = state.progress;
    rig.element.style.translate = `${px(rig.spread * p + state.x * rig.depth)} ${px(rig.rise * p + state.y * rig.depth)}`;
    rig.element.style.rotate = `${(rig.spin * p).toFixed(3)}deg`;
    rig.element.style.scale = (1 + rig.grow * p).toFixed(4);
  }
}

function clear(list: Rig[]) {
  for (const { element } of list) {
    element.style.translate = "";
    element.style.rotate = "";
    element.style.scale = "";
    element.style.willChange = "";
  }
}

type Micro = (micro: HTMLElement, sparkle: (fx: number, fy: number) => void) => gsap.core.Timeline;

const MICRO: Record<string, Micro> = {
  robot: (micro, sparkle) =>
    gsap
      .timeline({ defaults: { overwrite: "auto" } })
      .set(micro, { transformOrigin: "50% 90%" })
      .to(micro, { rotation: -5, y: -5, duration: 0.14, ease: "power2.out" })
      .call(() => sparkle(0.5, 0.12), [], 0.12)
      .to(micro, { rotation: 4, y: 0, duration: 0.16, ease: "power2.inOut" })
      .to(micro, { rotation: -2, duration: 0.14 })
      .to(micro, { rotation: 0, duration: 0.45, ease: "elastic.out(1, 0.45)" }),
  mcp: (micro) =>
    gsap
      .timeline({ defaults: { overwrite: "auto" } })
      .set(micro, { transformOrigin: "50% 100%" })
      .to(micro, { scaleX: 1.06, scaleY: 0.91, rotation: -3, duration: 0.1, ease: "power2.in" })
      .to(micro, {
        scaleX: 0.96,
        scaleY: 1.08,
        y: -10,
        rotation: 2,
        duration: 0.16,
        ease: "power2.out",
      })
      .to(micro, {
        scaleX: 1,
        scaleY: 1,
        y: 0,
        rotation: 0,
        duration: 0.55,
        ease: "elastic.out(1, 0.4)",
      }),
  qie: (micro) =>
    gsap
      .timeline({ defaults: { overwrite: "auto" } })
      .set(micro, { transformPerspective: 800, transformOrigin: "50% 50%" })
      .to(micro, { rotationY: -26, duration: 0.32, ease: "power2.out" })
      .to(micro, { rotationY: 0, duration: 0.6, ease: "back.out(2)" }),
  x402: (micro) =>
    gsap
      .timeline({ defaults: { overwrite: "auto" } })
      .set(micro, { transformOrigin: "50% 0%" })
      .to(micro, { rotation: 4, skewX: -4, scaleY: 1.05, duration: 0.22, ease: "sine.out" })
      .to(micro, { rotation: -3.5, skewX: 3, duration: 0.3, ease: "sine.inOut" })
      .to(micro, { rotation: 2, skewX: -2, duration: 0.3, ease: "sine.inOut" })
      .to(micro, { rotation: 0, skewX: 0, scaleY: 1, duration: 0.45, ease: "sine.out" }),
};

function attachHover(
  object: HTMLElement,
  host: HTMLElement,
  sparks: ReturnType<typeof createSparks>,
): () => void {
  const tilt = object.querySelector<HTMLElement>(".ln-obj-tilt");
  const micro = object.querySelector<HTMLElement>(".ln-obj-micro");
  const shadow = object.querySelector<HTMLElement>(".ln-obj-shadow");
  const glare = object.querySelector<HTMLElement>(".ln-obj-glare");
  const spot = object.querySelector<HTMLElement>(".ln-obj-spot");
  const key = object.dataset.obj ?? "";
  if (!tilt || !micro || !shadow || !glare || !spot) return () => {};

  const toRX = gsap.quickTo(tilt, "rotationX", { duration: 0.45, ease: "power3.out" });
  const toRY = gsap.quickTo(tilt, "rotationY", { duration: 0.45, ease: "power3.out" });
  const toSX = gsap.quickTo(spot, "xPercent", { duration: 0.35, ease: "power3.out" });
  const toSY = gsap.quickTo(spot, "yPercent", { duration: 0.35, ease: "power3.out" });
  let running: gsap.core.Timeline | null = null;

  const local = (event: PointerEvent) => {
    const box = object.getBoundingClientRect();
    return {
      nx: (event.clientX - box.left) / box.width,
      ny: (event.clientY - box.top) / box.height,
      box,
    };
  };

  const sparkleAt = (event: PointerEvent, fx?: number, fy?: number) => {
    const hostBox = host.getBoundingClientRect();
    const scale = hostBox.width / host.offsetWidth || 1;
    const box = object.getBoundingClientRect();
    const x = (fx === undefined ? event.clientX : box.left + box.width * fx) - hostBox.left;
    const y = (fy === undefined ? event.clientY : box.top + box.height * fy) - hostBox.top;
    sparks.burst(host, x / scale, y / scale, "star", 5);
  };

  const onEnter = (event: PointerEvent) => {
    gsap.set(tilt, { transformPerspective: PERSPECTIVE });
    gsap.to(tilt, {
      z: LIFT_Z,
      scale: LIFT_SCALE,
      duration: 0.5,
      ease: "power3.out",
      overwrite: "auto",
    });
    gsap.to(shadow, { y: 20, scaleX: 1.28, opacity: 0.26, duration: 0.5, ease: "power3.out" });
    gsap.to(glare, { opacity: 1, duration: 0.35 });
    sparkleAt(event);
    const build = MICRO[key];
    if (build) {
      running?.kill();
      running = build(micro, (fx, fy) => sparkleAt(event, fx, fy));
    }
  };
  const onMove = (event: PointerEvent) => {
    const { nx, ny } = local(event);
    toRY((nx - 0.5) * 2 * TILT_MAX);
    toRX(-(ny - 0.5) * 2 * TILT_MAX);
    toSX((nx - 0.5) * 70);
    toSY((ny - 0.5) * 70);
  };
  const onLeave = () => {
    toRX(0);
    toRY(0);
    gsap.to(tilt, { z: 0, scale: 1, duration: 0.7, ease: "power3.out", overwrite: "auto" });
    gsap.to(shadow, { y: 0, scaleX: 1, opacity: 0.55, duration: 0.7, ease: "power3.out" });
    gsap.to(glare, { opacity: 0, duration: 0.5 });
  };

  object.addEventListener("pointerenter", onEnter);
  object.addEventListener("pointermove", onMove);
  object.addEventListener("pointerleave", onLeave);
  return () => {
    object.removeEventListener("pointerenter", onEnter);
    object.removeEventListener("pointermove", onMove);
    object.removeEventListener("pointerleave", onLeave);
    running?.kill();
    gsap.set([tilt, micro, shadow, glare, spot], { clearProps: "all" });
  };
}

export function useHeroArt(frameRef: RefObject<HTMLElement | null>) {
  useGSAP(
    () => {
      const frame = frameRef.current;
      if (!frame) return;
      const list = rigs(frame);
      const state: State = { progress: 0, tx: 0, ty: 0, x: 0, y: 0 };
      const mm = gsap.matchMedia();

      mm.add(MOTION_OK, () => {
        const trigger = ScrollTrigger.create({
          trigger: frame,
          start: "top top",
          end: "bottom top",
          refreshPriority: 100,
          onToggle: (self) =>
            list.forEach(({ element }) => {
              element.style.willChange = self.isActive ? "translate, rotate, scale" : "";
            }),
          onUpdate: (self) => {
            state.progress = self.progress;
            place(list, state);
          },
        });
        return () => {
          trigger.kill();
          state.progress = 0;
          clear(list);
        };
      });

      mm.add(POINTER_FINE, () => {
        const host = frame.querySelector<HTMLElement>(".ln-cluster");
        const sparks = createSparks();
        let ticking = false;

        const follow = () => {
          const k = 1 - Math.pow(1 - FOLLOW, gsap.ticker.deltaRatio());
          state.x += (state.tx - state.x) * k;
          state.y += (state.ty - state.y) * k;
          place(list, state);
          if (Math.abs(state.tx - state.x) + Math.abs(state.ty - state.y) < 0.002) {
            gsap.ticker.remove(follow);
            ticking = false;
          }
        };
        const onMove = (event: PointerEvent) => {
          if (frame.hasAttribute("data-off")) return;
          state.tx = (event.clientX / window.innerWidth - 0.5) * 2;
          state.ty = (event.clientY / window.innerHeight - 0.5) * 2;
          if (!ticking) {
            ticking = true;
            gsap.ticker.add(follow);
          }
        };
        window.addEventListener("pointermove", onMove, { passive: true });

        const hovers = host
          ? Array.from(frame.querySelectorAll<HTMLElement>("[data-obj]")).map((object) =>
              attachHover(object, host, sparks),
            )
          : [];

        return () => {
          window.removeEventListener("pointermove", onMove);
          gsap.ticker.remove(follow);
          hovers.forEach((detach) => detach());
          sparks.dispose();
          state.tx = state.ty = state.x = state.y = 0;
          place(list, state);
        };
      });

      return () => mm.revert();
    },
    { scope: frameRef },
  );
}
