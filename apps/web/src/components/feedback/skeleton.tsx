import type { ComponentProps } from "react";
import { cn } from "@/lib/utils/cn";

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      className={cn("rounded-[8px] bg-hairline-strong/45 motion-safe:animate-skeleton", className)}
      {...props}
    />
  );
}

export type SkeletonRegionProps = ComponentProps<"div"> & { label?: string };

export function SkeletonRegion({
  label = "Loading",
  className,
  children,
  ...props
}: SkeletonRegionProps) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className} {...props}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export function SkeletonRows({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("flex flex-col gap-3", className)}>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-12 w-full rounded-card" />
      ))}
    </div>
  );
}
