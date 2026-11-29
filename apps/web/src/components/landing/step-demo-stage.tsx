"use client";

import { useRef, type ReactNode } from "react";
import { gsap, useGSAP } from "./motion/gsap";
import { MOTION_OK } from "./motion/config";
import { buildBuild } from "./step-demo-build";
import { buildConnect } from "./step-demo-connect";
import { buildExecute } from "./step-demo-execute";
import { STAGE_H, STAGE_W } from "./step-demo-layout";
import { createCtx, type Ctx } from "./step-demo-rig";
import { buildRules } from "./step-demo-rules";

export type DemoKind = "connect" | "build" | "rules" | "execute";

const BUILDERS: Record<DemoKind, { build: (ctx: Ctx) => void; pause: number }> = {
  connect: { build: buildConnect, pause: 0.25 },
  build: { build: buildBuild, pause: 0.25 },
  rules: { build: buildRules, pause: 0.25 },
  execute: { build: buildExecute, pause: 0.25 },
};

const VISIBLE_THRESHOLD = 0.2;

export function DemoStage({ kind, children }: { kind: DemoKind; children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = rootRef.current;
      const canvas = root?.querySelector<HTMLElement>(".sd-canvas");
      if (!root || !canvas) return;
      const card = root.closest<HTMLElement>(".ln-step");
      root.dataset.play = "false";

      const fit = () => {
        const scale = Math.min(root.clientWidth / STAGE_W, root.clientHeight / STAGE_H);
        if (scale > 0) canvas.style.setProperty("--s", scale.toFixed(4));
      };
      fit();
      const resize = new ResizeObserver(fit);
      resize.observe(root);

      let ctx: Ctx | null = null;
      let visible = false;
      let live = false;

      const sync = () => {
        const next = visible && !document.hidden && card?.dataset.active !== "false";
        if (next === live) return;
        live = next;
        root.dataset.play = next ? "true" : "false";
        if (!ctx) return;
        if (next) ctx.tl.restart();
        else ctx.tl.pause();
      };

      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const spec = BUILDERS[kind];
        const made = createCtx(root, spec.pause);
        if (!made) return;
        try {
          spec.build(made);
        } catch {
          made.tl.kill();
          made.sparks.dispose();
          return;
        }
        ctx = made;
        live = false;
        sync();
        return () => {
          made.tl.kill();
          made.sparks.dispose();
          made.resets.length = 0;
          ctx = null;
          root.querySelectorAll<HTMLElement>("[data-final]").forEach((element) => {
            element.textContent = element.dataset.final ?? element.textContent;
          });
        };
      });

      const io = new IntersectionObserver(
        ([entry]) => {
          visible = Boolean(entry?.isIntersecting);
          sync();
        },
        { threshold: VISIBLE_THRESHOLD },
      );
      io.observe(root);

      const watch = card ? new MutationObserver(sync) : null;
      if (card) watch?.observe(card, { attributes: true, attributeFilter: ["data-active"] });
      document.addEventListener("visibilitychange", sync);

      return () => {
        document.removeEventListener("visibilitychange", sync);
        watch?.disconnect();
        io.disconnect();
        resize.disconnect();
        mm.revert();
      };
    },
    { scope: rootRef, dependencies: [kind] },
  );

  return (
    <div ref={rootRef} className="ln-demo" data-kind={kind} data-play="false" aria-hidden="true">
      {children}
    </div>
  );
}
