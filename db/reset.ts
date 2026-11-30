import { sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { closeDb, db } from "./client";
import { seed } from "./seed";
import { syncTaxonomy } from "./sync-taxonomy";

// Drops everything, re-applies migrations, syncs the taxonomy and seeds test data.
// With PGlite the dev server must be stopped first (one process at a time).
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
