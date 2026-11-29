import type { ComponentProps } from "react";
import { formatQie, formatQusdc } from "@/lib/contracts";
import { cn } from "@/lib/utils/cn";

export type AmountUnit = "QUSDC" | "QIE";
export type AmountSize = "xs" | "sm" | "md" | "lg" | "xl";

const NUMBER_SIZE: Record<AmountSize, string> = {
  xs: "text-[17px]",
  sm: "text-heading",
  md: "text-title",
  lg: "text-numeral",
  xl: "text-numeral-lg",
};

const UNIT_SIZE: Record<AmountSize, string> = {
  xs: "text-label",
  sm: "text-label",
  md: "text-[12px]",
  lg: "text-[13px]",
  xl: "text-[14px]",
};

export type AmountProps = Omit<ComponentProps<"span">, "children"> & {
  atomic: bigint | string;
  unit?: AmountUnit;
  size?: AmountSize;
  signed?: boolean;
  muted?: boolean;
};

export function formatAmount(atomic: bigint | string, unit: AmountUnit = "QUSDC"): string {
  return unit === "QUSDC" ? formatQusdc(atomic) : formatQie(atomic);
}

export function Amount({
  atomic,
  unit = "QUSDC",
  size = "md",
  signed = false,
  muted = false,
  className,
  ...props
}: AmountProps) {
  const text = formatAmount(atomic, unit);
  return (
    <span
      className={cn("inline-flex items-baseline gap-1.5 whitespace-nowrap", className)}
      {...props}
    >
      <span className={cn("serif-number", NUMBER_SIZE[size], muted && "text-ink-3")}>
        {signed && !text.startsWith("-") ? `+${text}` : text}
      </span>
      <span
        className={cn(
          "font-mono uppercase leading-none tracking-[0.04em] text-ink-3",
          UNIT_SIZE[size],
        )}
      >
        {unit}
      </span>
    </span>
  );
}
