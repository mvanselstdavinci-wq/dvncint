import { asc } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../../db/client";
import * as schema from "../../db/schema";
import { buildSeedData, seed } from "../../db/seed";
import { specializationsSchema } from "../../db/taxonomy";
import { createTestDb } from "../helpers/db";

let db: Db;

beforeAll(async () => {
  db = await createTestDb({ seed: true });
});

async function snapshot(db: Db) {
  return {
    employees: await db.select().from(schema.employee).orderBy(asc(schema.employee.id)),
    assignments: await db.select().from(schema.assignment).orderBy(asc(schema.assignment.id)),
    skillLevels: await db.select().from(schema.skillLevel).orderBy(asc(schema.skillLevel.employeeId), asc(schema.skillLevel.skillId)),
    projects: await db.select().from(schema.project).orderBy(asc(schema.project.id)),
  };
}

function withoutTimestamps<T extends { employees: { updatedAt: Date }[] }>(s: T) {
  return { ...s, employees: s.employees.map(({ updatedAt: _, ...e }) => e) };
}

describe("seed", () => {
  it("is deterministic", async () => {
    expect(buildSeedData()).toEqual(buildSeedData());
    const first = withoutTimestamps(await snapshot(db));
    await seed(db);
    expect(withoutTimestamps(await snapshot(db))).toEqual(first);
  });

  it("creates 20 employees over all teams and job levels", async () => {
    const employees = await db.select().from(schema.employee);
    expect(employees).toHaveLength(20);
    expect(new Set(employees.map((e) => e.primaryTeam))).toEqual(new Set(schema.team.enumValues));
    expect(new Set(employees.map((e) => e.jobLevel))).toEqual(new Set(schema.jobLevel.enumValues));
    for (const team of schema.team.enumValues) {
      expect(employees.filter((e) => e.primaryTeam === team)).toHaveLength(4);
    }
  });

  it("gives every employee 2–6 assignments", async () => {
    const assignments = await db.select().from(schema.assignment);
    const employees = await db.select().from(schema.employee);
    for (const e of employees) {
      const count = assignments.filter((a) => a.employeeId === e.id).length;
      expect(count).toBeGreaterThanOrEqual(2);
      expect(count).toBeLessThanOrEqual(6);
    }
  });

  it("includes running, ended and not-yet-started assignments", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const assignments = await db.select().from(schema.assignment);
    expect(assignments.some((a) => a.startDate <= today && (a.endDate === null || a.endDate >= today))).toBe(true);
    expect(assignments.some((a) => a.endDate !== null && a.endDate < today)).toBe(true);
    expect(assignments.some((a) => a.startDate > today)).toBe(true);
  });

  it("only uses specializations from the taxonomy", async () => {
    for (const row of await db.select().from(schema.skillLevel)) {
      expect(specializationsSchema(row.skillId).safeParse(row.specializations).success).toBe(true);
    }
  });

  it("scores all 19 functiehuis competencies per employee", async () => {
    expect(await db.$count(schema.competencyScore)).toBe(20 * 19);
  });

  it("has no negative free hours", async () => {
    const rows = await db.select().from(schema.employeeAvailability);
    expect(rows.every((r) => r.freeHours >= 0)).toBe(true);
  });
});
