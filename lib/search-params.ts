import { z } from "zod";
import { JOB_LEVELS, TEAMS } from "@/db/constants";
import { taxonomy } from "@/db/taxonomy";

// Search parameters and ranking, without database code, so the demo build can reuse them in the browser.

const skillIds = taxonomy.vakvaardigheden.items.map((s) => s.id);
const domainIds = taxonomy.domeinkennis.items.map((d) => d.id);

const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : v), schema.optional()).catch(undefined);

// Seniority for sorting on job level without a skill filter. Extern has no seniority rank.
export const JOB_LEVEL_RANK: Record<(typeof JOB_LEVELS)[number], number> = {
  Extern: 0,
  "Junior Consultant": 1,
  "Senior Consultant": 2,
  "Managing Consultant": 3,
  "Principal Consultant": 4,
  Director: 5,
};

const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);

// URL parameters (Dutch, visible in the address bar):
// vaardigheid=<skillId>:<minLevel> (repeatable), domein, team, niveau, vrij, sorteer=vrij|niveau, richting=asc|desc
export const searchParamsSchema = z.object({
  vaardigheid: z
    .preprocess((v) => (v == null ? [] : Array.isArray(v) ? v : [v]), z.array(z.string()))
    .transform((values) =>
      values.flatMap((value) => {
        const [skillId, level] = value.split(":");
        const minLevel = Number(level || 1);
        if (!skillIds.includes(skillId) || !Number.isInteger(minLevel) || minLevel < 1 || minLevel > 4) return [];
        return [{ skillId, minLevel }];
      }),
    ),
  domein: z.preprocess(first, optional(z.enum(domainIds))),
  team: z.preprocess(first, optional(z.enum(TEAMS))),
  niveau: z.preprocess(first, optional(z.enum(JOB_LEVELS))),
  vrij: z.preprocess(first, optional(z.coerce.number().min(0).max(60))),
  sorteer: z.preprocess(first, z.enum(["vrij", "niveau"]).catch("vrij")),
  richting: z.preprocess(first, z.enum(["asc", "desc"]).catch("desc")),
});

export type SearchParams = z.output<typeof searchParamsSchema>;

export function parseSearchParams(raw: Record<string, string | string[] | undefined>): SearchParams {
  return searchParamsSchema.parse(raw);
}
