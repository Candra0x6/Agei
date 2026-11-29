import { sql } from "drizzle-orm";
import { type Db, getDb } from "./client";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export async function withOwnerLock<T>(key: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
    return fn(tx);
  });
}
