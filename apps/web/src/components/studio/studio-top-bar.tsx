"use client";

import { ChevronLeft, Play, Square } from "lucide-react";
import Link from "next/link";
import { type KeyboardEvent, useState } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/hooks";
import { StudioActionsMenu } from "./studio-actions-menu";
import { useStudioStore } from "./studio-store";
import { useStudioController } from "./use-studio-controller";
import { WalletPill } from "./wallet-pill";

const NAME_LIMIT = 60;

function ActionName() {
  const name = useStudioStore((state) => state.name);
  const controller = useStudioController();
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    if (draft === null) {
      return;
    }
    const next = draft.trim();
    setDraft(null);
    if (next !== "" && next !== name) {
      void controller.rename(next.slice(0, NAME_LIMIT));
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.currentTarget.blur();
    } else if (event.key === "Escape") {
      setDraft(null);
      event.currentTarget.blur();
    }
  }

  return (
    <input
      aria-label="Action name"
      value={draft ?? name}
      maxLength={NAME_LIMIT}
      spellCheck={false}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={onKeyDown}
      className="field-sizing-content h-9 min-w-[9ch] max-w-[26ch] rounded-pill border border-transparent bg-transparent px-3 font-serif text-[20px] leading-none tracking-[-0.025em] text-ink transition-colors duration-200 hover:border-hairline-strong focus-visible:border-ink focus-visible:bg-surface-raised"
    />
  );
}

export function StudioTopBar() {
  const controller = useStudioController();
  const running = useStudioStore((state) => state.runPanel.kind === "running");
  const signedIn = useSession().address !== null;

  return (
    <header className="qas-float qas-ornate qas-ornate-pill pointer-events-auto fixed inset-x-3 top-3 z-40 mx-auto flex h-14 max-w-[1280px] items-center gap-2 rounded-pill pl-3 pr-2.5 motion-safe:animate-pop-in">
      <Link
        href={signedIn ? "/monitor" : "/"}
        aria-label={signedIn ? "Back to Monitor" : "Back to the landing page"}
        className="inline-flex size-9 items-center justify-center rounded-pill text-ink-2 transition-colors duration-200 hover:bg-hairline hover:text-ink"
      >
        <ChevronLeft aria-hidden="true" className="size-4" />
      </Link>
      <Wordmark href="/" size="sm" showSuffix={false} aria-label="agei, home" />
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-hairline-strong" />
      <ActionName />
      <StudioActionsMenu />

      <nav aria-label="Studio" className="ml-auto flex items-center gap-2">
        <Button asChild variant="ghost">
          <Link href="/monitor">Monitor</Link>
        </Button>
        <WalletPill />
        {running ? (
          <Button variant="destructive" leading={<Square aria-hidden="true" className="size-3! fill-current" />} onClick={controller.stop}>
            Stop
          </Button>
        ) : (
          <Button variant="outline" leading={<Play aria-hidden="true" className="size-3! fill-current" />} onClick={() => void controller.run()}>
            Run
          </Button>
        )}
        <Button dot onClick={() => void controller.requestPublish()}>
          Publish
        </Button>
      </nav>
    </header>
  );
}
