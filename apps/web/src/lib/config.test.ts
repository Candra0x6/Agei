import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function loadConfig() {
  vi.resetModules();
  return (await import("./config")).config;
}

describe("config flags", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("defaults to mock mode with the controls on", async () => {
    expect(await loadConfig()).toEqual({ mode: "mock", mockControls: true });
  });

  it("turns the controls off with NEXT_PUBLIC_AGEI_MOCK_CONTROLS=0", async () => {
    vi.stubEnv("NEXT_PUBLIC_AGEI_MOCK_CONTROLS", "0");
    expect(await loadConfig()).toEqual({ mode: "mock", mockControls: false });
  });

  it("forces the controls off in live mode", async () => {
    vi.stubEnv("NEXT_PUBLIC_AGEI_MODE", "live");
    vi.stubEnv("NEXT_PUBLIC_AGEI_MOCK_CONTROLS", "1");
    expect(await loadConfig()).toEqual({ mode: "live", mockControls: false });
  });

  it("builds live ports in live mode instead of the mock layer", async () => {
    vi.stubEnv("NEXT_PUBLIC_AGEI_MODE", "live");
    vi.resetModules();
    const { createPorts } = await import("./ports");
    const ports = createPorts();
    expect(Object.keys(ports).sort()).toEqual(["api", "chain", "mcp", "wallet"]);
  });

  it("ignores forced scenarios when the controls are off", async () => {
    vi.stubEnv("NEXT_PUBLIC_AGEI_MOCK_CONTROLS", "0");
    vi.resetModules();
    const store = await import("../mocks/store");
    store.update((world) => {
      world.scenario = { ...world.scenario, rpc: "down", clockOffsetMs: 99_000 };
    });
    expect(store.getWorld().scenario.rpc).toBe("down");
    expect(store.getScenario().rpc).toBe("up");
    expect(store.getScenario().clockOffsetMs).toBe(0);
  });
});
