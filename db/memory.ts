import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "./client";
import * as schema from "./schema";
import { seed } from "./seed";
import { syncTaxonomy } from "./sync-taxonomy";

/** Fresh in-memory database with migrations and taxonomy applied (tests and the demo build). */
export async function createMemoryDb(options: { seed?: boolean } = {}) {
  const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: "db/migrations" });
  await syncTaxonomy(db);
  if (options.seed) await seed(db as unknown as Db);
  return db as unknown as Db;
}
