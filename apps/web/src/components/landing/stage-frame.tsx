"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { STAGE_WIDTH } from "./ledger-model";
import { useHeroArt } from "./motion/use-hero-art";
import { useHeroScroll } from "./motion/use-hero-scroll";

const ART_DESIGN_WIDTH = 760;
const FIT_HEIGHT = 735;

export function StageFrame({ children }: { children: ReactNode }) {
  const frameRef = useRef<HTMLDivElement>(null);
  useHeroScroll(frameRef);
  useHeroArt(frameRef);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const fit = () => {
      const width = frame.clientWidth;
      if (width <= 0) return;
      const k = Math.min(width / STAGE_WIDTH, window.innerHeight / FIT_HEIGHT);
      frame.style.setProperty("--k", k.toFixed(5));
      frame.style.setProperty("--sw", `${(width / k).toFixed(2)}px`);
      frame.style.setProperty("--a", (width / ART_DESIGN_WIDTH).toFixed(5));
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(frame);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);

  return (
    <div ref={frameRef} className="ln-frame">
      <div className="ln-stage">{children}</div>
    </div>
  );
}
