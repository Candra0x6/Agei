"use client";

import { ExternalLink } from "lucide-react";
import { useWallet } from "@/lib/hooks";
import { cn } from "@/lib/utils/cn";

const QIE_WALLET_STORE_URL = "https://chromewebstore.google.com/detail/oljchdcgmibnjbbopolafbjncfhdacjb";

/** Lists the wallets found in the browser so the user picks one. QIE Wallet is first and marked recommended. Renders nothing in mock mode. */
export function WalletPicker({ disabled = false }: { disabled?: boolean }) {
  const { providers, providerId, selectProvider } = useWallet();
  if (providers.length === 0) {
    return null;
  }
  const hasQie = providers.some((entry) => entry.name === "QIE Wallet");
  return (
    <div className="flex flex-col gap-2">
      <p className="font-mono text-[11px] uppercase leading-4 text-ink-2">Wallet</p>
      <ul className="flex flex-col gap-1.5" role="radiogroup" aria-label="Choose a wallet">
        {providers.map((entry) => {
          const selected = entry.id === providerId;
          return (
            <li key={entry.id}>
              <button
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={disabled}
                onClick={() => selectProvider(entry.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-field border px-3 py-2 text-left text-control transition-colors duration-200 pointer-coarse:min-h-11",
                  selected ? "border-ink bg-hairline" : "border-hairline-strong hover:border-ink-3",
                  "disabled:cursor-not-allowed disabled:opacity-45",
                )}
              >
                {entry.icon === undefined ? (
                  <span aria-hidden="true" className="size-6 shrink-0 rounded-[6px] bg-hairline" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- icon is a data URI supplied by the wallet
                  <img src={entry.icon} alt="" className="size-6 shrink-0 rounded-[6px]" />
                )}
                <span className="flex-1 font-semibold text-ink">{entry.name}</span>
                {entry.name === "QIE Wallet" ? (
                  <span className="font-mono text-[11px] uppercase leading-4 text-ink-2">Recommended</span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      {hasQie ? null : (
        <p className="text-control text-ink-2">
          QIE Wallet is not installed in this browser.{" "}
          <a href={QIE_WALLET_STORE_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
            Get it
            <ExternalLink aria-hidden="true" className="size-3" />
          </a>
        </p>
      )}
    </div>
  );
}
