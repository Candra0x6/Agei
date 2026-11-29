import Link from "next/link";
import { Wordmark } from "@/components/brand/wordmark";
import { NotFoundState } from "@/components/shell/not-found-state";
import { Button } from "@/components/ui/button";
import "@/styles/paper-theme.css";

export default function NotFound() {
  return (
    <div data-paper-theme className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-[var(--shell-nav-height)] w-full max-w-[1360px] items-center px-4 sm:px-6">
        <Wordmark />
      </header>
      <main id="main" className="flex flex-1 items-center justify-center px-4 pb-12">
        <NotFoundState
          title="Page not found"
          description="The address may be mistyped. Nothing was changed."
          actions={
            <>
              <Button asChild dot>
                <Link href="/">Back to the start</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/studio">Open Studio</Link>
              </Button>
            </>
          }
        />
      </main>
    </div>
  );
}
