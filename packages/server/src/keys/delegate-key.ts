import { hkdfSync } from "node:crypto";
import { type Address, type Hex, PortError, toAddress } from "@agei/shared";
import { type PrivateKeyAccount, privateKeyToAccount } from "viem/accounts";
import { masterKeyBytes } from "./master-key";

const DELEGATE_INFO = "agei/delegate/v1";
const SECP256K1_ORDER = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const MAX_ATTEMPTS = 16;

function candidate(owner: Address, agentId: string, attempt: number): bigint {
  const salt = Buffer.concat([Buffer.from(owner.slice(2), "hex"), Buffer.from(agentId, "utf8")]);
  const info = attempt === 0 ? DELEGATE_INFO : `${DELEGATE_INFO}/${attempt}`;
  const derived = Buffer.from(hkdfSync("sha256", masterKeyBytes(), salt, info, 32));
  return BigInt(`0x${derived.toString("hex")}`);
}

function deriveDelegateKey(owner: Address, agentId: string): Hex {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const value = candidate(owner, agentId, attempt);
    if (value > 0n && value < SECP256K1_ORDER) {
      return `0x${value.toString(16).padStart(64, "0")}`;
    }
  }
  throw new PortError("internal_error", "A delegate key could not be derived.");
}

export function delegateAccount(owner: Address, agentId: string): PrivateKeyAccount {
  return privateKeyToAccount(deriveDelegateKey(toAddress(owner), agentId));
}

export function delegateAddressFor(owner: Address, agentId: string): Address {
  return toAddress(delegateAccount(owner, agentId).address);
}
