"use client";

import { ReactFlowProvider } from "@xyflow/react";
import { Monitor } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useIsNarrow } from "@/lib/utils/use-media-query";
import { useBuilderStore } from "@/stores/builder";
import { ConnectDialog } from "./connect-dialog";
import { PublishSheet } from "./publish-sheet";
import { RunCard } from "./run-card";
import { NARROW_BREAKPOINT } from "./studio-config";
import { StudioCanvas } from "./studio-canvas";
import { StudioNotice } from "./studio-notice";
import { StudioSidebar } from "./studio-sidebar";
import { useStudioStore } from "./studio-store";
import { StudioTopBar } from "./studio-top-bar";
import { StudioValidationProvider } from "./studio-validation";
import { StudioControllerProvider } from "./use-studio-controller";
import { useStudioKeys } from "./use-studio-keys";

function StudioWorkspace() {
  useStudioKeys();
  const graph = useBuilderStore((state) => state.graph);

  useEffect(() => {
    const studio = useStudioStore.getState();
    if (Object.keys(studio.serverProblems).length > 0) {
      studio.setServerProblems({});
    }
  }, [graph]);

  return (
    <ReactFlowProvider>
      <StudioControllerProvider>
        <StudioValidationProvider>
          <div className="relative h-full w-full">
            <StudioCanvas />
            <StudioTopBar />
            <StudioNotice />
            <RunCard />
            <StudioSidebar />
            <PublishSheet />
            <ConnectDialog />
          </div>
        </StudioValidationProvider>
      </StudioControllerProvider>
    </ReactFlowProvider>
  );
}

function NarrowNote() {
  return (
    <div className="flex min-h-dvh items-center px-4">
      <section
        aria-labelledby="studio-narrow-title"
        className="paper-card paper-card--ornate qas-narrow-note mx-auto flex w-full max-w-[420px] flex-col items-start gap-4 p-7 [--ln-radius:20px]"
      >
        <span className="relative z-[1] inline-flex size-11 items-center justify-center rounded-full border border-hairline-strong bg-surface-raised">
          <Monitor aria-hidden="true" className="size-5" />
        </span>
        <h1 id="studio-narrow-title" className="relative z-[1] font-serif text-title tracking-[-0.025em]">
          Studio is best on desktop
        </h1>
        <p className="relative z-[1] text-body text-ink-2">
          Open it on a wider screen to build and run your action.
        </p>
        <div className="relative z-[1] flex gap-2">
          <Button asChild dot>
            <Link href="/monitor">Open Monitor</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/">Home</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}

export function StudioScreen() {
  const narrow = useIsNarrow(NARROW_BREAKPOINT);
  return (
    <>
      <div className="h-full w-full max-[767px]:hidden">{narrow ? null : <StudioWorkspace />}</div>
      <div className="min-[768px]:hidden">
        <NarrowNote />
      </div>
    </>
  );
}
