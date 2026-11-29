import Image from "next/image";
import { cn } from "@/lib/utils/cn";

const ART = {
  live: { src: "/landing/art/deco-live.webp", width: 1100, height: 859 },
  build: { src: "/landing/art/deco-build.webp", width: 1100, height: 851 },
  guard: { src: "/landing/art/deco-guard.webp", width: 1100, height: 957 },
  nodes: { src: "/landing/art/deco-nodes.webp", width: 965, height: 969 },
  built: { src: "/landing/art/deco-built.webp", width: 971, height: 998 },
  scroll: { src: "/landing/art/tiny-scroll.webp", width: 640, height: 408 },
  coin: { src: "/landing/art/tiny-coin.webp", width: 640, height: 429 },
  seal: { src: "/landing/art/tiny-seal.webp", width: 640, height: 301 },
} as const;

export type PaperArtName = keyof typeof ART;

export type PaperArtProps = {
  name: PaperArtName;
  width: number;
  className?: string;
  rotate?: number;
};

export function PaperArt({ name, width, className, rotate = 0 }: PaperArtProps) {
  const art = ART[name];
  return (
    <span
      aria-hidden="true"
      className={cn("pointer-events-none block select-none", className)}
      style={{ width, rotate: rotate === 0 ? undefined : `${rotate}deg` }}
    >
      <Image src={art.src} width={art.width} height={art.height} alt="" unoptimized className="block h-auto w-full max-w-none" />
    </span>
  );
}
