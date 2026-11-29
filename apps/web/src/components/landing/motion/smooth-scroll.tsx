"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import { gsap, ScrollTrigger } from "./gsap";
import { MOTION_OK } from "./config";

const ANCHOR_SCROLL_SECONDS = 1.5;
const LENIS_LERP = 0.1;

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

function anchorTarget(element: HTMLElement): HTMLElement {
  const parent = element.parentElement;
  return parent && parent.classList.contains("pin-spacer") ? parent : element;
}

function focusTarget(element: HTMLElement) {
  if (!element.hasAttribute("tabindex")) {
    element.setAttribute("tabindex", "-1");
    element.addEventListener("blur", () => element.removeAttribute("tabindex"), { once: true });
  }
  element.focus({ preventScroll: true });
}

function resolveHash(hash: string): HTMLElement | null {
  if (hash.length < 2) return null;
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    return null;
  }
}

export function SmoothScroll() {
  useEffect(() => {
    const query = window.matchMedia(MOTION_OK);
    let lenis: Lenis | null = null;
    let tick: ((time: number) => void) | null = null;
    let frame = 0;
    let disposed = false;

    const onClick = (event: MouseEvent) => {
      if (!lenis || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
      const hash = anchor?.getAttribute("href");
      if (!hash || hash === "#main") return;
      const target = resolveHash(hash);
      if (!target) return;
      event.preventDefault();
      lenis.scrollTo(anchorTarget(target), { duration: ANCHOR_SCROLL_SECONDS, easing: easeOutQuart });
      if (window.location.hash !== hash) window.history.pushState(null, "", hash);
      focusTarget(target);
    };

    const start = () => {
      if (lenis) return;
      const instance = new Lenis({ autoRaf: false, lerp: LENIS_LERP, smoothWheel: true });
      lenis = instance;
      instance.on("scroll", () => ScrollTrigger.update());
      tick = (time: number) => instance.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    };

    const stop = () => {
      if (tick) gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis?.destroy();
      lenis = null;
      tick = null;
    };

    const sync = () => {
      if (query.matches) start();
      else stop();
    };

    const restoreHash = () => {
      const target = resolveHash(window.location.hash);
      if (!target) return;
      const spot = anchorTarget(target);
      if (lenis) lenis.scrollTo(spot, { immediate: true, force: true });
      else spot.scrollIntoView();
    };

    const settle = () => {
      if (disposed) return;
      ScrollTrigger.refresh();
      if (window.location.hash) frame = window.requestAnimationFrame(restoreHash);
    };

    sync();
    query.addEventListener("change", sync);
    document.addEventListener("click", onClick);
    void document.fonts.ready.then(settle);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      query.removeEventListener("change", sync);
      document.removeEventListener("click", onClick);
      stop();
    };
  }, []);

  return null;
}
