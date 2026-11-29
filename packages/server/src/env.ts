import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";

let cachedRoot: string | null = null;

export function repoRoot(): string {
  if (cachedRoot !== null) {
    return cachedRoot;
  }
  let current = resolve(process.cwd());
  for (;;) {
    if (existsSync(join(current, "pnpm-workspace.yaml"))) {
      cachedRoot = current;
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      cachedRoot = resolve(process.cwd());
      return cachedRoot;
    }
    current = parent;
  }
}

export function resolveFromRoot(path: string): string {
  return isAbsolute(path) ? path : join(repoRoot(), path);
}

export function pgliteDir(): string {
  const configured = process.env.AGEI_PGLITE_DIR?.trim();
  return resolveFromRoot(configured ? configured : ".data/pglite");
}

export function migrationsDir(): string {
  const configured = process.env.AGEI_MIGRATIONS_DIR?.trim();
  return configured ? resolveFromRoot(configured) : join(repoRoot(), "packages", "server", "drizzle");
}

export function databaseUrl(): string | null {
  const value = process.env.DATABASE_URL?.trim();
  return value ? value : null;
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

export function configuredBaseUrl(): string | null {
  const value = (process.env.APP_BASE_URL ?? process.env.NEXT_PUBLIC_APP_BASE_URL ?? "").trim();
  return value ? value.replace(/\/+$/, "") : null;
}
