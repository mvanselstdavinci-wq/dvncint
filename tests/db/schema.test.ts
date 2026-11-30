import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import * as schema from "../../db/schema";
import { syncTaxonomy } from "../../db/sync-taxonomy";
import { specializationsSchema, taxonomy } from "../../db/taxonomy";

type Db = ReturnType<typeof drizzle<typeof schema>>;
let db: Db;

beforeEach(async () => {
  db = drizzle(new PGlite(), { schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: "db/migrations" });
  await syncTaxonomy(db);
});

function isoDate(offsetDays: number) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

async function insertEmployee(overrides: Partial<typeof schema.employee.$inferInsert> = {}) {
  const [row] = await db
    .insert(schema.employee)
    .values({
      name: "Fictieve Collega",
      jobLevel: "Senior Consultant",
      primaryTeam: "Hypotheken",
      availableHoursPerWeek: 36,
      ...overrides,
    })
    .returning();
  return row;
}

async function insertProject() {
  const [row] = await db
    .insert(schema.project)
    .values({ client: "Voorbeeldbank", showClientName: false, anonymousDescription: "Grote Nederlandse bank" })
    .returning();
  return row;
}

function assignmentValues(employeeId: string, projectId: string, start: string, end: string | null, hours: number) {
  return {
    employeeId,
    projectId,
    role: "Projectleider",
    startDate: start,
    endDate: end,
    hoursPerWeek: hours,
    engagementType: "uitvoerend" as const,
    activities: "Aansturen van het project",
  };
}

describe("taxonomy sync", () => {
  it("fills the lookup tables from data/taxonomie.json", async () => {
    expect(await db.$count(schema.taxonomyCompetency)).toBe(19);
    expect(await db.$count(schema.taxonomySkill)).toBe(6);
    expect(await db.$count(schema.taxonomyDomain)).toBe(5);
  });

  it("is idempotent", async () => {
    await syncTaxonomy(db);
    expect(await db.$count(schema.taxonomySkill)).toBe(6);
  });

  it("fails when a removed id is still in use", async () => {
    const e = await insertEmployee();
    await db.insert(schema.skillLevel).values({ employeeId: e.id, skillId: "innovatie", level: 2 });
    const reduced = {
      ...taxonomy,
      vakvaardigheden: {
        ...taxonomy.vakvaardigheden,
        items: taxonomy.vakvaardigheden.items.filter((s) => s.id !== "innovatie"),
      },
    };
    await expect(syncTaxonomy(db, reduced)).rejects.toThrow(/still in use: innovatie/);
    expect(await db.$count(schema.taxonomySkill)).toBe(6);
  });
});

describe("taxonomy references", () => {
  it("rejects an unknown skill id and a competency id used as skill", async () => {
    const e = await insertEmployee();
    await expect(
      db.insert(schema.skillLevel).values({ employeeId: e.id, skillId: "bestaat-niet", level: 2 }),
    ).rejects.toThrow();
    await expect(
      db.insert(schema.skillLevel).values({ employeeId: e.id, skillId: "analytisch-vermogen", level: 2 }),
    ).rejects.toThrow();
  });

  it("only allows specializations from the taxonomy list", () => {
    const valid = specializationsSchema("project-programmamanagement");
    expect(valid.safeParse(["PMO", "PRINCE2"]).success).toBe(true);
    expect(valid.safeParse(["Vrije tekst"]).success).toBe(false);
    expect(valid.safeParse(["PMO", "PMO"]).success).toBe(false);
  });
});

describe("check constraints", () => {
  it("rejects out-of-range scores and levels", async () => {
    const e = await insertEmployee();
    await expect(
      db.insert(schema.competencyScore).values({ employeeId: e.id, competencyId: "leiderschap", score: 6 }),
    ).rejects.toThrow();
    await expect(
      db.insert(schema.skillLevel).values({ employeeId: e.id, skillId: "innovatie", level: 5 }),
    ).rejects.toThrow();
    await expect(
      db.insert(schema.domainKnowledge).values({ employeeId: e.id, domainId: "hypotheken", level: 4 }),
    ).rejects.toThrow();
  });

  it("rejects an intro longer than 600 characters", async () => {
    await expect(insertEmployee({ intro: "x".repeat(601) })).rejects.toThrow();
    await expect(insertEmployee({ intro: "x".repeat(600) })).resolves.toBeDefined();
  });

  it("rejects an assignment that ends before it starts", async () => {
    const e = await insertEmployee();
    const p = await insertProject();
    await expect(
      db.insert(schema.assignment).values(assignmentValues(e.id, p.id, "2026-05-01", "2026-04-01", 8)),
    ).rejects.toThrow();
  });

  it("requires a note for domain 'overig'", async () => {
    const e = await insertEmployee();
    await expect(
      db.insert(schema.domainKnowledge).values({ employeeId: e.id, domainId: "overig", level: 1 }),
    ).rejects.toThrow();
    await expect(
      db.insert(schema.domainKnowledge).values({ employeeId: e.id, domainId: "overig", level: 1, note: "Energie" }),
    ).resolves.toBeDefined();
    await expect(
      db.insert(schema.project).values({ client: "X", showClientName: true, domainId: "overig" }),
    ).rejects.toThrow();
  });

  it("requires an anonymous description when the client name is hidden", async () => {
    await expect(db.insert(schema.project).values({ client: "Voorbeeldbank" })).rejects.toThrow();
    await expect(db.insert(schema.project).values({ client: "Voorbeeldbank", showClientName: true })).resolves.toBeDefined();
  });
});

