import type { ComponentProps } from "react";
import { cn } from "@/lib/utils/cn";

export type PageContainerProps = ComponentProps<"div"> & {
  width?: "narrow" | "default" | "wide";
};

const WIDTHS = {
  narrow: "max-w-[720px]",
  default: "max-w-[1360px]",
  wide: "max-w-[1360px]",
} as const;

export function PageContainer({ width = "default", className, ...props }: PageContainerProps) {
  return (
    <div
      className={cn("mx-auto w-full px-4 py-8 sm:px-6 sm:py-10", WIDTHS[width], className)}
      {...props}
    />
  );
}
