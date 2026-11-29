import { type Address, isAddress, PortError, toAddress } from "@agei/shared";
import { jwtVerify, SignJWT } from "jose";
import { isProduction } from "../env";
import { sessionKey } from "./session-secret";

export const SESSION_COOKIE = "agei_session";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

const ISSUER = "agei";
const AUDIENCE = "agei-web";

export type Session = { address: Address };

export async function issueSessionToken(address: Address): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(address)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(sessionKey());
}

export function sessionCookie(token: string): string {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isProduction()) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function clearedSessionCookie(): string {
  const parts = [`${SESSION_COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (isProduction()) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (header === null) {
    return null;
  }
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) {
      return part.slice(index + 1).trim();
    }
  }
  return null;
}

export async function getSession(request: Request): Promise<Session | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (token === null || token === "") {
    return null;
  }
  try {
    const { payload } = await jwtVerify(token, sessionKey(), {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    return typeof payload.sub === "string" && isAddress(payload.sub) ? { address: toAddress(payload.sub) } : null;
  } catch (error) {
    if (error instanceof PortError) {
      throw error;
    }
    return null;
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function requestHost(request: Request): string {
  return request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
}

export function assertSameOrigin(request: Request): void {
  if (SAFE_METHODS.has(request.method)) {
    return;
  }
  const origin = request.headers.get("origin");
  if (origin === null) {
    return;
  }
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new PortError("forbidden", "This request came from an unexpected origin.");
  }
  if (originHost !== requestHost(request)) {
    throw new PortError("forbidden", "This request came from an unexpected origin.");
  }
}

export async function requireSession(request: Request): Promise<Session> {
  assertSameOrigin(request);
  const session = await getSession(request);
  if (session === null) {
    throw new PortError("unauthorized", "Sign in with your wallet to continue.");
  }
  return session;
}
