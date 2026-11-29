"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Monitor } from "lucide-react";
import { useIsNarrow } from "@/lib/utils/use-media-query";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/button";

export type DesktopNoticeLink = { href: string; label: string };

export type DesktopNoticeProps = {
  title?: string;
  description?: string;
  links?: readonly DesktopNoticeLink[];
  className?: string;
};

const DEFAULT_LINKS: readonly DesktopNoticeLink[] = [
  { href: "/", label: "Home" },
  { href: "/monitor", label: "Monitor" },
];

export function DesktopNotice({
  title = "The builder works best on a desktop",
  description = "Editing a graph needs a wider screen than this one. Open this page on a desktop browser to build and test, or continue on one of these pages.",
  links = DEFAULT_LINKS,
  className,
}: DesktopNoticeProps) {
  return (
    <section
      aria-labelledby="desktop-notice-title"
      className={cn(
        "mx-auto flex w-full max-w-[520px] flex-col items-start gap-4 rounded-card border border-hairline-strong bg-surface-raised p-6",
        className,
      )}
    >
      <span className="inline-flex size-11 items-center justify-center rounded-full border border-hairline-strong">
        <Monitor aria-hidden="true" className="size-5" />
      </span>
      <h2
        id="desktop-notice-title"
        className="font-serif text-heading font-normal tracking-[-0.02em]"
      >
        {title}
      </h2>
      <p className="text-body text-ink-2">{description}</p>
      <ul className="flex flex-wrap gap-2">
        {links.map((link) => (
          <li key={link.href}>
            <Button asChild variant="outline" size="md">
              <Link href={link.href}>{link.label}</Link>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export type DesktopGateProps = {
  children: ReactNode;
  notice?: ReactNode;
  className?: string;
};

const DESKTOP_MIN_WIDTH = 900;

export function DesktopGate({ children, notice, className }: DesktopGateProps) {
  const narrow = useIsNarrow(DESKTOP_MIN_WIDTH);
  return (
    <>
      <div className={cn("max-[899px]:hidden", className)}>{narrow ? null : children}</div>
      <div className="min-[900px]:hidden px-4 py-8">{notice ?? <DesktopNotice />}</div>
    </>
  );
}
