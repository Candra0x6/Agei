export type AgeiMode = "mock" | "live";

function readMode(): AgeiMode {
  const value = process.env.NEXT_PUBLIC_AGEI_MODE ?? process.env.NEXT_PUBLIC_QAS_MODE;
  return value === "live" ? "live" : "mock";
}

function readMockControls(mode: AgeiMode): boolean {
  if (mode === "live") {
    return false;
  }
  const value = process.env.NEXT_PUBLIC_AGEI_MOCK_CONTROLS ?? process.env.NEXT_PUBLIC_QAS_MOCK_CONTROLS;
  return value !== "0";
}

const mode = readMode();

export const config = {
  mode,
  mockControls: readMockControls(mode),
} as const;

export const isMockMode = config.mode === "mock";
