"use client";

import type { ComponentProps } from "react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import { Check, Minus } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useFieldControl } from "./field";

export type CheckboxProps = ComponentProps<typeof CheckboxPrimitive.Root>;

export function Checkbox({ className, ...props }: CheckboxProps) {
  const control = useFieldControl();
  return (
    <CheckboxPrimitive.Root
      {...control}
      {...props}
      id={props.id ?? control.id}
      className={cn(
        "relative mt-0.5 inline-flex size-[18px] shrink-0 items-center justify-center rounded-[5px]",
        "border border-line bg-surface-raised text-pill-ink transition-colors duration-200",
        "after:absolute after:-inset-3 after:content-['']",
        "hover:border-ink",
        "data-[state=checked]:border-cta data-[state=checked]:bg-cta",
        "data-[state=indeterminate]:border-cta data-[state=indeterminate]:bg-cta",
        "disabled:cursor-not-allowed disabled:opacity-45",
        "aria-invalid:border-bad",
        className,
      )}
    >
      <CheckboxPrimitive.Indicator>
        {props.checked === "indeterminate" ? (
          <Minus aria-hidden="true" className="size-3" strokeWidth={3} />
        ) : (
          <Check aria-hidden="true" className="size-3" strokeWidth={3} />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
