"use client";

import Link from "next/link";
import { ErrorState } from "@/components/feedback/error-state";
import { Button } from "@/components/ui/button";

export default function StudioError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="mx-auto flex h-full w-full max-w-[540px] items-center px-4">
      <div className="paper-card paper-card--ornate w-full p-6 [--ln-radius:20px]">
        <div className="relative z-[1]">
          <ErrorState
            error={error}
            onRetry={retry}
            action={
              <Button asChild variant="ghost">
                <Link href="/">Back to the landing page</Link>
              </Button>
            }
          />
        </div>
      </div>
    </div>
  );
}
