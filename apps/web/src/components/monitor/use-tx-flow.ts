"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PortError, toPortError, type TxRequest, CHAIN } from "@/lib/contracts";
import { useWallet } from "@/lib/hooks";
import { usePorts } from "@/lib/hooks/ports-context";
import { useInvalidateChain } from "@/lib/queries";

export type TxStep = { id: string; label: string; request: TxRequest };

export type TxStepState = "todo" | "active" | "done" | "failed";
export type TxStage = "checking" | "wallet" | "chain";

export type TxFlowState = {
  status: "idle" | "running" | "done" | "failed";
  stage: TxStage | null;
  error: PortError | null;
  steps: readonly { id: string; label: string; state: TxStepState }[];
};

const IDLE: TxFlowState = { status: "idle", stage: null, error: null, steps: [] };

export function useTxFlow() {
  const { chain, wallet } = usePorts();
  const { state: walletState, wrongNetwork } = useWallet();
  const invalidateChain = useInvalidateChain();
  const [flow, setFlow] = useState<TxFlowState>(IDLE);
  const token = useRef(0);
  const from = walletState.address;

  useEffect(
    () => () => {
      token.current += 1;
    },
    [],
  );

  const reset = useCallback(() => {
    token.current += 1;
    setFlow(IDLE);
  }, []);

  const run = useCallback(
    async (steps: readonly TxStep[]): Promise<boolean> => {
      token.current += 1;
      const mine = token.current;
      const live = () => token.current === mine;
      const states: TxStepState[] = steps.map(() => "todo");
      const publish = (status: TxFlowState["status"], stage: TxStage | null, error: PortError | null) => {
        if (live()) {
          setFlow({
            status,
            stage,
            error,
            steps: steps.map((step, index) => ({ id: step.id, label: step.label, state: states[index] ?? "todo" })),
          });
        }
      };

      for (const [index, step] of steps.entries()) {
        states[index] = "active";
        publish("running", "checking", null);
        try {
          if (from === undefined) {
            throw new PortError("wallet_missing", "No wallet account is connected.");
          }
          if (wrongNetwork) {
            throw new PortError("wrong_network", `The wallet is not on ${CHAIN.name} (chain ${CHAIN.id}), so nothing was sent.`);
          }
          const simulation = await chain.simulate(step.request, from);
          if (!live()) {
            return false;
          }
          if (!simulation.ok) {
            throw new PortError(simulation.code === "unknown" ? "internal_error" : simulation.code, simulation.message);
          }
          publish("running", "wallet", null);
          const { hash } = await wallet.sendTransaction({
            to: step.request.to,
            data: step.request.data,
            summary: step.request.summary,
          });
          if (!live()) {
            return false;
          }
          publish("running", "chain", null);
          const receipt = await chain.waitForReceipt(hash);
          if (!live()) {
            return false;
          }
          if (receipt.status === "reverted") {
            throw new PortError("tx_reverted", "The chain reverted this transaction.");
          }
          states[index] = "done";
        } catch (error) {
          states[index] = "failed";
          publish("failed", null, toPortError(error));
          return false;
        }
      }
      publish("done", null, null);
      await invalidateChain();
      return true;
    },
    [chain, wallet, from, wrongNetwork, invalidateChain],
  );

  return { flow, run, reset, busy: flow.status === "running", wrongNetwork };
}
