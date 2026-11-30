import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { buildSeedData } from "@/db/seed";
import { parseSearchParams, searchEmployees } from "@/lib/search";
import { createTestDb } from "../helpers/db";

let db: Db;
const seed = buildSeedData();
const today = new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  db = await createTestDb({ seed: true });
});

const search = (raw: Record<string, string | string[]>) => searchEmployees(db, parseSearchParams(raw));
const ids = (rows: { id: string }[]) => new Set(rows.map((r) => r.id));

// Expected sets computed independently from the in-memory seed data.
function withSkill(skillId: string, minLevel: number) {
  return new Set(seed.skillLevels.filter((s) => s.skillId === skillId && s.level >= minLevel).map((s) => s.employeeId!));
}

function freeHours(employeeId: string) {
  const e = seed.employees.find((x) => x.id === employeeId)!;
  const occupied = seed.assignments
    .filter((a) => a.employeeId === employeeId && a.startDate <= today && (a.endDate == null || a.endDate >= today))
    .reduce((sum, a) => sum + (a.hoursPerWeek ?? 0), 0);
  return e.availableHoursPerWeek - occupied;
}

describe("search filters", () => {
  it("returns everyone without filters", async () => {
    expect(await search({})).toHaveLength(20);
  });

  it("filters on skill with minimum level", async () => {
    const rows = await search({ vaardigheid: "project-programmamanagement:3" });
    expect(ids(rows)).toEqual(withSkill("project-programmamanagement", 3));
    expect(rows.every((r) => r.skills.length === 1 && r.skills[0].level >= 3)).toBe(true);
  });

  it("combines several skill filters with AND", async () => {
    const a = withSkill("project-programmamanagement", 2);
    const b = withSkill("innovatie", 1);
    const rows = await search({ vaardigheid: ["project-programmamanagement:2", "innovatie:1"] });
    expect(ids(rows)).toEqual(new Set([...a].filter((id) => b.has(id))));
  });

  it("filters on domain", async () => {
    const expected = new Set(seed.domainKnowledge.filter((d) => d.domainId === "hypotheken").map((d) => d.employeeId));
    expect(ids(await search({ domein: "hypotheken" }))).toEqual(expected);
  });

  it("matches the team on primary and other teams", async () => {
    const expected = new Set(
      seed.employees.filter((e) => e.primaryTeam === "Discovery" || e.otherTeams?.includes("Discovery")).map((e) => e.id),
    );
    const rows = await search({ team: "Discovery" });
    expect(ids(rows)).toEqual(expected);
    expect(rows.some((r) => r.primaryTeam !== "Discovery")).toBe(true);
  });

  it("filters on job level and minimum free hours", async () => {
    const expected = new Set(
      seed.employees.filter((e) => e.jobLevel === "Senior Consultant" && freeHours(e.id!) >= 8).map((e) => e.id),
    );
    expect(ids(await search({ niveau: "Senior Consultant", vrij: "8" }))).toEqual(expected);
  });

  it("combines all filter types with AND", async () => {
    const rows = await search({ vaardigheid: "business-analyse-productownership:2", team: "Hypotheken", vrij: "4" });
    for (const r of rows) {
      expect(withSkill("business-analyse-productownership", 2).has(r.id)).toBe(true);
      expect(r.primaryTeam === "Hypotheken" || r.otherTeams.includes("Hypotheken")).toBe(true);
      expect(r.freeHours).toBeGreaterThanOrEqual(4);
    }
  });

  it("ignores invalid parameters instead of failing", async () => {
    expect(await search({ vaardigheid: "bestaat-niet:9", team: "Onbekend", vrij: "abc", sorteer: "x" })).toHaveLength(20);
  });
});

describe("search sorting", () => {
  it("sorts on free hours, descending by default", async () => {
    const rows = await search({});
    const hours = rows.map((r) => r.freeHours);
    expect(hours).toEqual([...hours].sort((a, b) => b - a));
  });

  it("sorts on free hours ascending", async () => {
    const hours = (await search({ sorteer: "vrij", richting: "asc" })).map((r) => r.freeHours);
    expect(hours).toEqual([...hours].sort((a, b) => a - b));
  });

  it("sorts on requested skill levels", async () => {
    const rows = await search({ vaardigheid: "innovatie:1", sorteer: "niveau", richting: "desc" });
    const levels = rows.map((r) => r.skills[0].level);
    expect(levels).toEqual([...levels].sort((a, b) => b - a));
  });

  it("sorts on job level without a skill filter, Director first", async () => {
    const rows = await search({ sorteer: "niveau", richting: "desc" });
    expect(rows[0].jobLevel).toBe("Director");
    expect(rows.at(-1)!.jobLevel).toBe("Extern");
  });
});
