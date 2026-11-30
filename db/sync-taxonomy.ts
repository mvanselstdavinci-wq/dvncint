import { inArray, notInArray, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT, PgTable } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { taxonomy as defaultTaxonomy, type Taxonomy } from "./taxonomy";

type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
type LookupTable = typeof schema.taxonomyCompetency | typeof schema.taxonomySkill | typeof schema.taxonomyDomain;

/**
 * Upserts the taxonomy lookup tables from data/taxonomie.json.
 * Ids that disappeared from the JSON are removed only when unused; otherwise the sync fails.
 */
export async function syncTaxonomy(db: Db, taxonomy: Taxonomy = defaultTaxonomy) {
  const layers: [string, LookupTable, Taxonomy["functiehuis"]["items"]][] = [
    ["functiehuis", schema.taxonomyCompetency, taxonomy.functiehuis.items],
    ["vakvaardigheden", schema.taxonomySkill, taxonomy.vakvaardigheden.items],
    ["domeinkennis", schema.taxonomyDomain, taxonomy.domeinkennis.items],
  ];

  await db.transaction(async (tx) => {
    for (const [layer, table, items] of layers) {
      const rows = items.map((item, i) => ({ id: item.id, name: item.naam, sortOrder: i }));
      await tx
        .insert(table)
        .values(rows)
        .onConflictDoUpdate({
          target: table.id,
          set: { name: sql`excluded.name`, sortOrder: sql`excluded.sort_order` },
        });

      const ids = rows.map((r) => r.id);
      const obsolete = (await tx.select({ id: table.id }).from(table).where(notInArray(table.id, ids))).map(
        (r) => r.id,
      );
      if (obsolete.length === 0) continue;

      try {
        await tx.transaction((sp) => sp.delete(table as PgTable).where(inArray(table.id, obsolete)));
      } catch (err) {
        throw new Error(
          `Taxonomy sync failed: ids removed from ${layer} are still in use: ${obsolete.join(", ")}`,
          { cause: err },
        );
      }
      console.log(`Removed unused ${layer} ids: ${obsolete.join(", ")}`);
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { db, client } = await import("./client");
  await syncTaxonomy(db);
  await client.end();
  console.log("Taxonomy synced.");
}
