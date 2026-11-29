import { mkdirSync } from "node:fs";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { databaseUrl, migrationsDir, pgliteDir } from "../env";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export type DbKind = "postgres" | "pglite";

type DbHandle = { db: Db; kind: DbKind };

type DbGlobal = typeof globalThis & { __ageiDb?: Promise<DbHandle> };

const store = globalThis as DbGlobal;

async function openPostgres(url: string): Promise<DbHandle> {
  const [{ default: postgres }, { drizzle }, { migrate }] = await Promise.all([
    import("postgres"),
    import("drizzle-orm/postgres-js"),
    import("drizzle-orm/postgres-js/migrator"),
  ]);
  const client = postgres(url, { max: 5, prepare: false });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: migrationsDir() });
  return { db, kind: "postgres" };
}

async function openPglite(): Promise<DbHandle> {
  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
  ]);
  const dir = pgliteDir();
  mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: migrationsDir() });
  return { db, kind: "pglite" };
}

function open(): Promise<DbHandle> {
  const url = databaseUrl();
  return url === null ? openPglite() : openPostgres(url);
}

export function getDbHandle(): Promise<DbHandle> {
  if (store.__ageiDb === undefined) {
    const pending = open();
    store.__ageiDb = pending;
    pending.catch(() => {
      if (store.__ageiDb === pending) {
        store.__ageiDb = undefined;
      }
    });
  }
  return store.__ageiDb;
}

export async function getDb(): Promise<Db> {
  return (await getDbHandle()).db;
}
