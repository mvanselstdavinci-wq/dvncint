import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { client, db } from "./client";
import { syncTaxonomy } from "./sync-taxonomy";

// Drops everything, re-applies migrations and syncs the taxonomy.
// Seeding (db/seed.ts) is added with feature F5.
await db.execute(sql`drop schema if exists public cascade`);
await db.execute(sql`drop schema if exists drizzle cascade`);
await db.execute(sql`create schema public`);
await migrate(db, { migrationsFolder: "db/migrations" });
await syncTaxonomy(db);
await client.end();
console.log("Database reset.");