describe("employee_availability", () => {
  it("counts only started assignments that have not ended", async () => {
    const e = await insertEmployee({ availableHoursPerWeek: 36 });
    const p = await insertProject();
    await db.insert(schema.assignment).values([
      assignmentValues(e.id, p.id, isoDate(-400), isoDate(-30), 16), // ended
      assignmentValues(e.id, p.id, isoDate(-60), isoDate(30), 12), // running, end in future
      assignmentValues(e.id, p.id, isoDate(-10), null, 8.5), // running, open-ended
      assignmentValues(e.id, p.id, isoDate(14), null, 20), // not started yet
    ]);

    const [row] = await db
      .select()
      .from(schema.employeeAvailability)
      .where(eq(schema.employeeAvailability.employeeId, e.id));
    expect(row).toEqual({ employeeId: e.id, availableHours: 36, occupiedHours: 20.5, freeHours: 15.5 });
  });

  it("returns full availability for an employee without assignments", async () => {
    const e = await insertEmployee({ availableHoursPerWeek: 24 });
    const [row] = await db
      .select()
      .from(schema.employeeAvailability)
      .where(eq(schema.employeeAvailability.employeeId, e.id));
    expect(row.freeHours).toBe(24);
  });
});

describe("deletes", () => {
  it("cascades employee data and keeps the export log", async () => {
    const e = await insertEmployee();
    const p = await insertProject();
    await db.insert(schema.competencyScore).values({ employeeId: e.id, competencyId: "leiderschap", score: 3 });
    const [a] = await db.insert(schema.assignment).values(assignmentValues(e.id, p.id, "2025-01-01", null, 8)).returning();
    await db.insert(schema.assignmentSkill).values({ assignmentId: a.id, skillId: "innovatie" });
    await db.insert(schema.education).values({ employeeId: e.id, title: "Bedrijfskunde", institution: "Universiteit" });
    await db.insert(schema.cvExport).values({ employeeId: e.id, format: "docx" });

    await db.delete(schema.employee).where(eq(schema.employee.id, e.id));

    expect(await db.$count(schema.competencyScore)).toBe(0);
    expect(await db.$count(schema.assignment)).toBe(0);
    expect(await db.$count(schema.assignmentSkill)).toBe(0);
    expect(await db.$count(schema.education)).toBe(0);
    const logs = await db.select().from(schema.cvExport);
    expect(logs).toHaveLength(1);
    expect(logs[0].employeeId).toBeNull();
    expect(await db.$count(schema.project)).toBe(1);
  });

  it("does not delete a project that still has assignments", async () => {
    const e = await insertEmployee();
    const p = await insertProject();
    await db.insert(schema.assignment).values(assignmentValues(e.id, p.id, "2025-01-01", null, 8));
    await expect(db.delete(schema.project).where(eq(schema.project.id, p.id))).rejects.toThrow();
  });
});

describe("profile query", () => {
  it("loads a full profile with relations", async () => {
    const e = await insertEmployee();
    await db.insert(schema.skillLevel).values({
      employeeId: e.id,
      skillId: "project-programmamanagement",
      level: 3,
      specializations: ["PMO"],
    });
    const profile = await db.query.employee.findFirst({
      where: eq(schema.employee.id, e.id),
      with: { skillLevels: { with: { skill: true } }, assignments: true },
    });
    expect(profile?.skillLevels[0].skill.name).toBe("Project- en programmamanagement");
    expect(profile?.skillLevels[0].specializations).toEqual(["PMO"]);
  });
});
