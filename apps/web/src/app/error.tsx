"use client";

import Link from "next/link";
import { Wordmark } from "@/components/brand/wordmark";
import { ErrorState } from "@/components/feedback/error-state";
import { Button } from "@/components/ui/button";
import { PaperArt } from "@/components/ui/paper-art";
import "@/styles/paper-theme.css";

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div data-paper-theme className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-[var(--shell-nav-height)] w-full max-w-[1360px] items-center px-4 sm:px-6">
        <Wordmark />
      </header>
      <main
        id="main"
        className="mx-auto flex w-full max-w-[640px] flex-1 flex-col items-center justify-center gap-4 px-4 pb-12 sm:px-6"
      >
        <PaperArt name="scroll" width={96} rotate={-6} />
        <ErrorState
          error={error}
          onRetry={retry}
          className="paper-sheet"
          action={
            <Button asChild dot>
              <Link href="/">Back to the start</Link>
            </Button>
          }
        />
      </main>
    </div>
  );
}
