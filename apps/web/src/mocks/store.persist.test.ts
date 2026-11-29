import { beforeEach, describe, expect, it } from "vitest";
import { createWorld } from "./presets";
import { MOCK_SCHEMA_VERSION, STORAGE_KEY } from "./state";
import { getWorld, resetMock, useMockStore } from "./store";

function writeStorage(value: unknown): void {
  const storage = useMockStore.persist.getOptions().storage;
  if (!storage) {
    throw new Error("no storage");
  }
  void storage.setItem(STORAGE_KEY, value as never);
}

describe("persisted store", () => {
  beforeEach(() => {
    resetMock("fresh");
  });

  it("loads a valid persisted world on rehydrate", async () => {
    writeStorage({ state: { world: createWorld("demo-ready") }, version: MOCK_SCHEMA_VERSION });
    await useMockStore.persist.rehydrate();
    expect(getWorld().preset).toBe("demo-ready");
    expect(getWorld().actions).toHaveLength(2);
  });

  it("ignores a persisted world from another schema version and keeps the preset", async () => {
    writeStorage({ state: { world: createWorld("demo-ready") }, version: MOCK_SCHEMA_VERSION + 1 });
    await expect(useMockStore.persist.rehydrate()).resolves.not.toThrow();
    expect(getWorld().actions).toHaveLength(0);
    expect(getWorld().preset).toBe("fresh");
  });

  it("ignores a persisted world that fails the schema", async () => {
    const broken = { ...createWorld("demo-ready"), actions: [{ nonsense: true }] };
    writeStorage({ state: { world: broken }, version: MOCK_SCHEMA_VERSION });
    await expect(useMockStore.persist.rehydrate()).resolves.not.toThrow();
    expect(getWorld().actions).toHaveLength(0);
  });
});
