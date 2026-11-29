import { createHash } from "node:crypto";
import { type Hex, randomBytes32 } from "@agei/shared";
import { encodeAbiParameters, keccak256, pad } from "viem";

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function hashInput(input: unknown): Hex {
  return `0x${createHash("sha256").update(canonicalJson(input ?? {})).digest("hex")}`;
}

export function uuidToBytes32(uuid: string): Hex {
  const hex = `0x${uuid.replace(/-/g, "")}`;
  return pad(hex as Hex, { size: 32 });
}

export function challengeResourceId(actionVersionId: string, inputHash: Hex, nonce: Hex = randomBytes32()): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: "bytes32" }, { type: "bytes32" }, { type: "bytes32" }],
      [uuidToBytes32(actionVersionId), inputHash, nonce],
    ),
  );
}
