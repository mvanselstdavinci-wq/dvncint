import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { PGLITE_DIR } from "./constants";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

// Uses Postgres when DATABASE_URL is set, otherwise an embedded PGlite database
// stored in PGLITE_DIR. PGlite allows one process at a time.

type Connection = { db: Db; close: () => Promise<void> };

function connect(): Connection {
  const url = process.env.DATABASE_URL;
  if (url) {
    const client = postgres(url);
    return { db: drizzlePostgres(client, { schema, casing: "snake_case" }) as unknown as Db, close: () => client.end() };
  }
  mkdirSync(PGLITE_DIR, { recursive: true });
  const client = new PGlite(PGLITE_DIR);
  // An abrupt kill can corrupt the PGlite data directory, so close it cleanly on shutdown.
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      void client.close().finally(() => process.exit(0));
    });
  }
  return { db: drizzlePglite(client, { schema, casing: "snake_case" }) as unknown as Db, close: () => client.close() };
}

// Connect lazily: importing this module (e.g. while `next build` collects page data in
// parallel workers) must not open the database. One connection is reused across hot reloads.
const globalForDb = globalThis as unknown as { dbConnection?: Connection };
const getConnection = () => (globalForDb.dbConnection ??= connect());

export const db = new Proxy({} as Db, {
  get(_target, prop) {
    const real = getConnection().db;
    const value = Reflect.get(real, prop);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

export const closeDb = () => globalForDb.dbConnection?.close() ?? Promise.resolve();
