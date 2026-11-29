import { type Address, type Hex, type LocalAccount, isHex } from "viem";
import {
  buildIntentTypedData as buildSharedTypedData,
  GATE_DOMAIN as sharedGateDomain,
  hashIntent as hashSharedIntent,
  INTENT_PRIMARY_TYPE,
  INTENT_TYPES,
  type Intent,
  PortError,
  type TypedDataRequest,
} from "@agei/shared";
import { requireGate } from "./profile";

export {
  bitsToTemplates,
  buildIntent,
  describeIntent,
  INTENT_KIND,
  INTENT_PRIMARY_TYPE,
  INTENT_TYPES,
  intentFromJson,
  intentToJson,
  randomBytes32,
  TEMPLATE_BIT,
  templatesToBits,
} from "@agei/shared";
export type { BuildIntentArgs, Intent, TypedDataRequest } from "@agei/shared";

export function GATE_DOMAIN(gate: Address) {
  return sharedGateDomain(gate);
}

export function hashIntent(intent: Intent, gate: Address = requireGate()): Hex {
  return hashSharedIntent(intent, gate);
}

export function buildIntentTypedData(intent: Intent, gate: Address = requireGate()): TypedDataRequest {
  return buildSharedTypedData(intent, gate);
}

export async function signIntentWithAccount(
  account: Pick<LocalAccount, "signTypedData">,
  intent: Intent,
  gate: Address = requireGate(),
): Promise<Hex> {
  return account.signTypedData({
    domain: GATE_DOMAIN(gate),
    types: INTENT_TYPES,
    primaryType: INTENT_PRIMARY_TYPE,
    message: { ...intent },
  });
}

export type Eip1193Provider = {
  request(args: { method: string; params?: readonly unknown[] }): Promise<unknown>;
};

const EIP712_DOMAIN_TYPE = [
  { name: "name", type: "string" },
  { name: "version", type: "string" },
  { name: "chainId", type: "uint256" },
  { name: "verifyingContract", type: "address" },
] as const;

const USER_REJECTED_CODE = 4001;

function isUserRejection(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === USER_REJECTED_CODE;
}

export function intentTypedDataJson(intent: Intent, gate: Address = requireGate()): string {
  return JSON.stringify({
    domain: GATE_DOMAIN(gate),
    types: { EIP712Domain: EIP712_DOMAIN_TYPE, ...INTENT_TYPES },
    primaryType: INTENT_PRIMARY_TYPE,
    message: { ...intent, amount: intent.amount.toString(), minOut: intent.minOut.toString() },
  });
}

export async function signIntentWithProvider(
  provider: Eip1193Provider,
  from: Address,
  intent: Intent,
  gate: Address = requireGate(),
): Promise<Hex> {
  let signature: unknown;
  try {
    signature = await provider.request({
      method: "eth_signTypedData_v4",
      params: [from, intentTypedDataJson(intent, gate)],
    });
  } catch (error) {
    if (isUserRejection(error)) {
      throw new PortError("wallet_rejected", "The signature request was rejected in the wallet.");
    }
    throw error;
  }
  if (typeof signature !== "string" || !isHex(signature) || signature.length !== 132) {
    throw new PortError("invalid_signature", "The wallet did not return a valid signature.");
  }
  return signature;
}
