import type { CSSProperties } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils/cn";

type ArtVars = CSSProperties & Record<`--${string}`, string>;

const DECO_ART = {
  build: { src: "/landing/art/deco-build.webp", width: 1100, height: 851 },
  guard: { src: "/landing/art/deco-guard.webp", width: 1100, height: 957 },
  nodes: { src: "/landing/art/deco-nodes.webp", width: 965, height: 969 },
  live: { src: "/landing/art/deco-live.webp", width: 1100, height: 859 },
  built: { src: "/landing/art/deco-built.webp", width: 971, height: 998 },
} as const;

const TINY_ART = {
  scroll: { src: "/landing/art/tiny-scroll.webp", width: 640, height: 408 },
  coin: { src: "/landing/art/tiny-coin.webp", width: 640, height: 429 },
  seal: { src: "/landing/art/tiny-seal.webp", width: 640, height: 301 },
} as const;

export type DecoName = keyof typeof DECO_ART;
export type TinyName = keyof typeof TINY_ART;

export function Deco({ art, speed = 36, float = 11, delay = 0 }: { art: DecoName; speed?: number; float?: number; delay?: number }) {
  const image = DECO_ART[art];
  const vars: ArtVars = { "--d": `${float}s`, "--dl": `${delay}s` };
  return (
    <div className={`ln-deco ln-deco-${art}`} data-deco data-speed={speed} aria-hidden="true">
      <div className="ln-deco-float" style={vars}>
        <Image src={image.src} width={image.width} height={image.height} alt="" loading="lazy" decoding="async" unoptimized />
      </div>
    </div>
  );
}

type TinyProps = {
  art: TinyName;
  width: number;
  rotate?: number;
  depth?: number;
  speed?: number;
  drift?: number;
  delay?: number;
  front?: boolean;
  keep?: boolean;
  position: Pick<CSSProperties, "top" | "right" | "bottom" | "left">;
};

export function Tiny({ art, width, rotate = 0, depth = 14, speed = 24, drift = 9, delay = 0, front, keep, position }: TinyProps) {
  const image = TINY_ART[art];
  const style: ArtVars = {
    ...position,
    "--w": `${width}px`,
    "--r": `${rotate}deg`,
    "--d": `${drift}s`,
    "--dl": `${delay}s`,
  };
  return (
    <span
      className={cn("ln-tiny", front && "ln-tiny-front", keep && "ln-tiny-keep")}
      data-tiny
      data-depth={depth}
      data-speed={speed}
      data-spin={rotate < 0 ? 10 : -10}
      style={style}
      aria-hidden="true"
    >
      <span className="ln-tiny-px">
        <Image src={image.src} width={image.width} height={image.height} alt="" loading="lazy" decoding="async" unoptimized />
      </span>
    </span>
  );
}
