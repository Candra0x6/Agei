import { keccak256, sha256, stringToBytes } from "viem";
import type { Hex } from "@/lib/contracts";
import type { MockWorld } from "./state";

export function fakeHex(seed: string, bytes = 32): Hex {
  const digest = keccak256(stringToBytes(seed));
  return `0x${digest.slice(2, 2 + bytes * 2)}`;
}

export function nextCounter(world: MockWorld, kind: string): number {
  const next = (world.counters[kind] ?? 0) + 1;
  world.counters[kind] = next;
  return next;
}

export function newId(world: MockWorld, prefix: string): string {
  const counter = nextCounter(world, prefix);
  return `${prefix}_${fakeHex(`${prefix}:${counter}`, 4).slice(2)}`;
}

export function newTxHash(world: MockWorld): Hex {
  return fakeHex(`tx:${nextCounter(world, "tx")}`, 32);
}

export function newResourceId(world: MockWorld, seed: string): Hex {
  return fakeHex(`resource:${seed}:${nextCounter(world, "resource")}`, 32);
}

export function sha256Hex(value: string): string {
  return sha256(stringToBytes(value)).slice(2);
}

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function inputHash(input: unknown): string {
  return sha256Hex(canonicalJson(input ?? null));
}

export function randomKeyBody(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let body = "";
  for (const byte of bytes) {
    body += byte.toString(36).padStart(2, "0");
  }
  return body.slice(0, 32);
}
