"use client";

import type { ComponentProps } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { DialogOverlay, DialogPortal } from "./dialog";

export const Drawer = DialogPrimitive.Root;
export const DrawerTrigger = DialogPrimitive.Trigger;
export const DrawerClose = DialogPrimitive.Close;

const widths = {
  sm: "sm:max-w-[360px]",
  md: "sm:max-w-[440px]",
  lg: "sm:max-w-[560px]",
  xl: "sm:max-w-[720px]",
} as const;

export type DrawerContentProps = ComponentProps<typeof DialogPrimitive.Content> & {
  width?: keyof typeof widths;
  hideClose?: boolean;
};

export function DrawerContent({
  className,
  children,
  width = "md",
  hideClose = false,
  ...props
}: DrawerContentProps) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col paper-sheet paper-sheet--ornate border-l border-hairline-strong bg-surface-raised text-ink outline-none",
          "motion-safe:animate-drawer-in",
          widths[width],
          className,
        )}
        {...props}
      >
        {children}
        {hideClose ? null : (
          <DialogPrimitive.Close
            aria-label="Close"
            className={cn(
              "absolute right-3 top-3 inline-flex size-9 items-center justify-center rounded-pill text-ink-2",
              "transition-colors duration-200 hover:bg-hairline hover:text-ink pointer-coarse:size-11",
            )}
          >
            <X aria-hidden="true" className="size-4" />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

export function DrawerHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 border-b border-hairline px-6 pb-4 pt-6 pr-14",
        className,
      )}
      {...props}
    />
  );
}

export function DrawerBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("scroll-region flex min-h-0 flex-1 flex-col gap-5 px-6 py-5", className)}
      {...props}
    />
  );
}

export function DrawerFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-end gap-2 border-t border-hairline px-6 py-4",
        className,
      )}
      {...props}
    />
  );
}

export function DrawerTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn("font-serif text-heading font-normal tracking-[-0.02em] text-ink", className)}
      {...props}
    />
  );
}

export function DrawerDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description className={cn("text-body text-ink-2", className)} {...props} />
  );
}
