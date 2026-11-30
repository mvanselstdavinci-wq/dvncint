import { and, eq, gte, isNull, lte, or, relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  pgView,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

// Schema follows SPEC.md chapter 4. Table and column names are English; the
// Dutch SPEC name is noted where it differs.

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const jobLevel = pgEnum("job_level", [
  "Junior Consultant",
  "Senior Consultant",
  "Managing Consultant",
  "Principal Consultant",
  "Director",
  "Extern",
]);

// Same spelling as domeinkennis.items[].teams in data/taxonomie.json.
export const team = pgEnum("team", ["ECH", "Hypotheken", "KNB Beheer", "KNB Projecten", "Discovery"]);

export const engagementType = pgEnum("engagement_type", ["uitvoerend", "adviserend"]);
export const trainingType = pgEnum("training_type", ["certificering", "cursus"]);
export const exportFormat = pgEnum("export_format", ["docx", "pdf", "pptx"]);

// ---------------------------------------------------------------------------
// Taxonomy lookup tables, filled from data/taxonomie.json by db/sync-taxonomy.ts.
// The primary key is the taxonomy id itself.
// ---------------------------------------------------------------------------

export const taxonomyCompetency = pgTable("taxonomy_competency", {
  id: text().primaryKey(),
  name: text().notNull(),
  sortOrder: integer().notNull(),
});

export const taxonomySkill = pgTable("taxonomy_skill", {
  id: text().primaryKey(),
  name: text().notNull(),
  sortOrder: integer().notNull(),
});

export const taxonomyDomain = pgTable("taxonomy_domain", {
  id: text().primaryKey(),
  name: text().notNull(),
  sortOrder: integer().notNull(),
});

// ---------------------------------------------------------------------------
// Employee (medewerker)
// ---------------------------------------------------------------------------

const hours = () => numeric({ precision: 4, scale: 1, mode: "number" });

export const employee = pgTable(
  "employee",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    jobLevel: jobLevel().notNull(),
    roleTitle: text(),
    primaryTeam: team().notNull(),
    // Must not contain primaryTeam; enforced in app validation.
    otherTeams: team().array().notNull().default(sql`'{}'`),
    intro: text(),
    // Path or URL to the photo file, not the file itself.
    photoPath: text(),
    email: text(),
    phone: text(),
    city: text(),
    birthDate: date({ mode: "string" }),
    availableHoursPerWeek: hours().notNull(),
    // Also bumped by the profile service when child rows change.
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("employee_intro_length", sql`char_length(${t.intro}) <= 600`),
    check("employee_available_hours_range", sql`${t.availableHoursPerWeek} between 0 and 60`),
    index("employee_primary_team_idx").on(t.primaryTeam),
    index("employee_job_level_idx").on(t.jobLevel),
    index("employee_other_teams_idx").using("gin", t.otherTeams),
  ],
);

// ---------------------------------------------------------------------------
// Competency score (competentie_score): functiehuis, assessed by team lead
// ---------------------------------------------------------------------------

export const competencyScore = pgTable(
  "competency_score",
  {
    employeeId: uuid()
      .notNull()
      .references(() => employee.id, { onDelete: "cascade" }),
    competencyId: text()
      .notNull()
      .references(() => taxonomyCompetency.id, { onDelete: "restrict" }),
    score: smallint().notNull(),
    assessedBy: text(),
    assessedOn: date({ mode: "string" }),
  },
  (t) => [
    primaryKey({ columns: [t.employeeId, t.competencyId] }),
    check("competency_score_range", sql`${t.score} between 1 and 5`),
  ],
);

// ---------------------------------------------------------------------------
// Skill level (vaardigheid_niveau): vakvaardigheden, validated by coach
// ---------------------------------------------------------------------------

export const skillLevel = pgTable(
  "skill_level",
  {
    employeeId: uuid()
      .notNull()
      .references(() => employee.id, { onDelete: "cascade" }),
    skillId: text()
      .notNull()
      .references(() => taxonomySkill.id, { onDelete: "restrict" }),
    level: smallint().notNull(),
    // Values from the skill's specialisaties list; enforced in app validation.
    specializations: text().array().notNull().default(sql`'{}'`),
    validatedBy: text(),
    validatedOn: date({ mode: "string" }),
  },
  (t) => [
    primaryKey({ columns: [t.employeeId, t.skillId] }),
    check("skill_level_range", sql`${t.level} between 1 and 4`),
    index("skill_level_skill_level_idx").on(t.skillId, t.level),
  ],
);

// ---------------------------------------------------------------------------
// Domain knowledge (domeinkennis)
// ---------------------------------------------------------------------------

