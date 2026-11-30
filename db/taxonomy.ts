import { readFileSync } from "node:fs";
import { z } from "zod";

// data/taxonomie.json is the source of truth for competencies, skills and domains.
// This module validates it on load and exposes typed lookups for app-level validation.

const item = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  naam: z.string().min(1),
  omschrijving: z.string(),
});

const scale = z.record(z.string(), z.string());

const taxonomySchema = z.object({
  versie: z.string(),
  datum: z.string(),
  functiehuis: z.object({ schaal: scale, items: z.array(item) }),
  vakvaardigheden: z.object({
    schaal: scale,
    items: z.array(
      item.extend({
        coach: z.string().nullable(),
        status: z.string().optional(),
        specialisaties: z.array(z.string()),
        vervangt_tags: z.array(z.string()),
      }),
    ),
  }),
  domeinkennis: z.object({
    schaal: scale,
    items: z.array(item.extend({ teams: z.array(z.string()) })),
  }),
});

export type Taxonomy = z.infer<typeof taxonomySchema>;

export function parseTaxonomy(raw: unknown): Taxonomy {
  const taxonomy = taxonomySchema.parse(raw);
  for (const layer of [taxonomy.functiehuis, taxonomy.vakvaardigheden, taxonomy.domeinkennis]) {
    const ids = layer.items.map((i) => i.id);
    const duplicate = ids.find((id, idx) => ids.indexOf(id) !== idx);
    if (duplicate) throw new Error(`Duplicate taxonomy id: ${duplicate}`);
  }
  return taxonomy;
}

export const taxonomy = parseTaxonomy(
  JSON.parse(readFileSync(new URL("../data/taxonomie.json", import.meta.url), "utf8")),
);

// Domain id that requires a free-text note (see "toelichting" in the taxonomy).
export const OTHER_DOMAIN_ID = "overig";

export function allowedSpecializations(skillId: string): readonly string[] {
  const skill = taxonomy.vakvaardigheden.items.find((s) => s.id === skillId);
  if (!skill) throw new Error(`Unknown skill id: ${skillId}`);
  return skill.specialisaties;
}

/** Zod schema for the specializations of one skill: only values from the taxonomy list. */
export function specializationsSchema(skillId: string) {
  const allowed = allowedSpecializations(skillId);
  return z
    .array(z.string().refine((s) => allowed.includes(s), { message: "Onbekende specialisatie" }))
    .refine((list) => new Set(list).size === list.length, { message: "Dubbele specialisatie" });
}
