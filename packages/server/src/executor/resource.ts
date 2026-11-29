import type { Hex } from "@agei/shared";
import { encodeAbiParameters, keccak256 } from "viem";
import { uuidToBytes32 } from "../engine/hash";

export function resourceIdFor(executionId: string, nodeId: string): Hex {
  return keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "string" }], [uuidToBytes32(executionId), nodeId]));
}
