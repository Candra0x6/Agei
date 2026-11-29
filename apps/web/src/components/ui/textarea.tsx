"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils/cn";
import { useFieldControl } from "./field";
import { fieldSurface } from "./input";

export type TextareaProps = ComponentProps<"textarea"> & {
  mono?: boolean;
};

export function Textarea({ className, mono = false, rows = 4, ...props }: TextareaProps) {
  const control = useFieldControl();
  return (
    <textarea
      rows={rows}
      {...control}
      {...props}
      id={props.id ?? control.id}
      aria-describedby={props["aria-describedby"] ?? control["aria-describedby"]}
      className={cn(
        fieldSurface,
        "min-h-20 resize-y px-3.5 py-2.5 text-body pointer-coarse:text-[16px]",
        mono && "font-mono text-[13px] leading-5 tracking-normal",
        className,
      )}
    />
  );
}
