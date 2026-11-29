import Link from "next/link";
import type { ReactNode } from "react";
import { PaperArt } from "@/components/ui/paper-art";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

export type NotFoundStateProps = {
  title?: string;
  description?: ReactNode;
  code?: string;
  actions?: ReactNode;
  className?: string;
};

export function NotFoundState({
  title = "This page does not exist",
  description = "The address may be mistyped, or the page was moved. Nothing was changed.",
  code = "404",
  actions,
  className,
}: NotFoundStateProps) {
  return (
    <section
      className={cn(
        "paper-sheet paper-sheet--ornate relative isolate mx-auto flex w-full max-w-[560px] flex-col items-start gap-4 overflow-hidden rounded-card border border-hairline-strong bg-surface-raised px-6 py-14 sm:items-center sm:py-20 sm:text-center",
        className,
      )}
    >
      <PaperArt name="seal" width={72} rotate={-8} className="mb-1" />
      <p className="serif-number text-numeral-lg text-ink-3">{code}</p>
      <h1 className="font-serif text-title font-normal tracking-[-0.03em]">{title}</h1>
      <p className="text-body text-ink-2">{description}</p>
      <div className="flex flex-wrap gap-2">
        {actions ?? (
          <Button asChild variant="primary" dot>
            <Link href="/">Back to the start</Link>
          </Button>
        )}
      </div>
    </section>
  );
}
