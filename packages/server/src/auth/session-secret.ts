import { PortError } from "@agei/shared";
import { isProduction } from "../env";

type SecretGlobal = typeof globalThis & { __ageiDevSessionKey?: Uint8Array };

const store = globalThis as SecretGlobal;
const MIN_LENGTH = 32;

export function sessionKey(): Uint8Array {
  const raw = process.env.SESSION_SECRET?.trim();
  if (raw) {
    if (raw.length < MIN_LENGTH) {
      throw new PortError("internal_error", "Sign-in is not configured correctly on this server.");
    }
    return new TextEncoder().encode(raw);
  }
  if (isProduction()) {
    throw new PortError("internal_error", "Sign-in is not configured on this server.");
  }
  if (store.__ageiDevSessionKey === undefined) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    store.__ageiDevSessionKey = bytes;
  }
  return store.__ageiDevSessionKey;
}