export const domainKnowledge = pgTable(
  "domain_knowledge",
  {
    employeeId: uuid()
      .notNull()
      .references(() => employee.id, { onDelete: "cascade" }),
    domainId: text()
      .notNull()
      .references(() => taxonomyDomain.id, { onDelete: "restrict" }),
    level: smallint().notNull(),
    // Required for domain 'overig' ("toelichting" in the taxonomy).
    note: text(),
  },
  (t) => [
    primaryKey({ columns: [t.employeeId, t.domainId] }),
    check("domain_knowledge_range", sql`${t.level} between 1 and 3`),
    check("domain_knowledge_other_note", sql`${t.domainId} <> 'overig' or ${t.note} is not null`),
    index("domain_knowledge_domain_level_idx").on(t.domainId, t.level),
  ],
);

// ---------------------------------------------------------------------------
// Project, shared between employees
// ---------------------------------------------------------------------------

export const project = pgTable(
  "project",
  {
    id: uuid().primaryKey().defaultRandom(),
    // Real client name, internal only.
    client: text().notNull(),
    showClientName: boolean().notNull().default(false),
    // Shown on a CV instead of the client name when showClientName is false.
    anonymousDescription: text(),
    domainId: text().references(() => taxonomyDomain.id, { onDelete: "restrict" }),
    // Required for domain 'overig'.
    domainNote: text(),
    description: text(),
  },
  (t) => [
    check("project_anonymous_description", sql`${t.showClientName} or ${t.anonymousDescription} is not null`),
    check("project_other_domain_note", sql`${t.domainId} is distinct from 'overig' or ${t.domainNote} is not null`),
  ],
);

// ---------------------------------------------------------------------------
// Assignment (inzet): an employee on a project
// ---------------------------------------------------------------------------

export const assignment = pgTable(
  "assignment",
  {
    id: uuid().primaryKey().defaultRandom(),
    employeeId: uuid()
      .notNull()
      .references(() => employee.id, { onDelete: "cascade" }),
    projectId: uuid()
      .notNull()
      .references(() => project.id, { onDelete: "restrict" }),
    role: text().notNull(),
    startDate: date({ mode: "string" }).notNull(),
    // Null means "present".
    endDate: date({ mode: "string" }),
    hoursPerWeek: hours(),
    engagementType: engagementType().notNull(),
    activities: text().notNull(),
    result: text(),
    onCv: boolean().notNull().default(true),
  },
  (t) => [
    check("assignment_dates", sql`${t.endDate} is null or ${t.endDate} >= ${t.startDate}`),
    check("assignment_hours", sql`${t.hoursPerWeek} >= 0`),
    index("assignment_employee_end_idx").on(t.employeeId, t.endDate),
    index("assignment_project_idx").on(t.projectId),
  ],
);

// Skills used in an assignment (inzet.vaardigheden).
export const assignmentSkill = pgTable(
  "assignment_skill",
  {
    assignmentId: uuid()
      .notNull()
      .references(() => assignment.id, { onDelete: "cascade" }),
    skillId: text()
      .notNull()
      .references(() => taxonomySkill.id, { onDelete: "restrict" }),
  },
  (t) => [primaryKey({ columns: [t.assignmentId, t.skillId] })],
);

// ---------------------------------------------------------------------------
// Education (opleiding), training, software skills
// ---------------------------------------------------------------------------

export const education = pgTable(
  "education",
  {
    id: uuid().primaryKey().defaultRandom(),
    employeeId: uuid()
      .notNull()
      .references(() => employee.id, { onDelete: "cascade" }),
    title: text().notNull(),
    institution: text().notNull(),
    startDate: date({ mode: "string" }),
    endDate: date({ mode: "string" }),
    description: text(),
  },
  (t) => [
    check("education_dates", sql`${t.endDate} is null or ${t.startDate} is null or ${t.endDate} >= ${t.startDate}`),
    index("education_employee_idx").on(t.employeeId),
  ],
);

export const training = pgTable(
  "training",
  {
    id: uuid().primaryKey().defaultRandom(),
    employeeId: uuid()
      .notNull()
      .references(() => employee.id, { onDelete: "cascade" }),
    title: text().notNull(),
    year: smallint().notNull(),
    type: trainingType(),
  },
  (t) => [
    check("training_year_range", sql`${t.year} between 1950 and 2100`),
    index("training_employee_idx").on(t.employeeId),
  ],
);

