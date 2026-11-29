import { PortError } from "@agei/shared";
import { type Address, type Hex } from "viem";
import { type PrivateKeyAccount, privateKeyToAccount } from "viem/accounts";

let cached: PrivateKeyAccount | null = null;

export function relayerAccount(): PrivateKeyAccount {
  if (cached !== null) {
    return cached;
  }
  const raw = process.env.RELAYER_PRIVATE_KEY?.trim() ?? "";
  const normalized = raw.startsWith("0x") ? raw : `0x${raw}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(normalized)) {
    throw new PortError("rpc_unavailable", "The transaction relayer is not configured on this server.");
  }
  cached = privateKeyToAccount(normalized as Hex);
  return cached;
}

export function relayerAddress(): Address | null {
  try {
    return relayerAccount().address;
  } catch {
    return null;
  }
}
