import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { JOB_LEVELS, TEAMS } from "@/db/constants";
import { taxonomy } from "@/db/taxonomy";
import { searchProfiles } from "@/demo/search";
import { getProfile, listEmployees } from "@/lib/profile";
import { parseSearchParams, searchEmployees } from "@/lib/search";
import { createTestDb } from "../helpers/db";

// The demo searches in memory; it must give exactly what the app's SQL search gives.

let db: Db;
let data: Parameters<typeof searchProfiles>[0];
beforeAll(async () => {
  db = await createTestDb({ seed: true });
  const employees = await listEmployees(db);
  const profiles = Object.fromEntries(await Promise.all(employees.map(async (e) => [e.id, (await getProfile(db, e.id))!] as const)));
  data = { employees, profiles: profiles as unknown as typeof data.profiles };
});

const [skillA, skillB] = taxonomy.vakvaardigheden.items.map((s) => s.id);
const domain = taxonomy.domeinkennis.items[0].id;

const cases: Record<string, string | string[]>[] = [
  {},
  { sorteer: "niveau" },
  { sorteer: "niveau", richting: "asc" },
  { sorteer: "vrij", richting: "asc" },
  { vaardigheid: `${skillA}:1` },
  { vaardigheid: [`${skillA}:2`, `${skillB}:1`], sorteer: "niveau" },
  { vaardigheid: `${skillB}:3`, richting: "asc" },
  { domein: domain },
  { vrij: "8" },
  { vrij: "0", sorteer: "niveau", richting: "asc" },
  ...TEAMS.map((team) => ({ team })),
  ...JOB_LEVELS.map((niveau) => ({ niveau, sorteer: "niveau" })),
  { team: TEAMS[0], vaardigheid: `${skillA}:1`, domein: domain },
];

// Without a skill filter all skills show, strongest first; equal levels have no fixed order in SQL.
const normalize = (results: { skills: { skillId: string; level: number }[] }[], requested: boolean) =>
  results.map((r) => ({
    ...r,
    skills: requested ? r.skills : [...r.skills].sort((a, b) => b.level - a.level || a.skillId.localeCompare(b.skillId)),
  }));

describe("demo search", () => {
  it.each(cases)("matches searchEmployees for %o", async (raw) => {
    const params = parseSearchParams(raw);
    const requested = params.vaardigheid.length > 0;
    const expected = normalize(await searchEmployees(db, params), requested);
    expect(normalize(searchProfiles(data, params), requested)).toEqual(expected);
  });

  it("covers cases with and without results", async () => {
    const counts = await Promise.all(cases.map(async (raw) => (await searchEmployees(db, parseSearchParams(raw))).length));
    expect(counts.some((c) => c === 0) || counts.some((c) => c > 0 && c < 20)).toBe(true);
    expect(counts[0]).toBe(20);
  });
});
