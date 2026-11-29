"use client";

import { useState, type ReactNode } from "react";
import { AlertDialog } from "radix-ui";
import { describeError } from "@/lib/contracts";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/button";

export type ConfirmDialogProps = {
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
  children?: ReactNode;
};

export function ConfirmDialog({
  trigger,
  open: openProp,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
  children,
}: ConfirmDialogProps) {
  const [openState, setOpenState] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ReturnType<typeof describeError> | null>(null);
  const open = openProp ?? openState;

  function setOpen(next: boolean) {
    if (busy) return;
    if (!next) setFailure(null);
    if (openProp === undefined) setOpenState(next);
    onOpenChange?.(next);
  }

  async function confirm() {
    setBusy(true);
    setFailure(null);
    try {
      await onConfirm();
      setBusy(false);
      if (openProp === undefined) setOpenState(false);
      onOpenChange?.(false);
    } catch (error) {
      setFailure(describeError(error));
      setBusy(false);
    }
  }

  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      {trigger ? <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger> : null}
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-scrim motion-safe:animate-overlay-in" />
        <AlertDialog.Content
          className={cn(
            "fixed left-1/2 top-1/2 z-50 flex w-[calc(100vw-32px)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4",
            "rounded-card border border-hairline-strong bg-surface-raised p-6 text-ink outline-none motion-safe:animate-dialog-in",
          )}
        >
          <div className="flex flex-col gap-2">
            <AlertDialog.Title className="font-serif text-heading font-normal tracking-[-0.02em]">
              {title}
            </AlertDialog.Title>
            <AlertDialog.Description className="text-body text-ink-2">
              {description}
            </AlertDialog.Description>
          </div>
          {children}
          {failure ? (
            <div role="alert" className="rounded-card border border-bad/50 bg-bad-wash px-4 py-3">
              <p className="text-body font-semibold">{failure.title}</p>
              <p className="text-control text-ink-2">{failure.message}</p>
              {failure.hint ? <p className="text-control text-ink-2">{failure.hint}</p> : null}
            </div>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel asChild>
              <Button variant="outline" disabled={busy}>
                {cancelLabel}
              </Button>
            </AlertDialog.Cancel>
            <Button
              variant={destructive ? "destructive" : "primary"}
              loading={busy}
              loadingLabel="Working"
              onClick={confirm}
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
