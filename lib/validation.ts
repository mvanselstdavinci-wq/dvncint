import { z } from "zod";
import * as schema from "@/db/schema";
import { OTHER_DOMAIN_ID, specializationsSchema, taxonomy } from "@/db/taxonomy";

// Zod schemas for the profile forms (F1). Error messages are Dutch (UI language).
z.config(z.locales.nl());

const competencyIds = taxonomy.functiehuis.items.map((i) => i.id);
const skillIds = taxonomy.vakvaardigheden.items.map((i) => i.id);
const domainIds = taxonomy.domeinkennis.items.map((i) => i.id);

const emptyToNull = (v: unknown) => (v == null || (typeof v === "string" && v.trim() === "") ? null : v);

const requiredText = z.string().trim().min(1, "Verplicht veld");
const optionalText = z.preprocess(emptyToNull, z.string().trim().nullable());
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ongeldige datum");
const optionalDate = z.preprocess(emptyToNull, isoDate.nullable());
const hours = z.coerce.number("Vul een getal in").min(0).max(60).multipleOf(0.5, "Alleen hele of halve uren");
const optionalHours = z.preprocess(emptyToNull, hours.nullable());
const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());
const level = (max: number) => z.coerce.number().int().min(1).max(max);
const id = z.uuid();

export const employeeBasicsSchema = z
  .object({
    name: requiredText,
    jobLevel: z.enum(schema.jobLevel.enumValues),
    roleTitle: optionalText,
    primaryTeam: z.enum(schema.team.enumValues),
    otherTeams: z.array(z.enum(schema.team.enumValues)).default([]),
    intro: z.preprocess(emptyToNull, z.string().trim().max(600, "Maximaal 600 tekens").nullable()),
    email: z.preprocess(emptyToNull, z.email("Ongeldig e-mailadres").nullable()),
    phone: optionalText,
    city: optionalText,
    birthDate: optionalDate,
    availableHoursPerWeek: hours,
  })
  .refine((v) => !v.otherTeams.includes(v.primaryTeam), {
    path: ["otherTeams"],
    message: "Het primaire team hoort niet bij de overige teams",
  });

export const competencyScoresSchema = z.object({
  assessedBy: optionalText,
  assessedOn: optionalDate,
  scores: z.record(z.enum(competencyIds), z.preprocess(emptyToNull, level(5).nullable())),
});

export const skillLevelSchema = z
  .object({
    skillId: z.enum(skillIds),
    level: level(4),
    specializations: z.array(z.string()).default([]),
    validatedBy: optionalText,
    validatedOn: optionalDate,
  })
  .superRefine((v, ctx) => {
    const result = specializationsSchema(v.skillId).safeParse(v.specializations);
    if (!result.success) {
      ctx.addIssue({ code: "custom", path: ["specializations"], message: "Kies specialisaties uit de lijst" });
    }
  });

const otherDomainNote = <T extends { domainId: string | null; note: string | null }>(v: T) =>
  v.domainId !== OTHER_DOMAIN_ID || !!v.note;
const noteMessage = { path: ["note"], message: "Geef een toelichting bij domein Overig" };

export const domainKnowledgeSchema = z
  .object({ domainId: z.enum(domainIds), level: level(3), note: optionalText })
  .refine(otherDomainNote, noteMessage);

export const newProjectSchema = z
  .object({
    client: requiredText,
    showClientName: checkbox,
    anonymousDescription: optionalText,
    domainId: z.preprocess(emptyToNull, z.enum(domainIds).nullable()),
    note: optionalText,
    description: optionalText,
  })
  .refine((v) => v.showClientName || !!v.anonymousDescription, {
    path: ["anonymousDescription"],
    message: "Verplicht als de klantnaam niet op het CV mag",
  })
  .refine(otherDomainNote, noteMessage);

export const assignmentSchema = z
  .object({
    projectId: z.union([id, z.literal("new")], "Kies een project"),
    role: requiredText,
    startDate: isoDate,
    endDate: optionalDate,
    hoursPerWeek: optionalHours,
    engagementType: z.enum(schema.engagementType.enumValues),
    activities: requiredText,
    result: optionalText,
    skillIds: z.array(z.enum(skillIds)).default([]),
    onCv: checkbox,
  })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, {
    path: ["endDate"],
    message: "Einddatum ligt vóór de startdatum",
  });

export const educationSchema = z
  .object({
    title: requiredText,
    institution: requiredText,
    startDate: optionalDate,
    endDate: optionalDate,
    description: optionalText,
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    path: ["endDate"],
    message: "Einddatum ligt vóór de startdatum",
  });

export const trainingSchema = z.object({
  title: requiredText,
  year: z.coerce.number().int().min(1950).max(2100),
  type: z.preprocess(emptyToNull, z.enum(schema.trainingType.enumValues).nullable()),
});

export const softwareSkillSchema = z.object({ name: requiredText });

// JPG and PNG only: WebP is not reliably supported in Word and PowerPoint.
export const PHOTO_TYPES = ["image/jpeg", "image/png"] as const;
export const photoSchema = z
  .instanceof(File, { message: "Kies een bestand" })
  .refine((f) => f.size > 0, "Kies een bestand")
  .refine((f) => f.size <= 2 * 1024 * 1024, "Maximaal 2 MB")
  .refine((f) => (PHOTO_TYPES as readonly string[]).includes(f.type), "Alleen JPG of PNG");

/** Converts FormData to a plain object; keys in arrayKeys always become arrays. Prefixed keys become nested objects. */
export function formDataToObject(form: FormData, arrayKeys: string[] = []) {
  const out: Record<string, unknown> = {};
  for (const key of new Set(form.keys())) {
    if (key.startsWith("$ACTION")) continue;
    const value = arrayKeys.includes(key) ? form.getAll(key) : form.get(key);
    const dot = key.indexOf(".");
    if (dot === -1) {
      out[key] = value;
    } else {
      const group = key.slice(0, dot);
      out[group] = { ...(out[group] as object), [key.slice(dot + 1)]: value };
    }
  }
  return out;
}

export type FieldErrors = Record<string, string[]>;

export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    (out[key] ??= []).push(issue.message);
  }
  return out;
}
