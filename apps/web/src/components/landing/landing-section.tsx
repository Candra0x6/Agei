import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import { RevealScope } from "./motion/reveal-scope";

export type StaggerStyle = CSSProperties & Record<"--i", number>;

export function stagger(index: number): StaggerStyle {
  return { "--i": index };
}

export type LandingSectionProps = {
  id: string;
  eyebrow: string;
  title: string;
  line: string;
  children: ReactNode;
  className?: string;
  decor?: ReactNode;
};

export function LandingSection({ id, eyebrow, title, line, children, className, decor }: LandingSectionProps) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("ln-sec", className)}>
      <span className="ln-sec-rule" aria-hidden="true" />
      {decor}
      <RevealScope className="ln-sec-in">
        <header className="ln-sec-head">
          <p className="ln-sec-eyebrow">{eyebrow}</p>
          <h2 id={`${id}-title`} className="ln-sec-title">
            {title}
          </h2>
          <p className="ln-sec-line">{line}</p>
        </header>
        {children}
      </RevealScope>
    </section>
  );
}
