import { type Address, CHAIN, isAddress, PortError, toAddress } from "@agei/shared";
import { and, eq, lt } from "drizzle-orm";
import { getAddress, verifyMessage } from "viem";
import { z } from "zod";
import { getDb } from "../db/client";
import { authNonce, integrationConnection, owner } from "../db/schema";
import { guarded, json, noContent, parseWith, rateLimit, readJson } from "../http";
import {
  assertSameOrigin,
  clearedSessionCookie,
  getSession,
  issueSessionToken,
  requestHost,
  sessionCookie,
} from "./session";

const NONCE_TTL_MS = 10 * 60 * 1000;

const nonceBody = z.object({ address: z.string() });
const verifyBody = z.object({ address: z.string(), message: z.string().min(1).max(2000), signature: z.string() });

function randomNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function buildSignInMessage(args: {
  address: Address;
  nonce: string;
  host: string;
  issuedAt: Date;
  expiresAt: Date;
}): string {
  return [
    "Agei on QIE wants you to sign in with your wallet.",
    "",
    `Address: ${getAddress(args.address)}`,
    `Domain: ${args.host}`,
    `Chain: ${CHAIN.name} ${CHAIN.id}`,
    `Nonce: ${args.nonce}`,
    `Issued At: ${args.issuedAt.toISOString()}`,
    `Expires At: ${args.expiresAt.toISOString()}`,
    "",
    "Signing proves you own this address. It costs nothing and moves no funds.",
  ].join("\n");
}

function requireAddress(value: string): Address {
  if (!isAddress(value)) {
    throw new PortError("validation_failed", "That is not a valid wallet address.", { details: { field: "address" } });
  }
  return toAddress(value);
}

function unauthorized(reason: string): PortError {
  return new PortError("unauthorized", "The signature could not be verified.", { details: { reason } });
}

export const authNonceHandler = guarded(async (request: Request) => {
  assertSameOrigin(request);
  rateLimit(request, "auth-nonce", 20, 60_000);
  const body = parseWith(nonceBody, await readJson(request, 4_000));
  const address = requireAddress(body.address);
  const db = await getDb();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + NONCE_TTL_MS);
  const nonce = randomNonce();
  const message = buildSignInMessage({ address, nonce, host: requestHost(request), issuedAt: now, expiresAt });
  await db.delete(authNonce).where(lt(authNonce.expiresAt, now));
  await db.insert(authNonce).values({ nonce, address, message, expiresAt });
  return json({ nonce, message });
});

export const authVerifyHandler = guarded(async (request: Request) => {
  assertSameOrigin(request);
  rateLimit(request, "auth-verify", 30, 60_000);
  const body = parseWith(verifyBody, await readJson(request, 8_000));
  const address = requireAddress(body.address);
  const nonce = /^Nonce: ([0-9a-f]{32})$/m.exec(body.message)?.[1];
  if (nonce === undefined) {
    throw unauthorized("unknown_nonce");
  }
  const db = await getDb();
  const consumed = await db
    .delete(authNonce)
    .where(and(eq(authNonce.nonce, nonce), eq(authNonce.address, address)))
    .returning();
  const issued = consumed[0];
  if (issued === undefined || issued.message !== body.message) {
    throw unauthorized("unknown_nonce");
  }
  if (issued.expiresAt.getTime() <= Date.now()) {
    throw unauthorized("message_expired");
  }
  if (!/^0x[0-9a-fA-F]{130}$/.test(body.signature)) {
    throw unauthorized("bad_signature");
  }
  let valid = false;
  try {
    valid = await verifyMessage({
      address: getAddress(address),
      message: body.message,
      signature: body.signature as `0x${string}`,
    });
  } catch {
    valid = false;
  }
  if (!valid) {
    throw unauthorized("bad_signature");
  }
  await db.transaction(async (tx) => {
    await tx.insert(owner).values({ address }).onConflictDoNothing();
    const now = new Date();
    await tx
      .insert(integrationConnection)
      .values({ ownerAddress: address, integrationId: "qie_wallet", status: "connected", connectedAt: now })
      .onConflictDoNothing();
  });
  const token = await issueSessionToken(address);
  return noContent({ "set-cookie": sessionCookie(token) });
});

export const authLogoutHandler = guarded(async (request: Request) => {
  assertSameOrigin(request);
  return noContent({ "set-cookie": clearedSessionCookie() });
});

export const authSessionHandler = guarded(async (request: Request) => {
  const session = await getSession(request);
  if (session === null) {
    throw new PortError("unauthorized", "Sign in with your wallet to continue.");
  }
  return json({ address: session.address });
});
