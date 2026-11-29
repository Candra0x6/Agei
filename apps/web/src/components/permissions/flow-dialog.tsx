"use client";

import type { ReactNode } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type FlowDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  size?: "md" | "lg";
  locked?: boolean;
  children: ReactNode;
};

export function FlowDialog({
  open,
  onOpenChange,
  title,
  description,
  size = "md",
  locked = false,
  children,
}: FlowDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && locked) {
          return;
        }
        onOpenChange(next);
      }}
    >
      <DialogContent
        size={size}
        hideClose={locked}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          if (locked) {
            event.preventDefault();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogBody className="pb-6">{children}</DialogBody>
      </DialogContent>
    </Dialog>
  );
}
