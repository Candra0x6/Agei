"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  type Hex,
  PortError,
  type SimResult,
  toPortError,
  type TxRequest,
  type TxSummary,
  CHAIN,
} from "@/lib/contracts";
import { useWallet } from "@/lib/hooks";
import { usePorts } from "@/lib/hooks/ports-context";
import type { Receipt } from "@/lib/ports/types";
import { useInvalidateChain } from "@/lib/queries";

export type WalletActionFailureStage = "simulation" | "wallet" | "chain";

export type WalletActionState =
  | { phase: "idle" }
  | { phase: "simulating" }
  | { phase: "awaiting_wallet" }
  | { phase: "pending"; hash: Hex; startedAt: number }
  | { phase: "confirmed"; hash: Hex | null; blockNumber: bigint | null }
  | { phase: "failed"; stage: WalletActionFailureStage; error: PortError; hash: Hex | null };

export type WalletActionSpec = {
  summary: TxSummary;
  simulate?: () => Promise<SimResult>;
  submit: () => Promise<{ hash?: Hex }>;
  confirm?: (hash: Hex) => Promise<Receipt>;
};

const IDLE: WalletActionState = { phase: "idle" };

export function isBusyPhase(state: WalletActionState): boolean {
  return state.phase === "simulating" || state.phase === "awaiting_wallet" || state.phase === "pending";
}

function simulationError(result: Extract<SimResult, { ok: false }>): PortError {
  return new PortError(result.code === "unknown" ? "internal_error" : result.code, result.message);
}

export function useWalletAction() {
  const [state, setState] = useState<WalletActionState>(IDLE);
  const token = useRef(0);

  useEffect(
    () => () => {
      token.current += 1;
    },
    [],
  );

  const reset = useCallback(() => {
    token.current += 1;
    setState(IDLE);
  }, []);

  const run = useCallback(async (spec: WalletActionSpec): Promise<boolean> => {
    token.current += 1;
    const mine = token.current;
    const update = (next: WalletActionState) => {
      if (token.current === mine) {
        setState(next);
      }
    };
    const stale = () => token.current !== mine;

    if (spec.simulate) {
      update({ phase: "simulating" });
      try {
        const simulation = await spec.simulate();
        if (stale()) {
          return false;
        }
        if (!simulation.ok) {
          update({ phase: "failed", stage: "simulation", error: simulationError(simulation), hash: null });
          return false;
        }
      } catch (error) {
        update({ phase: "failed", stage: "simulation", error: toPortError(error), hash: null });
        return false;
      }
    }

    update({ phase: "awaiting_wallet" });
    let hash: Hex | undefined;
    try {
      const submitted = await spec.submit();
      hash = submitted.hash;
    } catch (error) {
      update({ phase: "failed", stage: "wallet", error: toPortError(error), hash: null });
      return false;
    }
    if (stale()) {
      return false;
    }

    if (hash === undefined || spec.confirm === undefined) {
      update({ phase: "confirmed", hash: hash ?? null, blockNumber: null });
      return true;
    }

    update({ phase: "pending", hash, startedAt: Date.now() });
    try {
      const receipt = await spec.confirm(hash);
      if (receipt.status === "reverted") {
        update({
          phase: "failed",
          stage: "chain",
          error: new PortError("tx_reverted", "The chain reverted this transaction."),
          hash,
        });
        return false;
      }
      update({ phase: "confirmed", hash, blockNumber: receipt.blockNumber });
      return true;
    } catch (error) {
      update({ phase: "failed", stage: "chain", error: toPortError(error), hash });
      return false;
    }
  }, []);

  return { state, run, reset, busy: isBusyPhase(state) };
}

export function useTxAction() {
  const { chain, wallet } = usePorts();
  const { state: walletState, wrongNetwork } = useWallet();
  const invalidateChain = useInvalidateChain();
  const action = useWalletAction();
  const { run } = action;
  const from = walletState.address;

  const start = useCallback(
    async (request: TxRequest): Promise<boolean> => {
      const ok = await run({
        summary: request.summary,
        simulate: async () => {
          if (from === undefined) {
            throw new PortError("wallet_missing", "No wallet account is connected.");
          }
          if (wrongNetwork) {
            throw new PortError("wrong_network", `The wallet is not on ${CHAIN.name} (chain ${CHAIN.id}), so nothing was sent.`);
          }
          return chain.simulate(request, from);
        },
        submit: () =>
          wallet.sendTransaction({ to: request.to, data: request.data, summary: request.summary }),
        confirm: (hash) => chain.waitForReceipt(hash),
      });
      if (ok) {
        await invalidateChain();
      }
      return ok;
    },
    [chain, from, invalidateChain, run, wallet, wrongNetwork],
  );

  return { ...action, start };
}
