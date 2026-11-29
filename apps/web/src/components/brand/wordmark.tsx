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

const SIZES = {
  sm: { word: "text-[20px] leading-6", suffix: "text-label" },
  md: { word: "text-[25px] leading-7", suffix: "text-label" },
  lg: { word: "text-[34px] leading-10", suffix: "text-[12px]" },
} as const;

export function WordmarkMark({
  size = "md",
  showSuffix = true,
  className,
}: Pick<WordmarkProps, "size" | "showSuffix" | "className">) {
  const scale = SIZES[size];
  return (
    <span className={cn("inline-flex items-baseline gap-2 whitespace-nowrap", className)}>
      <span
        className={cn("font-sans font-bold tracking-[-0.065em] text-ink", scale.word)}
        style={{ fontWeight: 700 }}
      >
        {BRAND.wordmark}
      </span>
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
