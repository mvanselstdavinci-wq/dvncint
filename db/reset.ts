import { rmSync } from "node:fs";
import { sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { PGLITE_DIR } from "./constants";

// Drops everything, re-applies migrations, syncs the taxonomy and seeds test data.
// With PGlite the data directory is recreated from scratch; stop the dev server first.
if (!process.env.DATABASE_URL) rmSync(PGLITE_DIR, { recursive: true, force: true });

// Imported after the cleanup: connecting starts as soon as the client module loads.
const { closeDb, db } = await import("./client");
const { seed } = await import("./seed");
const { syncTaxonomy } = await import("./sync-taxonomy");

await db.execute(sql`drop schema if exists public cascade`);
await db.execute(sql`drop schema if exists drizzle cascade`);
await db.execute(sql`create schema public`);
for (const migration of readMigrationFiles({ migrationsFolder: "db/migrations" })) {
  for (const statement of migration.sql) {
    if (statement.trim()) await db.execute(sql.raw(statement));
  }
}
await syncTaxonomy(db);
const data = await seed(db);
await closeDb();
console.log(`Database reset: ${data.employees.length} employees, ${data.assignments.length} assignments.`);
