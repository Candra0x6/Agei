"use client";

import { useState, type ReactNode } from "react";
import { ExternalLink, FlaskConical } from "lucide-react";
import { config } from "@/lib/config";
import {
  CHAIN,
  explorerAddressUrl,
  explorerTxUrl,
  shortAddress,
  shortHash,
  type Address,
  type Hex,
} from "@/lib/contracts";
import { cn } from "@/lib/utils/cn";
import { CopyButton } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

type ExplorerKind = "tx" | "address";

const LINK_CLASS =
  "inline-flex min-h-6 items-center gap-1.5 rounded-pill font-mono text-[12px] tracking-normal text-ink underline decoration-hairline-strong underline-offset-4 transition-colors duration-200 hover:decoration-ink";

function MockExplorerDialog({
  open,
  onOpenChange,
  kind,
  value,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: ExplorerKind;
  value: string;
}) {
  const title = kind === "tx" ? "Mock transaction" : "Mock address";
  const url = kind === "tx" ? explorerTxUrl(value as Hex) : explorerAddressUrl(value as Address);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            This {kind === "tx" ? "transaction" : "address"} exists only in the mock world on this
            device. It was never sent to QIE, so the explorer would show nothing for it.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <dl className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <dt className="mono-label">{kind === "tx" ? "Transaction hash" : "Address"}</dt>
              <dd className="flex items-start gap-2">
                <span className="min-w-0 flex-1 break-anywhere font-mono text-[12.5px] tracking-normal">
                  {value}
                </span>
                <CopyButton value={value} label={kind === "tx" ? "Copy hash" : "Copy address"} />
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="mono-label">Network</dt>
              <dd className="font-mono text-[12.5px] tracking-normal">
                {CHAIN.name} {CHAIN.id} ({CHAIN.caip2}), mock
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="mono-label">Where it would open in live mode</dt>
              <dd className="break-anywhere font-mono text-[12.5px] tracking-normal text-ink-3">
                {url}
              </dd>
            </div>
          </dl>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button>Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type ExplorerLinkProps = {
  kind: ExplorerKind;
  value: string;
  label?: ReactNode;
  full?: boolean;
  copy?: boolean;
  className?: string;
};

function ExplorerLink({
  kind,
  value,
  label,
  full = false,
  copy = false,
  className,
}: ExplorerLinkProps) {
  const [open, setOpen] = useState(false);
  const text = label ?? (full ? value : kind === "tx" ? shortHash(value) : shortAddress(value));
  const mock = config.mode === "mock";
  const noun = kind === "tx" ? "transaction" : "address";

  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      {mock ? (
        <>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-label={`Mock ${noun} ${value}`}
            className={cn(LINK_CLASS, "cursor-pointer")}
          >
            <span>{text}</span>
            <FlaskConical aria-hidden="true" className="size-3 text-ink-3" />
          </button>
          <MockExplorerDialog open={open} onOpenChange={setOpen} kind={kind} value={value} />
        </>
      ) : (
        <a
          href={kind === "tx" ? explorerTxUrl(value as Hex) : explorerAddressUrl(value as Address)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${noun} ${value} in the QIE explorer`}
          className={LINK_CLASS}
        >
          <span>{text}</span>
          <ExternalLink aria-hidden="true" className="size-3 text-ink-3" />
        </a>
      )}
      {copy ? (
        <CopyButton value={value} label={kind === "tx" ? "Copy hash" : "Copy address"} />
      ) : null}
    </span>
  );
}

export type AddressLinkProps = {
  address: Address | string;
  label?: ReactNode;
  full?: boolean;
  copy?: boolean;
  className?: string;
};

export function AddressLink({ address, ...rest }: AddressLinkProps) {
  return <ExplorerLink kind="address" value={address} {...rest} />;
}

export type TxLinkProps = {
  hash: Hex | string;
  label?: ReactNode;
  full?: boolean;
  copy?: boolean;
  className?: string;
};

export function TxLink({ hash, ...rest }: TxLinkProps) {
  return <ExplorerLink kind="tx" value={hash} {...rest} />;
}
