"use client";

import { Check, ChevronDown, FilePlus } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { StatusPill } from "@/components/feedback/status-pill";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { type ActionSummary, STARTER_ACTIONS } from "@/lib/contracts";
import { useSession } from "@/lib/hooks";
import { useActions } from "@/lib/queries";
import { useStudioStore } from "./studio-store";
import { useStudioController } from "./use-studio-controller";

function ActionItem({ action, current, onChoose }: { action: ActionSummary; current: boolean; onChoose: () => void }) {
  return (
    <DropdownMenuItem onSelect={onChoose} aria-current={current ? "true" : undefined}>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span className="min-w-0 flex-1 truncate font-serif text-[16px] leading-6 tracking-[-0.02em]">
          {action.name}
        </span>
        <StatusPill status={action.status} />
      </span>
      {current ? <Check aria-label="Open now" className="size-4 text-ink" /> : <span aria-hidden="true" className="size-4" />}
    </DropdownMenuItem>
  );
}

export function StudioActionsMenu() {
  const controller = useStudioController();
  const session = useSession();
  const actions = useActions();
  const currentId = useStudioStore((state) => state.actionId);
  const openConnect = useStudioStore((state) => state.openConnect);
  const [pending, setPending] = useState<(() => Promise<void>) | null>(null);

  const signedIn = session.status === "signed_in";
  const list = signedIn ? actions.data : undefined;
  const showStarters = !signedIn || (list !== undefined && list.length === 0);

  function request(task: () => Promise<void>) {
    if (!signedIn && controller.hasLocalWork()) {
      setPending(() => task);
      return;
    }
    void task();
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" iconOnly size="sm" aria-label="Saved actions" title="Saved actions">
            <ChevronDown aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-[340px]">
          {signedIn ? (
            <>
              <DropdownMenuLabel>Your actions</DropdownMenuLabel>
              {actions.isError ? (
                <DropdownMenuItem onSelect={() => void actions.refetch()}>
                  Your actions could not be read. Retry
                </DropdownMenuItem>
              ) : list === undefined ? (
                <p role="status" className="px-3 py-2 text-control text-ink-3">
                  Reading your actions
                </p>
              ) : list.length === 0 ? (
                <p className="px-3 py-2 text-control text-ink-3">Nothing saved yet. Start from a template below.</p>
              ) : (
                <div className="scroll-region max-h-[40dvh] overflow-y-auto">
                  {list.map((action) => (
                    <ActionItem
                      key={action.id}
                      action={action}
                      current={action.id === currentId}
                      onChoose={() => request(() => controller.openAction(action.id))}
                    />
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <DropdownMenuLabel>Saved actions</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => openConnect(null)}>
                Connect your wallet to see your saved actions
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => request(() => controller.startNewAction())}>
            <FilePlus aria-hidden="true" />
            New action
          </DropdownMenuItem>
          {showStarters ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Start from a template</DropdownMenuLabel>
              {STARTER_ACTIONS.map((starter) => (
                <DropdownMenuItem
                  key={starter.id}
                  onSelect={() => request(() => controller.startFromStarter(starter))}
                  className="items-start"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="font-serif text-[16px] leading-6 tracking-[-0.02em]">{starter.name}</span>
                    <span className="text-control text-ink-3">{starter.description}</span>
                  </span>
                </DropdownMenuItem>
              ))}
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(next) => {
          if (!next) {
            setPending(null);
          }
        }}
        title="Replace what is on the canvas?"
        description="You have not connected a wallet, so this work is not saved anywhere. Opening something else removes it."
        confirmLabel="Replace"
        destructive
        onConfirm={async () => {
          const task = pending;
          setPending(null);
          if (task !== null) {
            await task();
          }
        }}
      />
    </>
  );
}
