import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "../../db/client";
import * as schema from "../../db/schema";
import { seed } from "../../db/seed";
import { syncTaxonomy } from "../../db/sync-taxonomy";

/** Fresh in-memory database with migrations and taxonomy applied. */
export async function createTestDb(options: { seed?: boolean } = {}) {
  const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: "db/migrations" });
  await syncTaxonomy(db);
  if (options.seed) await seed(db as unknown as Db);
  return db as unknown as Db;
}
