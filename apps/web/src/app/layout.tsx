import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { fontVariables } from "@/fonts";
import { BRAND } from "@/lib/brand";
import { Providers } from "@/app/providers";
import { ToastHost } from "@/components/feedback/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: BRAND.name,
    template: `%s | ${BRAND.name}`,
  },
  description: BRAND.description,
  applicationName: BRAND.name,
};

export const viewport: Viewport = {
  themeColor: "#f0f0f0",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body>
        <a
          href="#main"
          className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:left-4 focus-visible:top-4 focus-visible:z-[100] focus-visible:rounded-pill focus-visible:bg-cta focus-visible:px-5 focus-visible:py-3 focus-visible:font-mono focus-visible:text-[12px] focus-visible:uppercase focus-visible:text-pill-ink"
        >
          Skip to content
        </a>
        <Providers>{children}</Providers>
        <ToastHost />
      </body>
    </html>
  );
}
