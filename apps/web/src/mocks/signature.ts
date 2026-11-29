import { keccak256, stringToBytes } from "viem";
import { z } from "zod";
import { addressSchema, bytes32Schema, hashIntent, type Address, type Hex, type Intent, toAddress } from "@/lib/contracts";

const PADDING = "00".repeat(13);

export const intentMessageSchema = z.object({
  owner: addressSchema,
  agent: addressSchema,
  kind: z.union([z.literal(0), z.literal(1)]),
  token: addressSchema,
  recipient: addressSchema,
  assetOut: addressSchema,
  amount: z.bigint(),
  minOut: z.bigint(),
  resourceId: bytes32Schema,
  nonce: bytes32Schema,
  validAfter: z.number(),
  validBefore: z.number(),
});

function compose(digest: Hex, signer: Address): Hex {
  return `0x${digest.slice(2)}${signer.slice(2).toLowerCase()}${PADDING}`;
}

function decompose(signature: string, expectedDigest: Hex): Address | null {
  if (!/^0x[0-9a-fA-F]{130}$/.test(signature)) {
    return null;
  }
  const digest = `0x${signature.slice(2, 66)}`.toLowerCase();
  if (digest !== expectedDigest.toLowerCase()) {
    return null;
  }
  return toAddress(`0x${signature.slice(66, 106)}`);
}

export function mockSignIntent(intent: Intent, signer: Address): Hex {
  return compose(hashIntent(intent), signer);
}

export function recoverIntentSigner(intent: Intent, signature: string): Address | null {
  return decompose(signature, hashIntent(intent));
}

export function mockSignMessage(message: string, signer: Address): Hex {
  return compose(keccak256(stringToBytes(message)), signer);
}

export function recoverMessageSigner(message: string, signature: string): Address | null {
  return decompose(signature, keccak256(stringToBytes(message)));
}
