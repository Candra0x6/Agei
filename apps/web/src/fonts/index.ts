import localFont from "next/font/local";

export const newsreader = localFont({
  src: "./newsreader.woff2",
  weight: "200 800",
  style: "normal",
  display: "swap",
  variable: "--font-newsreader",
  fallback: ["Georgia", "Times New Roman", "serif"],
});

export const manrope = localFont({
  src: "./manrope.woff2",
  weight: "200 800",
  style: "normal",
  display: "swap",
  variable: "--font-manrope",
  fallback: ["system-ui", "Segoe UI", "sans-serif"],
});

export const geistMono = localFont({
  src: "./geist-mono.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-geist-mono",
  fallback: ["ui-monospace", "Menlo", "Consolas", "monospace"],
});

export const fontVariables = `${newsreader.variable} ${manrope.variable} ${geistMono.variable}`;
