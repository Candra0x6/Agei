"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { Ports } from "@/lib/ports/types";

const PortsContext = createContext<Ports | null>(null);

export function PortsProvider({ ports, children }: { ports: Ports; children: ReactNode }) {
  return <PortsContext.Provider value={ports}>{children}</PortsContext.Provider>;
}

export function usePorts(): Ports {
  const ports = useContext(PortsContext);
  if (ports === null) {
    throw new Error("usePorts must be used inside <PortsProvider>.");
  }
  return ports;
}
