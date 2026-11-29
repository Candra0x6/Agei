import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { config } from "@/lib/config";
import { markMockReady } from "@/lib/hooks/ready";
import { createWorld } from "./presets";
import { defaultScenario, type MockScenario } from "./scenario";
import { MOCK_SCHEMA_VERSION, type MockWorld, mockWorldSchema, type PresetName, STORAGE_KEY } from "./state";

type MockStoreState = {
  world: MockWorld;
  hydrated: boolean;
  update: (recipe: (draft: MockWorld) => void) => void;
  replaceWorld: (world: MockWorld) => void;
};

const memoryStorage = new Map<string, string>();

type SyncStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const fallbackStorage: SyncStorage = {
  getItem: (name) => memoryStorage.get(name) ?? null,
  setItem: (name, value) => {
    memoryStorage.set(name, value);
  },
  removeItem: (name) => {
    memoryStorage.delete(name);
  },
};

function browserStorage(): SyncStorage {
  if (typeof window === "undefined") {
    return fallbackStorage;
  }
  try {
    const probeKey = `${STORAGE_KEY}.probe`;
    window.localStorage.setItem(probeKey, "1");
    window.localStorage.removeItem(probeKey);
    return window.localStorage;
  } catch {
    return fallbackStorage;
  }
}

const validatingStorage: StateStorage = {
  getItem: (name) => {
    const backing = browserStorage();
    const raw = backing.getItem(name);
    if (raw === null) {
      return null;
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== "object" || parsed === null) {
        return null;
      }
      const record = Object.fromEntries(Object.entries(parsed));
      if (record.version !== MOCK_SCHEMA_VERSION) {
        return null;
      }
      const state = record.state;
      const world =
        typeof state === "object" && state !== null ? Object.fromEntries(Object.entries(state)).world : undefined;
      if (!mockWorldSchema.safeParse(world).success) {
        return null;
      }
      return raw;
    } catch {
      return null;
    }
  },
  setItem: (name, value) => browserStorage().setItem(name, value),
  removeItem: (name) => browserStorage().removeItem(name),
};

export const useMockStore = create<MockStoreState>()(
  persist(
    (set) => ({
      world: createWorld("fresh"),
      hydrated: false,
      update: (recipe) =>
        set((state) => {
          const draft = structuredClone(state.world);
          recipe(draft);
          return { world: draft };
        }),
      replaceWorld: (world) => set({ world }),
    }),
    {
      name: STORAGE_KEY,
      version: MOCK_SCHEMA_VERSION,
      storage: createJSONStorage(() => validatingStorage),
      partialize: (state) => ({ world: state.world }),
      skipHydration: true,
    },
  ),
);

export function getWorld(): MockWorld {
  return useMockStore.getState().world;
}

export function update(recipe: (draft: MockWorld) => void): void {
  useMockStore.getState().update(recipe);
}

export function transact<T>(recipe: (draft: MockWorld) => T): T {
  const draft = structuredClone(getWorld());
  const result = recipe(draft);
  useMockStore.getState().replaceWorld(draft);
  return result;
}

export function getScenario(): MockScenario {
  return config.mockControls ? getWorld().scenario : defaultScenario;
}

export function setScenario(patch: Partial<MockScenario>): void {
  update((draft) => {
    draft.scenario = { ...draft.scenario, ...patch };
  });
}

export function resetMock(preset: PresetName): void {
  const fresh = createWorld(preset);
  fresh.epoch = getWorld().epoch + 1;
  fresh.scenario = { ...getWorld().scenario, clockOffsetMs: 0 };
  useMockStore.getState().replaceWorld(fresh);
}

export function bumpEpoch(): void {
  update((draft) => {
    draft.epoch += 1;
  });
}

export async function hydrateMock(): Promise<void> {
  if (!useMockStore.getState().hydrated) {
    await useMockStore.persist.rehydrate();
    useMockStore.setState({ hydrated: true });
  }
  markMockReady();
}
