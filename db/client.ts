import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

// Uses Postgres when DATABASE_URL is set, otherwise an embedded PGlite database
// stored in .data/pglite. PGlite allows one process at a time.
export const PGLITE_DIR = ".data/pglite";

type Connection = { db: Db; close: () => Promise<void> };

function connect(): Connection {
  const url = process.env.DATABASE_URL;
  if (url) {
    const client = postgres(url);
    return { db: drizzlePostgres(client, { schema, casing: "snake_case" }) as unknown as Db, close: () => client.end() };
  }
  mkdirSync(PGLITE_DIR, { recursive: true });
  const client = new PGlite(PGLITE_DIR);
  return { db: drizzlePglite(client, { schema, casing: "snake_case" }) as unknown as Db, close: () => client.close() };
}

// Reuse one connection across hot reloads in development.
const globalForDb = globalThis as unknown as { dbConnection?: Connection };
const connection = (globalForDb.dbConnection ??= connect());

export const db = connection.db;
export const closeDb = connection.close;
