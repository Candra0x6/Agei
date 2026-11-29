import type { ComponentProps, ReactNode } from "react";
import { CopyButton } from "@/components/ui/copy-button";
import { cn } from "@/lib/utils/cn";

export type CodeBlockProps = Omit<ComponentProps<"figure">, "children"> & {
  code: string;
  label?: ReactNode;
  copyLabel?: string;
  copyable?: boolean;
  wrap?: boolean;
  maxHeight?: number;
  accessibleName?: string;
};

export function CodeBlock({
  code,
  label,
  copyLabel = "Copy",
  copyable = true,
  wrap = false,
  maxHeight,
  accessibleName,
  className,
  ...props
}: CodeBlockProps) {
  return (
    <figure
      className={cn(
        "m-0 overflow-hidden rounded-card border border-hairline-strong bg-surface text-ink",
        className,
      )}
      {...props}
    >
      {label || copyable ? (
        <figcaption className="flex min-h-10 items-center justify-between gap-3 border-b border-hairline px-4">
          <span className="mono-label">{label}</span>
          {copyable ? <CopyButton value={code} label={copyLabel} /> : null}
        </figcaption>
      ) : null}
      <pre
        tabIndex={0}
        aria-label={accessibleName ?? (typeof label === "string" ? label : "Code")}
        style={maxHeight ? { maxHeight } : undefined}
        className={cn(
          "m-0 scroll-region px-4 py-3 font-mono text-[12.5px] leading-5 tracking-normal",
          wrap ? "whitespace-pre-wrap break-anywhere" : "whitespace-pre",
        )}
      >
        <code>{code}</code>
      </pre>
    </figure>
  );
}
