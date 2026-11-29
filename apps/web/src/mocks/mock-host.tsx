"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { config } from "@/lib/config";
import { CHAIN } from "@/lib/contracts";
import { useMockReady, usePorts } from "@/lib/hooks";
import { ControlPanel } from "./control-panel";
import { getWorld, resetMock, update, useMockStore } from "./store";
import { WalletPrompt } from "./wallet-prompt";

function QuerySync() {
  const queryClient = useQueryClient();
  const epoch = useMockStore((state) => state.world.epoch);
  useEffect(() => {
    void queryClient.invalidateQueries();
  }, [epoch, queryClient]);
  return null;
}

function DevHandle() {
  const ports = usePorts();
  useEffect(() => {
    Object.defineProperty(window, "ageiMock", {
      value: { ports, resetMock, getWorld },
      configurable: true,
    });
    return () => {
      Reflect.deleteProperty(window, "ageiMock");
    };
  }, [ports]);
  return null;
}

function BlockTicker() {
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.hidden) {
        return;
      }
      update((world) => {
        world.blockNumber += 1;
      });
    }, CHAIN.blockTimeMs);
    return () => clearInterval(timer);
  }, []);
  return null;
}

export function MockHost() {
  const ready = useMockReady();
  if (!ready) {
    return null;
  }
  return (
    <>
      <QuerySync />
      <BlockTicker />
      <DevHandle />
      <WalletPrompt />
      {config.mockControls ? <ControlPanel /> : null}
    </>
  );
}
