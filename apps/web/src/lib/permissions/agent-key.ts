import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { type Address, type Hex, toAddress } from "@/lib/contracts";

export type AgentKey = { privateKey: Hex; address: Address };

export function generateAgentKey(): AgentKey {
  const privateKey = generatePrivateKey();
  const account = privateKeyToAccount(privateKey);
  return { privateKey, address: toAddress(account.address) };
}
