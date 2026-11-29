"use client";

import type { ComponentProps } from "react";
import { Switch as SwitchPrimitive } from "radix-ui";
import { cn } from "@/lib/utils/cn";
import { useFieldControl } from "./field";

export type SwitchProps = ComponentProps<typeof SwitchPrimitive.Root>;

export function Switch({ className, ...props }: SwitchProps) {
  const control = useFieldControl();
  return (
    <SwitchPrimitive.Root
      {...control}
      {...props}
      id={props.id ?? control.id}
      className={cn(
        "peer relative inline-flex h-5 w-9 shrink-0 items-center rounded-pill border border-line",
        "bg-transparent transition-colors duration-200",
        "after:absolute after:-inset-3 after:content-['']",
        "data-[state=checked]:border-cta data-[state=checked]:bg-cta",
        "hover:border-ink disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "pointer-events-none block size-3 rounded-full bg-line",
          "translate-x-1 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out-soft",
          "data-[state=checked]:translate-x-[18px] data-[state=checked]:bg-pill-ink",
        )}
      />
    </SwitchPrimitive.Root>
  );
}
