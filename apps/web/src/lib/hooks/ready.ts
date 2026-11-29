import { useSyncExternalStore } from "react";
import { config } from "@/lib/config";

let ready = config.mode !== "mock";
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): boolean {
  return ready;
}

function getServerSnapshot(): boolean {
  return false;
}

export function markMockReady(): void {
  if (ready) {
    return;
  }
  ready = true;
  for (const listener of listeners) {
    listener();
  }
}

export function isMockReady(): boolean {
  return ready;
}

export function useMockReady(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
