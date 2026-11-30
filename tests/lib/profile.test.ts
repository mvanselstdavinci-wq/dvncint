import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import * as profile from "@/lib/profile";
import {
  assignmentSchema,
  competencyScoresSchema,
  domainKnowledgeSchema,
  employeeBasicsSchema,
  formDataToObject,
  newProjectSchema,
  skillLevelSchema,
} from "@/lib/validation";
import { createTestDb } from "../helpers/db";

let db: Db;
let employeeId: string;

beforeEach(async () => {
  db = await createTestDb({ seed: true });
  const [first] = await profile.listEmployees(db);
  employeeId = first.id;
  // Make updated_at clearly older than any mutation in the test.
  await db.update(schema.employee).set({ updatedAt: sql`now() - interval '1 day'` });
});

async function updatedAt() {
  const [row] = await db.select({ updatedAt: schema.employee.updatedAt }).from(schema.employee).where(eq(schema.employee.id, employeeId));
  return row.updatedAt.getTime();
}

function form(entries: [string, string][]) {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return fd;
}

const validAssignment = {
  projectId: "new",
  role: "Projectleider",
  startDate: "2026-01-01",
  endDate: "",
  hoursPerWeek: "16",
  engagementType: "uitvoerend",
  activities: "Aansturen",
  result: "",
  skillIds: ["innovatie"],
  onCv: "on",
};

describe("queries", () => {
  it("lists 20 employees with free hours", async () => {
    const list = await profile.listEmployees(db);
    expect(list).toHaveLength(20);
    expect(list.every((e) => typeof e.freeHours === "number")).toBe(true);
  });

  it("loads a full profile", async () => {
    const p = await profile.getProfile(db, employeeId);
    expect(p?.competencyScores).toHaveLength(19);
    expect(p?.skillLevels.length).toBeGreaterThanOrEqual(2);
    expect(p?.assignments[0].project.client).toBeTruthy();
    expect(p?.availability.employeeId).toBe(employeeId);
  });

  it("returns null for an unknown id", async () => {
    expect(await profile.getProfile(db, "00000000-0000-4000-8000-000000000000")).toBeNull();
  });
});

describe("mutations bump updated_at", () => {
  it("on skill level changes", async () => {
    const before = await updatedAt();
    await profile.saveSkillLevel(
      db,
      employeeId,
      skillLevelSchema.parse({ skillId: "innovatie", level: "3", specializations: ["Design thinking"] }),
    );
    expect(await updatedAt()).toBeGreaterThan(before);
  });

  it("on assignment, education and score changes", async () => {
    let before = await updatedAt();
    const p = await profile.getProfile(db, employeeId);
    await profile.deleteAssignment(db, employeeId, p!.assignments[0].id);
    expect(await updatedAt()).toBeGreaterThan(before);

    await db.update(schema.employee).set({ updatedAt: sql`now() - interval '1 day'` });
    before = await updatedAt();
    await profile.saveChild(db, "education", employeeId, null, {
      title: "Rechten",
      institution: "Universiteit",
      startDate: null,
      endDate: null,
      description: null,
    });
    expect(await updatedAt()).toBeGreaterThan(before);
  });
});

describe("assignments", () => {
  it("creates a new project and skill links with one save", async () => {
    const input = assignmentSchema.parse(validAssignment);
    const project = newProjectSchema.parse({ client: "Testklant", anonymousDescription: "Grote verzekeraar" });
    const id = await profile.saveAssignment(db, employeeId, null, input, project);

    const p = await profile.getProfile(db, employeeId);
    const saved = p!.assignments.find((a) => a.id === id)!;
    expect(saved.project.client).toBe("Testklant");
    expect(saved.project.showClientName).toBe(false);
    expect(saved.skills.map((s) => s.skillId)).toEqual(["innovatie"]);
  });

  it("updates free hours when a running assignment is deleted", async () => {
    const input = assignmentSchema.parse({ ...validAssignment, startDate: "2020-01-01" });
    const project = newProjectSchema.parse({ client: "Testklant", showClientName: "on" });
    const id = await profile.saveAssignment(db, employeeId, null, input, project);
    const before = (await profile.getProfile(db, employeeId))!.availability.freeHours;

    await profile.deleteAssignment(db, employeeId, id);
    const after = (await profile.getProfile(db, employeeId))!.availability.freeHours;
    expect(after).toBe(before + 16);
  });

  it("does not update another employee's assignment", async () => {
    const [, other] = await profile.listEmployees(db);
    const otherAssignment = (await profile.getProfile(db, other.id))!.assignments[0];
    const input = assignmentSchema.parse({ ...validAssignment, projectId: otherAssignment.projectId });
    await expect(profile.saveAssignment(db, employeeId, otherAssignment.id, input)).rejects.toThrow(/not found/);
  });
});

describe("competency scores", () => {
  it("removes a score when it is cleared", async () => {
    const input = competencyScoresSchema.parse(
      formDataToObject(form([["scores.leiderschap", ""], ["scores.kennisdeling", "5"], ["assessedBy", "Teamlead"]])),
    );
    await profile.saveCompetencyScores(db, employeeId, input);
    const p = await profile.getProfile(db, employeeId);
    expect(p!.competencyScores.find((c) => c.competencyId === "leiderschap")).toBeUndefined();
    expect(p!.competencyScores.find((c) => c.competencyId === "kennisdeling")?.score).toBe(5);
  });
});

describe("validation", () => {
  it("rejects specializations outside the taxonomy list", () => {
    const result = skillLevelSchema.safeParse({ skillId: "innovatie", level: "2", specializations: ["PMO"] });
    expect(result.success).toBe(false);
  });

  it("rejects the primary team in other teams", () => {
    const result = employeeBasicsSchema.safeParse({
      name: "Test",
      jobLevel: "Director",
      primaryTeam: "ECH",
      otherTeams: ["ECH"],
      availableHoursPerWeek: "36",
    });
    expect(result.success).toBe(false);
  });

  it("requires a note for domain 'overig'", () => {
    expect(domainKnowledgeSchema.safeParse({ domainId: "overig", level: "1", note: "" }).success).toBe(false);
    expect(domainKnowledgeSchema.safeParse({ domainId: "overig", level: "1", note: "Zorg" }).success).toBe(true);
  });

  it("requires an anonymous description when the client name is hidden", () => {
    expect(newProjectSchema.safeParse({ client: "X" }).success).toBe(false);
    expect(newProjectSchema.safeParse({ client: "X", showClientName: "on" }).success).toBe(true);
  });

  it("rejects an end date before the start date", () => {
    expect(assignmentSchema.safeParse({ ...validAssignment, endDate: "2025-01-01" }).success).toBe(false);
  });

  it("gives Dutch error messages", () => {
    const result = employeeBasicsSchema.safeParse({ name: "", jobLevel: "x", primaryTeam: "ECH", availableHoursPerWeek: "36" });
    expect(result.success).toBe(false);
    expect(result.error!.issues.map((i) => i.message).join(" ")).toMatch(/Verplicht veld|Ongeldig/);
  });

  it("turns form data into arrays and nested objects", () => {
    const data = formDataToObject(
      form([
        ["skillIds", "innovatie"],
        ["skillIds", "data-ai-architectuur"],
        ["project.client", "X"],
        ["role", "PL"],
      ]),
      ["skillIds"],
    );
    expect(data).toEqual({ skillIds: ["innovatie", "data-ai-architectuur"], project: { client: "X" }, role: "PL" });
  });
});
