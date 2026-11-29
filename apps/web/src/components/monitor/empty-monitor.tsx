"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PaperArt } from "@/components/ui/paper-art";
import { useReducedMotion } from "@/lib/utils";

const NODES = [
  { x: 0, label: "Trigger" },
  { x: 110, label: "Pay" },
  { x: 220, label: "Respond" },
] as const;

function NodeMotif() {
  const reduced = useReducedMotion();
  return (
    <svg viewBox="0 0 300 40" role="img" aria-label="Trigger, pay, respond" className="h-10 w-[300px] max-w-full overflow-visible">
      <path d="M80 20H110M190 20H220" style={{ stroke: "var(--ln-gold-line, var(--hairline-strong))" }} strokeWidth={1.5} fill="none" />
      {NODES.map((node) => (
        <g key={node.label}>
          <rect x={node.x} y={4} width={80} height={32} rx={16} style={{ fill: "var(--ln-paper-raised, var(--surface-raised))", stroke: "var(--ln-gold-line, var(--line))" }} strokeWidth={1} />
          <text
            x={node.x + 40}
            y={24}
            textAnchor="middle"
            className="fill-ink-2"
            style={{ fontFamily: "var(--mono)", fontSize: 11, textTransform: "uppercase" }}
          >
            {node.label}
          </text>
        </g>
      ))}
      <motion.circle
        r={5}
        cy={20}
        style={{ fill: "var(--ln-terracotta, var(--ink))", stroke: "var(--ln-paper-raised, var(--surface-raised))" }}
        strokeWidth={1.5}
        initial={{ cx: 40 }}
        animate={reduced ? { cx: 150 } : { cx: [40, 150, 260, 150, 40] }}
        transition={reduced ? { duration: 0 } : { duration: 6, ease: "easeInOut", repeat: Infinity }}
      />
    </svg>
  );
}

export function EmptyMonitor() {
  return (
    <section
      aria-labelledby="monitor-empty"
      className="paper-card paper-card--ornate relative flex flex-col items-center overflow-hidden px-6 py-16 text-center sm:py-24"
    >
      <span aria-hidden="true" className="paper-sweep" />
      <PaperArt name="live" width={420} className="absolute -bottom-16 -right-24 z-0 hidden opacity-90 xl:block" />
      <PaperArt name="coin" width={64} rotate={-12} className="absolute left-6 top-6 z-[2] hidden sm:block" />
      <PaperArt name="scroll" width={88} rotate={9} className="absolute bottom-6 left-8 z-[2] hidden lg:block" />
      <div className="relative z-[2] flex flex-col items-center gap-8">
        <NodeMotif />
        <h2
          id="monitor-empty"
          className="font-serif text-[34px] font-normal leading-[1.05] tracking-[-0.03em] text-ink sm:text-[48px]"
        >
          Publish an action, then add an agent
        </h2>
        <p className="max-w-[460px] text-body text-ink-2">
          Agents call the actions you publish in Studio. Publish one first, then come back to give an agent its keys and
          limits.
        </p>
        <Button asChild dot size="lg">
          <Link href="/studio">Open Studio</Link>
        </Button>
      </div>
    </section>
  );
}
