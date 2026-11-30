import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import type {
  assignmentSchema,
  competencyScoresSchema,
  domainKnowledgeSchema,
  educationSchema,
  employeeBasicsSchema,
  newProjectSchema,
  skillLevelSchema,
  softwareSkillSchema,
  trainingSchema,
} from "./validation";

// Profile queries and mutations (F1). Every mutation runs in a transaction and
// bumps employee.updated_at, also when only child rows change.

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

async function touchEmployee(tx: Tx, employeeId: string) {
  const updated = await tx
    .update(schema.employee)
    .set({ updatedAt: sql`now()` })
    .where(eq(schema.employee.id, employeeId))
    .returning({ id: schema.employee.id });
  if (updated.length === 0) throw new Error(`Employee not found: ${employeeId}`);
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export async function listEmployees(db: Db) {
  return db
    .select({
      id: schema.employee.id,
      name: schema.employee.name,
      jobLevel: schema.employee.jobLevel,
      roleTitle: schema.employee.roleTitle,
      primaryTeam: schema.employee.primaryTeam,
      otherTeams: schema.employee.otherTeams,
      freeHours: schema.employeeAvailability.freeHours,
      availableHours: schema.employeeAvailability.availableHours,
    })
    .from(schema.employee)
    .innerJoin(schema.employeeAvailability, eq(schema.employeeAvailability.employeeId, schema.employee.id))
    .orderBy(asc(schema.employee.name));
}

export async function getProfile(db: Db, id: string) {
  const employee = await db.query.employee.findFirst({
    where: eq(schema.employee.id, id),
    with: {
      competencyScores: true,
      skillLevels: { with: { skill: true }, orderBy: [desc(schema.skillLevel.level)] },
      domainKnowledge: { with: { domain: true }, orderBy: [desc(schema.domainKnowledge.level)] },
      assignments: {
        with: { project: { with: { domain: true } }, skills: true },
        orderBy: [desc(schema.assignment.startDate)],
      },
      education: { orderBy: [desc(schema.education.endDate)] },
      trainings: { orderBy: [desc(schema.training.year)] },
      softwareSkills: { orderBy: [asc(schema.softwareSkill.name)] },
    },
  });
  if (!employee) return null;
  const [availability] = await db
    .select()
    .from(schema.employeeAvailability)
    .where(eq(schema.employeeAvailability.employeeId, id));
  return { ...employee, availability };
}

export type Profile = NonNullable<Awaited<ReturnType<typeof getProfile>>>;

export async function listProjects(db: Db) {
  return db.select().from(schema.project).orderBy(asc(schema.project.client));
}

// ---------------------------------------------------------------------------
// Employee
// ---------------------------------------------------------------------------

type Basics = z.output<typeof employeeBasicsSchema>;

export async function createEmployee(db: Db, input: Basics) {
  const [row] = await db.insert(schema.employee).values(input).returning({ id: schema.employee.id });
  return row.id;
}

export async function updateEmployeeBasics(db: Db, id: string, input: Basics) {
  await db.transaction(async (tx) => {
    await tx.update(schema.employee).set(input).where(eq(schema.employee.id, id));
    await touchEmployee(tx, id);
  });
}

export async function setEmployeePhoto(db: Db, id: string, photoPath: string | null) {
  await db.transaction(async (tx) => {
    await tx.update(schema.employee).set({ photoPath }).where(eq(schema.employee.id, id));
    await touchEmployee(tx, id);
  });
}

export async function deleteEmployee(db: Db, id: string) {
  await db.delete(schema.employee).where(eq(schema.employee.id, id));
}

// ---------------------------------------------------------------------------
// Competency scores, skills, domains
// ---------------------------------------------------------------------------

export async function saveCompetencyScores(db: Db, employeeId: string, input: z.output<typeof competencyScoresSchema>) {
  await db.transaction(async (tx) => {
    for (const [competencyId, score] of Object.entries(input.scores)) {
      if (score == null) {
        await tx
          .delete(schema.competencyScore)
          .where(
            and(eq(schema.competencyScore.employeeId, employeeId), eq(schema.competencyScore.competencyId, competencyId)),
          );
        continue;
      }
      const values = { score, assessedBy: input.assessedBy, assessedOn: input.assessedOn };
      await tx
        .insert(schema.competencyScore)
        .values({ employeeId, competencyId, ...values })
        .onConflictDoUpdate({
          target: [schema.competencyScore.employeeId, schema.competencyScore.competencyId],
          set: values,
        });
    }
    await touchEmployee(tx, employeeId);
  });
}

export async function saveSkillLevel(db: Db, employeeId: string, input: z.output<typeof skillLevelSchema>) {
  await db.transaction(async (tx) => {
    const { skillId, ...values } = input;
    await tx
      .insert(schema.skillLevel)
      .values({ employeeId, skillId, ...values })
      .onConflictDoUpdate({ target: [schema.skillLevel.employeeId, schema.skillLevel.skillId], set: values });
    await touchEmployee(tx, employeeId);
  });
}

export async function deleteSkillLevel(db: Db, employeeId: string, skillId: string) {
  await db.transaction(async (tx) => {
    await tx
      .delete(schema.skillLevel)
      .where(and(eq(schema.skillLevel.employeeId, employeeId), eq(schema.skillLevel.skillId, skillId)));
    await touchEmployee(tx, employeeId);
  });
}

export async function saveDomainKnowledge(db: Db, employeeId: string, input: z.output<typeof domainKnowledgeSchema>) {
  await db.transaction(async (tx) => {
    const { domainId, ...values } = input;
    await tx
      .insert(schema.domainKnowledge)
      .values({ employeeId, domainId, ...values })
      .onConflictDoUpdate({
        target: [schema.domainKnowledge.employeeId, schema.domainKnowledge.domainId],
        set: values,
      });
    await touchEmployee(tx, employeeId);
  });
}

export async function deleteDomainKnowledge(db: Db, employeeId: string, domainId: string) {
  await db.transaction(async (tx) => {
    await tx
      .delete(schema.domainKnowledge)
      .where(and(eq(schema.domainKnowledge.employeeId, employeeId), eq(schema.domainKnowledge.domainId, domainId)));
    await touchEmployee(tx, employeeId);
  });
}

// ---------------------------------------------------------------------------
// Assignments (inzetten)
// ---------------------------------------------------------------------------

/** Creates (assignmentId null) or updates an assignment, optionally with a new project. */
export async function saveAssignment(
  db: Db,
  employeeId: string,
  assignmentId: string | null,
  input: z.output<typeof assignmentSchema>,
  newProject?: z.output<typeof newProjectSchema>,
) {
  return db.transaction(async (tx) => {
    let projectId = input.projectId;
    if (projectId === "new") {
      if (!newProject) throw new Error("New project data missing");
      const { note, ...project } = newProject;
      const [row] = await tx
        .insert(schema.project)
        .values({ ...project, domainNote: note })
        .returning({ id: schema.project.id });
      projectId = row.id;
    }

    const { skillIds, ...fields } = input;
    const values = { ...fields, projectId };
    let id = assignmentId;
    if (id) {
      const updated = await tx
        .update(schema.assignment)
        .set(values)
        .where(and(eq(schema.assignment.id, id), eq(schema.assignment.employeeId, employeeId)))
        .returning({ id: schema.assignment.id });
      if (updated.length === 0) throw new Error(`Assignment not found: ${id}`);
      await tx.delete(schema.assignmentSkill).where(eq(schema.assignmentSkill.assignmentId, id));
    } else {
      const [row] = await tx
        .insert(schema.assignment)
        .values({ ...values, employeeId })
        .returning({ id: schema.assignment.id });
      id = row.id;
    }
    if (skillIds.length) {
      await tx.insert(schema.assignmentSkill).values(skillIds.map((skillId) => ({ assignmentId: id!, skillId })));
    }
    await touchEmployee(tx, employeeId);
    return id;
  });
}

export async function deleteAssignment(db: Db, employeeId: string, assignmentId: string) {
  await db.transaction(async (tx) => {
    await tx
      .delete(schema.assignment)
      .where(and(eq(schema.assignment.id, assignmentId), eq(schema.assignment.employeeId, employeeId)));
    await touchEmployee(tx, employeeId);
  });
}

// ---------------------------------------------------------------------------
// Education, trainings, software skills
// ---------------------------------------------------------------------------

type ChildTable = typeof schema.education | typeof schema.training | typeof schema.softwareSkill;

const childTables = {
  education: schema.education,
  training: schema.training,
  softwareSkill: schema.softwareSkill,
} satisfies Record<string, ChildTable>;

export type ChildKind = keyof typeof childTables;

export type ChildInput = {
  education: z.output<typeof educationSchema>;
  training: z.output<typeof trainingSchema>;
  softwareSkill: z.output<typeof softwareSkillSchema>;
};

/** Creates (rowId null) or updates an education, training or software skill row. */
export async function saveChild<K extends ChildKind>(
  db: Db,
  kind: K,
  employeeId: string,
  rowId: string | null,
  input: ChildInput[K],
) {
  const table = childTables[kind] as ChildTable;
  await db.transaction(async (tx) => {
    if (rowId) {
      const updated = await tx
        .update(table)
        .set(input as Partial<typeof table.$inferInsert>)
        .where(and(eq(table.id, rowId), eq(table.employeeId, employeeId)))
        .returning({ id: table.id });
      if (updated.length === 0) throw new Error(`${kind} not found: ${rowId}`);
    } else {
      await tx.insert(table).values({ ...input, employeeId } as typeof table.$inferInsert);
    }
    await touchEmployee(tx, employeeId);
  });
}

export async function deleteChild(db: Db, kind: ChildKind, employeeId: string, rowId: string) {
  const table = childTables[kind] as ChildTable;
  await db.transaction(async (tx) => {
    await tx.delete(table).where(and(eq(table.id, rowId), eq(table.employeeId, employeeId)));
    await touchEmployee(tx, employeeId);
  });
}
