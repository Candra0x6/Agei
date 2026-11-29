import { getScenario } from "./store";

export const clock = {
  now(): number {
    return Date.now() + getScenario().clockOffsetMs;
  },
  nowSeconds(): number {
    return Math.floor(clock.now() / 1000);
  },
  nowIso(): string {
    return new Date(clock.now()).toISOString();
  },
};

export { isoAt } from "./time";
