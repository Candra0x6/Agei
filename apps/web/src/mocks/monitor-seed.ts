import { CHAIN } from "@/lib/contracts";
import { ACCOUNT_A } from "./accounts";
import { type CallTags, replaceCallTags } from "./monitor-tags";
import { createWorld } from "./presets";
import type { MockWorld } from "./state";
import { getWorld, useMockStore } from "./store";

const DEMO_FLAG_KEY = "agei.monitor.demo.v1";
const HOUR_MS = 3_600_000;

export const TREASURY_AGENT_LABEL = "Treasury bot";

function readDemoFlag(): boolean {
  try {
    return window.localStorage.getItem(DEMO_FLAG_KEY) !== null;
  } catch {
    return true;
  }
}

function writeDemoFlag(): void {
  try {
    window.localStorage.setItem(DEMO_FLAG_KEY, "1");
  } catch {
    return;
  }
}

export function createMonitorDemoWorld(nowMs: number = Date.now()): { world: MockWorld; tags: CallTags } {
  const world = createWorld("demo-ready", nowMs);
  world.wallet = { connected: true, chainId: CHAIN.id, activeAccount: ACCOUNT_A };
  world.session = { address: ACCOUNT_A };
  world.sessions = { [ACCOUNT_A]: { expiresAt: new Date(nowMs + 12 * HOUR_MS).toISOString() } };
  return { world, tags: {} };
}

export function applyMonitorDemo(): void {
  const current = getWorld();
  const { world, tags } = createMonitorDemoWorld();
  world.epoch = current.epoch + 1;
  world.scenario = { ...current.scenario, clockOffsetMs: 0 };
  useMockStore.getState().replaceWorld(world);
  replaceCallTags(tags);
}

export function ensureMonitorDemo(): void {
  if (readDemoFlag()) {
    return;
  }
  writeDemoFlag();
  if (getWorld().actions.length === 0) {
    applyMonitorDemo();
  }
}
