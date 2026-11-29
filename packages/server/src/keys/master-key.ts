import { PortError } from "@agei/shared";

let cached: Buffer | null = null;

export function masterKeyBytes(): Buffer {
  if (cached !== null) {
    return cached;
  }
  const raw = process.env.MASTER_KEY?.trim() ?? "";
  const bytes = raw === "" ? Buffer.alloc(0) : Buffer.from(raw, "base64");
  if (bytes.length < 32) {
    throw new PortError("internal_error", "Key management is not configured on this server.");
  }
  cached = bytes;
  return bytes;
}
