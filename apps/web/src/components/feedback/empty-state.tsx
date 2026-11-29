import type { ComponentProps, ReactNode } from "react";
import { Ledger } from "@/components/ledger";
import { cn } from "@/lib/utils/cn";

export type EmptyStateProps = Omit<ComponentProps<"section">, "title"> & {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  textured?: boolean;
  headingLevel?: 2 | 3 | 4;
};

export function EmptyState({
  title,
  description,
  action,
  icon,
  textured = true,
  headingLevel = 2,
  className,
  ...props
}: EmptyStateProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <section
      className={cn(
        "paper-sheet paper-sheet--ornate relative isolate flex min-h-[280px] w-full flex-col items-center justify-center overflow-hidden rounded-card border border-hairline bg-surface px-6 py-12 text-center",
        className,
      )}
      {...props}
    >
      {textured ? <Ledger variant="empty" className="-z-10" scramble /> : null}
      <div className="flex max-w-[440px] flex-col items-center gap-3">
        {icon ? (
          <span className="mb-1 inline-flex size-11 items-center justify-center rounded-full border border-hairline-strong bg-surface-raised">
            {icon}
          </span>
        ) : null}
        <Heading className="font-serif text-heading font-normal tracking-[-0.02em] text-ink">
          {title}
        </Heading>
        {description ? <p className="text-body text-ink-2">{description}</p> : null}
        {action ? (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2">{action}</div>
        ) : null}
      </div>
    </section>
  );
}