export const softwareSkill = pgTable(
  "software_skill",
  {
    id: uuid().primaryKey().defaultRandom(),
    employeeId: uuid()
      .notNull()
      .references(() => employee.id, { onDelete: "cascade" }),
    name: text().notNull(),
  },
  (t) => [unique("software_skill_employee_name").on(t.employeeId, t.name)],
);

// ---------------------------------------------------------------------------
// CV export log
// ---------------------------------------------------------------------------

export const cvExport = pgTable(
  "cv_export",
  {
    id: uuid().primaryKey().defaultRandom(),
    // Kept when the employee is deleted.
    employeeId: uuid().references(() => employee.id, { onDelete: "set null" }),
    format: exportFormat().notNull(),
    options: jsonb().notNull().default({}),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("cv_export_employee_idx").on(t.employeeId)],
);

// ---------------------------------------------------------------------------
// Derived: occupied and free hours per employee.
// Counts assignments that have started and have no end date or end today or later.
// ---------------------------------------------------------------------------

export const employeeAvailability = pgView("employee_availability").as((qb) =>
  qb
    .select({
      employeeId: sql<string>`${employee.id}`.as("employee_id"),
      availableHours: sql<number>`${employee.availableHoursPerWeek}::float8`.as("available_hours"),
      occupiedHours: sql<number>`coalesce(sum(${assignment.hoursPerWeek}), 0)::float8`.as("occupied_hours"),
      freeHours:
        sql<number>`(${employee.availableHoursPerWeek} - coalesce(sum(${assignment.hoursPerWeek}), 0))::float8`.as(
          "free_hours",
        ),
    })
    .from(employee)
    .leftJoin(
      assignment,
      and(
        eq(assignment.employeeId, employee.id),
        lte(assignment.startDate, sql`current_date`),
        or(isNull(assignment.endDate), gte(assignment.endDate, sql`current_date`)),
      ),
    )
    .groupBy(employee.id),
);

// ---------------------------------------------------------------------------
// Relations (for db.query)
// ---------------------------------------------------------------------------

export const employeeRelations = relations(employee, ({ many }) => ({
  competencyScores: many(competencyScore),
  skillLevels: many(skillLevel),
  domainKnowledge: many(domainKnowledge),
  assignments: many(assignment),
  education: many(education),
  trainings: many(training),
  softwareSkills: many(softwareSkill),
  cvExports: many(cvExport),
}));

export const competencyScoreRelations = relations(competencyScore, ({ one }) => ({
  employee: one(employee, { fields: [competencyScore.employeeId], references: [employee.id] }),
  competency: one(taxonomyCompetency, {
    fields: [competencyScore.competencyId],
    references: [taxonomyCompetency.id],
  }),
}));

export const skillLevelRelations = relations(skillLevel, ({ one }) => ({
  employee: one(employee, { fields: [skillLevel.employeeId], references: [employee.id] }),
  skill: one(taxonomySkill, { fields: [skillLevel.skillId], references: [taxonomySkill.id] }),
}));

export const domainKnowledgeRelations = relations(domainKnowledge, ({ one }) => ({
  employee: one(employee, { fields: [domainKnowledge.employeeId], references: [employee.id] }),
  domain: one(taxonomyDomain, { fields: [domainKnowledge.domainId], references: [taxonomyDomain.id] }),
}));

export const projectRelations = relations(project, ({ one, many }) => ({
  domain: one(taxonomyDomain, { fields: [project.domainId], references: [taxonomyDomain.id] }),
  assignments: many(assignment),
}));

export const assignmentRelations = relations(assignment, ({ one, many }) => ({
  employee: one(employee, { fields: [assignment.employeeId], references: [employee.id] }),
  project: one(project, { fields: [assignment.projectId], references: [project.id] }),
  skills: many(assignmentSkill),
}));

export const assignmentSkillRelations = relations(assignmentSkill, ({ one }) => ({
  assignment: one(assignment, { fields: [assignmentSkill.assignmentId], references: [assignment.id] }),
  skill: one(taxonomySkill, { fields: [assignmentSkill.skillId], references: [taxonomySkill.id] }),
}));

export const educationRelations = relations(education, ({ one }) => ({
  employee: one(employee, { fields: [education.employeeId], references: [employee.id] }),
}));

export const trainingRelations = relations(training, ({ one }) => ({
  employee: one(employee, { fields: [training.employeeId], references: [employee.id] }),
}));

export const softwareSkillRelations = relations(softwareSkill, ({ one }) => ({
  employee: one(employee, { fields: [softwareSkill.employeeId], references: [employee.id] }),
}));

export const cvExportRelations = relations(cvExport, ({ one }) => ({
  employee: one(employee, { fields: [cvExport.employeeId], references: [employee.id] }),
}));
