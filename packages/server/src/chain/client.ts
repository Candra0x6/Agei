import { createQiePublicClient, type QiePublicClient } from "@agei/chain";

let cached: QiePublicClient | null = null;

export function publicClient(): QiePublicClient {
  cached ??= createQiePublicClient();
  return cached;
}
