"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export type LinkTabItem = {
  href: string;
  label: ReactNode;
  exact?: boolean;
};

export type LinkTabsProps = {
  items: readonly LinkTabItem[];
  "aria-label": string;
  className?: string;
};

function isActive(pathname: string, item: LinkTabItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function LinkTabs({ items, className, "aria-label": ariaLabel }: LinkTabsProps) {
  const pathname = usePathname();
  return (
    <nav aria-label={ariaLabel} className={cn("overflow-x-auto overflow-y-hidden", className)}>
      <ul className="flex gap-1 border-b border-hairline">
        {items.map((item) => {
          const active = isActive(pathname, item);
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative inline-flex h-10 items-center px-3.5 font-sans text-control font-semibold text-ink-3 pointer-coarse:h-11",
                  "transition-colors duration-200 hover:text-ink",
                  "after:absolute after:inset-x-3.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent after:content-['']",
                  "focus-visible:outline-offset-[-2px]",
                  active && "text-ink after:bg-ink",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
