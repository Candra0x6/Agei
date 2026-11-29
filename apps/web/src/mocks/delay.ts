import { getScenario } from "./store";

export type LatencyKind = "instant" | "normal" | "slow";

let jitterState = 20_261_119;

function nextJitter(): number {
  jitterState = (Math.imul(jitterState, 1_103_515_245) + 12_345) & 0x7fffffff;
  return jitterState / 0x7fffffff;
}

export function currentLatency(): LatencyKind {
  return getScenario().apiLatency;
}

export function latencyMs(kind: LatencyKind): number {
  switch (kind) {
    case "instant":
      return 0;
    case "normal":
      return Math.round(250 + nextJitter() * 450);
    case "slow":
      return Math.round(1500 + nextJitter() * 1500);
  }
}

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

export function sleep(milliseconds: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(abortError());
  }
  if (milliseconds <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function delay(kind: LatencyKind = currentLatency(), signal?: AbortSignal): Promise<void> {
  const effective = currentLatency() === "instant" ? "instant" : kind;
  return sleep(latencyMs(effective), signal);
}

export function delayRange(minimum: number, maximum: number, signal?: AbortSignal): Promise<void> {
  if (currentLatency() === "instant") {
    return sleep(0, signal);
  }
  return sleep(Math.round(minimum + nextJitter() * (maximum - minimum)), signal);
}
