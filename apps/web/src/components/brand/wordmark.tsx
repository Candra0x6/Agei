import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils/cn";

export type WordmarkProps = {
  href?: string;
  size?: "sm" | "md" | "lg";
  showSuffix?: boolean;
  className?: string;
  "aria-label"?: string;
};

const LOGO_ASPECT = 487 / 512;

const SIZES = {
  sm: { height: 36, suffix: "text-label" },
  md: { height: 44, suffix: "text-label" },
  lg: { height: 60, suffix: "text-[12px]" },
} as const;

export function WordmarkMark({
  size = "md",
  showSuffix = true,
  className,
}: Pick<WordmarkProps, "size" | "showSuffix" | "className">) {
  const scale = SIZES[size];
  return (
    <span className={cn("inline-flex items-center gap-2 whitespace-nowrap", className)}>
      <Image
        src="/brand/logo.webp"
        alt={BRAND.name}
        width={Math.round(scale.height * LOGO_ASPECT)}
        height={scale.height}
        unoptimized
        priority
        className="block w-auto select-none"
        style={{ height: scale.height }}
      />
      {showSuffix ? (
        <span className={cn("font-mono uppercase tracking-[0.04em] text-ink-3", scale.suffix)}>
          {BRAND.suffix}
        </span>
      ) : null}
    </span>
  );
}

export function Wordmark({
  href = "/",
  size = "md",
  showSuffix = true,
  className,
  "aria-label": ariaLabel = `${BRAND.wordmark} ${BRAND.suffix}, home`,
}: WordmarkProps) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className={cn("inline-flex min-h-9 items-center rounded-pill", className)}
    >
      <WordmarkMark size={size} showSuffix={showSuffix} />
    </Link>
  );
}
