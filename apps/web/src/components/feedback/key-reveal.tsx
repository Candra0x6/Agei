"use client";

import { useState } from "react";
import { Eye, EyeOff, TriangleAlert } from "lucide-react";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils/cn";

export type KeyRevealProps = {
  secret: string;
  label: string;
  warning?: string;
  stored: boolean;
  onStoredChange: (stored: boolean) => void;
  storedLabel?: string;
  className?: string;
};

export function KeyReveal({
  secret,
  label,
  warning = "This is the only time this key is shown. We do not keep a copy, so store it somewhere safe before you continue.",
  stored,
  onStoredChange,
  storedLabel = "I stored this key somewhere safe",
  className,
}: KeyRevealProps) {
  const [visible, setVisible] = useState(true);
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="flex items-start gap-3 rounded-card border border-ink bg-surface-raised px-4 py-3">
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <p className="text-body">{warning}</p>
      </div>
      <div className="flex flex-col gap-2">
        <span className="mono-label">{label}</span>
        <div className="flex items-stretch gap-2">
          <output
            aria-label={label}
            className="scroll-region flex min-h-11 min-w-0 flex-1 items-center rounded-field border border-hairline-strong bg-surface px-3.5 font-mono text-[12.5px] tracking-normal"
          >
            <span className={cn("break-anywhere", !visible && "select-none")}>
              {visible ? secret : "•".repeat(Math.min(secret.length, 44))}
            </span>
          </output>
          <Button
            variant="ghost"
            iconOnly
            aria-label={visible ? "Hide key" : "Show key"}
            aria-pressed={visible}
            onClick={() => setVisible((value) => !value)}
            className="size-11"
          >
            {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </Button>
          <CopyButton
            value={secret}
            label="Copy key"
            copiedLabel="Key copied"
            className="size-11"
          />
        </div>
      </div>
      <Field label={storedLabel} inline>
        <Checkbox
          checked={stored}
          onCheckedChange={(checked) => onStoredChange(checked === true)}
        />
      </Field>
    </div>
  );
}

export type KeyRevealDialogProps = {
  open: boolean;
  secret: string;
  label: string;
  title?: string;
  description?: string;
  warning?: string;
  doneLabel?: string;
  onDone: () => void;
};

export function KeyRevealDialog({
  open,
  secret,
  label,
  title = "Copy your key now",
  description = "The key is generated in this browser or by the mock server and cannot be shown again.",
  warning,
  doneLabel = "Done",
  onDone,
}: KeyRevealDialogProps) {
  const [stored, setStored] = useState(false);
  return (
    <Dialog open={open}>
      <DialogContent
        size="md"
        hideClose
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <KeyReveal
            secret={secret}
            label={label}
            warning={warning}
            stored={stored}
            onStoredChange={setStored}
          />
        </DialogBody>
        <DialogFooter>
          <Button
            disabled={!stored}
            onClick={() => {
              setStored(false);
              onDone();
            }}
          >
            {doneLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
