import type { ComponentProps, ReactNode } from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import "@/styles/paper-bridge.css";

export const buttonVariants = cva(
  [
    "relative inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap",
    "rounded-pill font-mono uppercase tracking-normal transition-[background-color,color,border-color,transform,opacity]",
    "duration-200 motion-safe:ease-out-soft",
    "disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45",
    "aria-busy:cursor-progress",
    "[&_svg]:size-4 [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        primary: [
          "paper-sheen bg-cta text-pill-ink shadow-[var(--cta-glow)]",
          "hover:bg-cta-hover focus-visible:bg-cta-hover",
          "not-aria-disabled:not-disabled:hover:motion-safe:-translate-y-0.5",
          "not-aria-disabled:not-disabled:focus-visible:motion-safe:-translate-y-0.5",
          "active:translate-y-0 active:bg-ink",
        ],
        outline: [
          "border border-line bg-transparent text-line",
          "hover:border-pill hover:bg-pill hover:text-pill-ink",
          "focus-visible:border-pill focus-visible:bg-pill focus-visible:text-pill-ink",
          "active:border-ink active:bg-ink active:text-pill-ink",
        ],
        destructive: [
          "border border-ink bg-transparent text-ink",
          "hover:bg-ink hover:text-pill-ink",
          "focus-visible:bg-ink focus-visible:text-pill-ink",
          "active:bg-cta-hover active:text-pill-ink",
        ],
        ghost: [
          "border border-transparent bg-transparent text-ink-2",
          "hover:bg-hairline hover:text-ink",
          "focus-visible:bg-hairline focus-visible:text-ink",
          "active:bg-hairline-strong",
        ],
        link: [
          "h-auto min-h-0 rounded-none border-0 bg-transparent p-0 font-sans normal-case text-ink",
          "underline decoration-hairline-strong underline-offset-4",
          "hover:decoration-ink focus-visible:decoration-ink",
        ],
      },
      size: {
        sm: "h-8 px-3.5 text-[11px] leading-none pointer-coarse:h-11 pointer-coarse:px-4",
        md: "h-9 px-4 text-[12px] leading-none pointer-coarse:h-11 pointer-coarse:px-5",
        lg: "h-[41px] px-6 text-[12px] leading-none pointer-coarse:h-11",
      },
      icon: {
        true: "px-0",
        false: "",
      },
    },
    compoundVariants: [
      { icon: true, size: "sm", class: "w-8 pointer-coarse:w-11" },
      { icon: true, size: "md", class: "w-9 pointer-coarse:w-11" },
      { icon: true, size: "lg", class: "w-[41px] pointer-coarse:w-11" },
      { variant: "link", class: "h-auto px-0 text-[13px] leading-5 pointer-coarse:h-auto" },
    ],
    defaultVariants: {
      variant: "primary",
      size: "md",
      icon: false,
    },
  },
);

type ButtonVariantProps = Omit<VariantProps<typeof buttonVariants>, "icon">;

export type ButtonProps = ComponentProps<"button"> &
  ButtonVariantProps & {
    asChild?: boolean;
    loading?: boolean;
    loadingLabel?: string;
    dot?: boolean;
    iconOnly?: boolean;
    leading?: ReactNode;
    trailing?: ReactNode;
  };

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  loadingLabel,
  dot = false,
  iconOnly = false,
  leading,
  trailing,
  disabled,
  children,
  type,
  ...props
}: ButtonProps) {
  const classes = cn(
    buttonVariants({ variant, size, icon: iconOnly }),
    dot && !iconOnly && "gap-[15px] pl-6",
    !dot && !iconOnly && "gap-2",
    className,
  );

  if (asChild) {
    return (
      <Slot.Root
        data-variant={variant ?? "primary"}
        aria-disabled={disabled || loading || undefined}
        className={classes}
        {...props}
      >
        {children}
      </Slot.Root>
    );
  }

  return (
    <button
      type={type ?? "button"}
      data-variant={variant ?? "primary"}
      data-loading={loading || undefined}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={classes}
      {...props}
    >
      {loading ? (
        <>
          <LoaderCircle className="motion-safe:animate-spin-slow" aria-hidden="true" />
          {loadingLabel ? <span>{loadingLabel}</span> : iconOnly ? null : <span>{children}</span>}
          <span className="sr-only">{loadingLabel ?? "Loading"}</span>
        </>
      ) : (
        <>
          {dot && !iconOnly ? (
            <i aria-hidden="true" className="size-1 shrink-0 rounded-full bg-pill-ink" />
          ) : null}
          {leading}
          {children}
          {trailing}
        </>
      )}
    </button>
  );
}
