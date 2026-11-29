"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils/cn";
import { useFieldControl } from "./field";

export const fieldSurface = [
  "paper-field w-full rounded-field border border-hairline-strong bg-surface-raised text-ink",
  "placeholder:text-ink-3",
  "transition-[border-color,background-color] duration-200",
  "hover:border-ink-3",
  "focus-visible:border-ink focus-visible:outline-offset-2",
  "aria-invalid:border-bad",
  "disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-3 disabled:hover:border-hairline-strong",
  "read-only:bg-surface",
].join(" ");

export type InputProps = ComponentProps<"input"> & {
  mono?: boolean;
};

export function Input({ className, mono = false, type = "text", ...props }: InputProps) {
  const control = useFieldControl();
  return (
    <input
      type={type}
      {...control}
      {...props}
      id={props.id ?? control.id}
      aria-describedby={props["aria-describedby"] ?? control["aria-describedby"]}
      className={cn(
        fieldSurface,
        "h-9 px-3.5 text-body pointer-coarse:h-11 pointer-coarse:text-[16px]",
        mono && "font-mono text-[13px] tracking-normal",
        className,
      )}
    />
  );
}
