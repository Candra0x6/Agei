"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Button, type ButtonProps } from "./button";

type CopyState = "idle" | "copied" | "failed";

export type CopyButtonProps = {
  value: string;
  label?: string;
  copiedLabel?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  iconOnly?: boolean;
  className?: string;
  children?: ReactNode;
  onCopied?: () => void;
};

export function CopyButton({
  value,
  label = "Copy",
  copiedLabel = "Copied",
  variant = "ghost",
  size = "sm",
  iconOnly = true,
  className,
  children,
  onCopied,
}: CopyButtonProps) {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  async function copy() {
    let next: CopyState = "copied";
    try {
      await navigator.clipboard.writeText(value);
      onCopied?.();
    } catch {
      next = "failed";
    }
    setState(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  }

  const Icon = state === "copied" ? Check : state === "failed" ? TriangleAlert : Copy;
  const text = state === "copied" ? copiedLabel : state === "failed" ? "Copy failed" : label;

  return (
    <>
      <Button
        variant={variant}
        size={size}
        iconOnly={iconOnly}
        aria-label={iconOnly ? text : undefined}
        title={iconOnly ? text : undefined}
        className={cn(state === "copied" && "text-ok", state === "failed" && "text-bad", className)}
        onClick={copy}
      >
        <Icon aria-hidden="true" />
        {iconOnly ? null : <span>{children ?? text}</span>}
      </Button>
      <span className="sr-only" aria-live="polite">
        {state === "idle" ? "" : text}
      </span>
    </>
  );
}
