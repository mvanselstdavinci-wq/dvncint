import { and, eq, exists, gte, inArray, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { JOB_LEVELS, TEAMS } from "@/db/constants";
import * as schema from "@/db/schema";
import { taxonomy } from "@/db/taxonomy";

// Search (F2): all filters combine with AND.

const skillIds = taxonomy.vakvaardigheden.items.map((s) => s.id);
const domainIds = taxonomy.domeinkennis.items.map((d) => d.id);

const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : v), schema.optional()).catch(undefined);

// Seniority for sorting on job level without a skill filter. Extern has no seniority rank.
const JOB_LEVEL_RANK: Record<(typeof JOB_LEVELS)[number], number> = {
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

export type SearchResult = Awaited<ReturnType<typeof searchEmployees>>[number];

export async function searchEmployees(db: Db, params: SearchParams) {
  const e = schema.employee;
  const conditions: SQL[] = [];

  for (const { skillId, minLevel } of params.vaardigheid) {
    conditions.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(schema.skillLevel)
          .where(
            and(
              eq(schema.skillLevel.employeeId, e.id),
              eq(schema.skillLevel.skillId, skillId),
              gte(schema.skillLevel.level, minLevel),
            ),
          ),
      ),
    );
  }
  if (params.domein) {
    conditions.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(schema.domainKnowledge)
          .where(and(eq(schema.domainKnowledge.employeeId, e.id), eq(schema.domainKnowledge.domainId, params.domein))),
      ),
    );
  }
  if (params.team) {
    // Matches the primary team as well as the other teams.
    conditions.push(or(eq(e.primaryTeam, params.team), sql`${params.team}::team = any(${e.otherTeams})`)!);
  }
  if (params.niveau) conditions.push(eq(e.jobLevel, params.niveau));
  if (params.vrij != null) conditions.push(gte(schema.employeeAvailability.freeHours, params.vrij));

  const rows = await db
    .select({
      id: e.id,
      name: e.name,
      jobLevel: e.jobLevel,
      roleTitle: e.roleTitle,
      primaryTeam: e.primaryTeam,
      otherTeams: e.otherTeams,
      freeHours: schema.employeeAvailability.freeHours,
    })
    .from(e)
    .innerJoin(schema.employeeAvailability, eq(schema.employeeAvailability.employeeId, e.id))
    .where(and(...conditions));

  // Skills to show per row: the requested ones, or all skills when none were requested.
  const requested = params.vaardigheid.map((s) => s.skillId);
  const skillRows = rows.length
    ? await db
        .select({ employeeId: schema.skillLevel.employeeId, skillId: schema.skillLevel.skillId, level: schema.skillLevel.level })
        .from(schema.skillLevel)
        .where(
          and(
            inArray(
              schema.skillLevel.employeeId,
              rows.map((r) => r.id),
            ),
            requested.length ? inArray(schema.skillLevel.skillId, requested) : undefined,
          ),
        )
    : [];

  const results = rows.map((row) => {
    const skills = skillRows
      .filter((s) => s.employeeId === row.id)
      .sort((a, b) =>
        requested.length ? requested.indexOf(a.skillId) - requested.indexOf(b.skillId) : b.level - a.level,
      )
      .map(({ skillId, level }) => ({ skillId, level }));
    // "Niveau" sorts on the requested skill levels, or on job level without a skill filter.
    const levelScore = requested.length
      ? skills.reduce((sum, s) => sum + s.level, 0)
      : JOB_LEVEL_RANK[row.jobLevel];
    return { ...row, skills, levelScore };
  });

  const direction = params.richting === "asc" ? 1 : -1;
  const key = params.sorteer === "niveau" ? "levelScore" : "freeHours";
  return results.sort((a, b) => (a[key] - b[key]) * direction || a.name.localeCompare(b.name, "nl"));
}
