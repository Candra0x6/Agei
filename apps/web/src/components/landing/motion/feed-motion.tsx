"use client";

import { useRef, type ReactNode } from "react";
import { gsap, ScrollTrigger, useGSAP } from "./gsap";
import { MOTION_OK } from "./config";

const LOOP_SECONDS = 30;
const LOOP_HEADROOM = 1000;
const SPEED_PER_VELOCITY = 1 / 650;
const SPEED_MIN = -4;
const SPEED_MAX = 7;
const SKEW_PER_VELOCITY = 1 / 420;
const SKEW_LIMIT = 5;
const FOLLOW = 0.14;

function buildFeed(root: HTMLElement, track: HTMLElement): () => void {
  const loop = gsap.to(track, { yPercent: -50, duration: LOOP_SECONDS, ease: "none", repeat: -1, paused: true });
  loop.totalTime(LOOP_SECONDS * LOOP_HEADROOM);
  const setSkew = gsap.quickSetter(track, "skewY", "deg");
  const live = { speed: 1, skew: 0, hovering: false };
  let velocityOf: () => number = () => 0;

  const follow = () => {
    const velocity = velocityOf();
    const wanted = live.hovering ? 0 : gsap.utils.clamp(SPEED_MIN, SPEED_MAX, 1 + velocity * SPEED_PER_VELOCITY);
    const wantedSkew = live.hovering ? 0 : gsap.utils.clamp(-SKEW_LIMIT, SKEW_LIMIT, -velocity * SKEW_PER_VELOCITY);
    const k = 1 - Math.pow(1 - FOLLOW, gsap.ticker.deltaRatio());
    live.speed += (wanted - live.speed) * k;
    live.skew += (wantedSkew - live.skew) * k;
    loop.timeScale(live.speed);
    setSkew(live.skew);
  };

  const trigger = ScrollTrigger.create({
    trigger: root,
    start: "top bottom",
    end: "bottom top",
    onToggle: (self) => {
      loop.paused(!self.isActive);
      if (self.isActive) gsap.ticker.add(follow);
      else gsap.ticker.remove(follow);
    },
  });
  velocityOf = () => trigger.getVelocity();

  const onEnter = () => {
    live.hovering = true;
  };
  const onLeave = () => {
    live.hovering = false;
  };
  root.addEventListener("pointerenter", onEnter);
  root.addEventListener("pointerleave", onLeave);
  root.dataset.driven = "true";

  return () => {
    gsap.ticker.remove(follow);
    root.removeEventListener("pointerenter", onEnter);
    root.removeEventListener("pointerleave", onLeave);
    delete root.dataset.driven;
    gsap.set(track, { clearProps: "transform" });
  };
}

export function FeedMotion({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = rootRef.current;
      const track = root?.querySelector<HTMLElement>(".ln-feed-track");
      if (!root || !track) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => buildFeed(root, track));
      return () => mm.revert();
    },
    { scope: rootRef },
  );

  return (
    <div ref={rootRef} className="ln-feed" data-reveal aria-hidden="true">
      {children}
    </div>
  );
}
