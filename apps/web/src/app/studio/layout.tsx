import type { ReactNode } from "react";
import "@/styles/paper-theme.css";
import "@/components/studio/studio-theme.css";

export default function StudioLayout({ children }: { children: ReactNode }) {
  return (
    <main
      id="main"
      tabIndex={-1}
      data-paper-theme="studio"
      className="relative h-dvh w-full overflow-hidden bg-bg outline-none"
    >
      {children}
    </main>
  );
}
