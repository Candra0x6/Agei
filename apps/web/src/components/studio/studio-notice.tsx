"use client";

import { OctagonAlert, TriangleAlert, X } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { useBuilderStore } from "@/stores/builder";
import { type Notice, useStudioStore } from "./studio-store";
import { useStudioController } from "./use-studio-controller";

const REFUSAL_VISIBLE_MS = 7000;

export function StudioNotice() {
  const notice = useStudioStore((state) => state.notice);
  const dismissNotice = useStudioStore((state) => state.dismissNotice);
  const refusal = useBuilderStore((state) => state.refusal);
  const clearRefusal = useBuilderStore((state) => state.clearRefusal);
  const controller = useStudioController();
  const refusalKey = refusal?.key;

  useEffect(() => {
    if (refusalKey === undefined) {
      return;
    }
    const timer = window.setTimeout(clearRefusal, REFUSAL_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [refusalKey, clearRefusal]);

  const view: Notice | null =
    notice ??
    (refusal === null
      ? null
      : { key: refusal.key, tone: "warning", title: refusal.reason, actions: [] });

  if (view === null) {
    return null;
  }

  const isError = view.tone === "error";
  const Icon = isError ? OctagonAlert : TriangleAlert;

  return (
    <div className="pointer-events-none fixed inset-x-3 top-[84px] z-40 flex justify-center">
      <div
        key={view.key}
        role={isError ? "alert" : "status"}
        data-tone={view.tone}
        className="qas-float pointer-events-auto flex min-h-12 max-w-[min(720px,100%)] items-center gap-3 rounded-pill py-1.5 pl-4 pr-2 motion-safe:animate-pop-in"
      >
        <Icon aria-hidden="true" className={cn("size-4 shrink-0", isError ? "text-bad" : "text-ink")} />
        <p className="min-w-0 truncate text-body" title={view.detail === undefined ? view.title : `${view.title}. ${view.detail}`}>
          <span className="font-semibold">{view.title}</span>
          {view.detail !== undefined ? <span className="text-ink-2"> {view.detail}</span> : null}
        </p>
        {view.actions.map((action) => (
          <Button
            key={action.id}
            size="sm"
            variant="outline"
            onClick={() => {
              dismissNotice();
              controller.runNoticeAction(action.id);
            }}
          >
            {action.label}
          </Button>
        ))}
        <Button
          variant="ghost"
          iconOnly
          aria-label="Dismiss this message"
          onClick={() => {
            dismissNotice();
            clearRefusal();
          }}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
