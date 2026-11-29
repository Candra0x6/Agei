"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { gsap, ScrollTrigger, useGSAP } from "./motion/gsap";
import { MOTION_OK } from "./motion/config";

const ROUTES = [
  { href: "/studio", label: "Studio" },
  { href: "/monitor", label: "Monitor" },
] as const;

const ANCHORS = [
  { href: "#how", label: "How it works" },
  { href: "#integrations", label: "Integrations" },
  { href: "#guardrails", label: "Guardrails" },
  { href: "#live", label: "Live" },
] as const;

const ACTIVE_BAND = "-45% 0px -50% 0px";

export function SiteHeader() {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const [floating, setFloating] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setFloating(!entry.isIntersecting);
    });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const sections = ANCHORS.map((anchor) => document.getElementById(anchor.href.slice(1))).filter(
      (element): element is HTMLElement => element !== null,
    );
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActive(entry.target.id);
          else setActive((current) => (current === entry.target.id ? null : current));
        });
      },
      { rootMargin: ACTIVE_BAND },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  useGSAP(
    () => {
      const progress = progressRef.current;
      if (!progress) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const setProgress = gsap.quickSetter(progress, "scaleX");
        ScrollTrigger.create({
          start: 0,
          end: "max",
          onUpdate: (self) => setProgress(self.progress),
        });
        return () => gsap.set(progress, { clearProps: "transform" });
      });
      return () => mm.revert();
    },
    { scope: headerRef },
  );

  return (
    <>
      <div ref={sentinelRef} aria-hidden="true" className="ln-sentinel" />
      <header ref={headerRef} className="ln-hd" data-state={floating ? "float" : "top"}>
        <div className="ln-hd-in">
          <Link href="/" className="ln-hd-mark" aria-label="Agei home">
            <Image src="/brand/logo.webp" alt="" width={42} height={44} unoptimized priority className="ln-hd-logo" />
          </Link>

          <nav aria-label="Primary" className="ln-hd-links ln-hd-links-top" inert={floating}>
            {ROUTES.map((route) => (
              <Link key={route.href} href={route.href}>
                {route.label}
              </Link>
            ))}
          </nav>
          <nav aria-label="Sections" className="ln-hd-links ln-hd-links-float" inert={!floating}>
            {ANCHORS.map((anchor) => (
              <a
                key={anchor.href}
                href={anchor.href}
                aria-current={active === anchor.href.slice(1) ? "location" : undefined}
              >
                {anchor.label}
              </a>
            ))}
          </nav>

          <div className="ln-hd-right">
            <Link className="ln-hd-pill ln-hd-pill-line" href="/monitor">
              Monitor
            </Link>
            <Link className="ln-hd-pill ln-hd-pill-dark" href="/studio">
              Open Studio
            </Link>
          </div>
          <span ref={progressRef} className="ln-hd-progress" aria-hidden="true" />
        </div>
      </header>
    </>
  );
}
