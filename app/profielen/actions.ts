"use server";

import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { z } from "zod";
import { db } from "@/db/client";
import * as profile from "@/lib/profile";
import { PHOTO_DIR } from "@/lib/photos";
import {
  assignmentSchema,
  competencyScoresSchema,
  domainKnowledgeSchema,
  educationSchema,
  employeeBasicsSchema,
  fieldErrors,
  formDataToObject,
  newProjectSchema,
  photoSchema,
  skillLevelSchema,
  softwareSkillSchema,
  trainingSchema,
  type FieldErrors,
} from "@/lib/validation";

export type ActionState = { ok: boolean; errors?: FieldErrors; message?: string } | null;

const SAVE_FAILED = "Opslaan mislukt. Controleer de invoer en probeer het opnieuw.";

function profilePath(employeeId: string) {
  return `/profielen/${employeeId}`;
}

function revalidateProfile(employeeId: string) {
  revalidatePath(profilePath(employeeId));
  revalidatePath("/profielen");
  revalidatePath("/zoeken");
}

/** Parses the form, runs the mutation and maps errors to an ActionState. */
async function run<S extends z.ZodType>(
  schema: S,
  data: unknown,
  mutate: (input: z.output<S>) => Promise<unknown>,
): Promise<ActionState> {
  const parsed = schema.safeParse(data);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  try {
    await mutate(parsed.data);
  } catch (err) {
    console.error(err);
    return { ok: false, message: SAVE_FAILED };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Employee
// ---------------------------------------------------------------------------

export async function createEmployeeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  let id = "";
  const state = await run(employeeBasicsSchema, formDataToObject(form, ["otherTeams"]), async (input) => {
    id = await profile.createEmployee(db, input);
  });
  if (!state?.ok) return state;
  revalidatePath("/profielen");
  redirect(profilePath(id));
}

export async function updateBasicsAction(employeeId: string, _prev: ActionState, form: FormData) {
  const state = await run(employeeBasicsSchema, formDataToObject(form, ["otherTeams"]), (input) =>
    profile.updateEmployeeBasics(db, employeeId, input),
  );
  if (state?.ok) revalidateProfile(employeeId);
  return state;
}

export async function deleteEmployeeAction(employeeId: string) {
  await profile.deleteEmployee(db, employeeId);
  revalidatePath("/profielen");
  redirect("/profielen");
}

export async function uploadPhotoAction(employeeId: string, _prev: ActionState, form: FormData) {
  const state = await run(photoSchema, form.get("photo"), async (file) => {
    const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[file.type];
    const fileName = `${employeeId}-${Date.now()}.${ext}`;
    await mkdir(PHOTO_DIR, { recursive: true });
    await writeFile(path.join(PHOTO_DIR, fileName), Buffer.from(await file.arrayBuffer()));
    await profile.setEmployeePhoto(db, employeeId, `/foto/${fileName}`);
  });
  if (state?.errors) state.errors = { photo: Object.values(state.errors).flat() };
  if (state?.ok) revalidateProfile(employeeId);
  return state;
}

export async function removePhotoAction(employeeId: string, photoPath: string | null) {
  await profile.setEmployeePhoto(db, employeeId, null);
  if (photoPath?.startsWith("/foto/")) {
    await unlink(path.join(PHOTO_DIR, path.basename(photoPath))).catch(() => {});
  }
  revalidateProfile(employeeId);
}

// ---------------------------------------------------------------------------
// Competencies, skills, domains
// ---------------------------------------------------------------------------

export async function saveCompetencyScoresAction(employeeId: string, _prev: ActionState, form: FormData) {
  const state = await run(competencyScoresSchema, formDataToObject(form), (input) =>
    profile.saveCompetencyScores(db, employeeId, input),
  );
  if (state?.ok) revalidateProfile(employeeId);
  return state;
}

export async function saveSkillLevelAction(employeeId: string, _prev: ActionState, form: FormData) {
  const state = await run(skillLevelSchema, formDataToObject(form, ["specializations"]), (input) =>
    profile.saveSkillLevel(db, employeeId, input),
  );
  if (state?.ok) revalidateProfile(employeeId);
  return state;
}

export async function deleteSkillLevelAction(employeeId: string, skillId: string) {
  await profile.deleteSkillLevel(db, employeeId, skillId);
  revalidateProfile(employeeId);
}

export async function saveDomainKnowledgeAction(employeeId: string, _prev: ActionState, form: FormData) {
  const state = await run(domainKnowledgeSchema, formDataToObject(form), (input) =>
    profile.saveDomainKnowledge(db, employeeId, input),
  );
  if (state?.ok) revalidateProfile(employeeId);
  return state;
}

export async function deleteDomainKnowledgeAction(employeeId: string, domainId: string) {
  await profile.deleteDomainKnowledge(db, employeeId, domainId);
  revalidateProfile(employeeId);
}

// ---------------------------------------------------------------------------
// Assignments
// ---------------------------------------------------------------------------

export async function saveAssignmentAction(
  employeeId: string,
  assignmentId: string | null,
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const data = formDataToObject(form, ["skillIds"]);
  const parsed = assignmentSchema.safeParse(data);
  const project = data.projectId === "new" ? newProjectSchema.safeParse(data.project ?? {}) : null;

  const errors: FieldErrors = {};
  if (!parsed.success) Object.assign(errors, fieldErrors(parsed.error));
  if (project && !project.success) {
    for (const [key, messages] of Object.entries(fieldErrors(project.error))) errors[`project.${key}`] = messages;
  }
  if (!parsed.success || (project && !project.success)) return { ok: false, errors };

  try {
    await profile.saveAssignment(db, employeeId, assignmentId, parsed.data, project?.data);
  } catch (err) {
    console.error(err);
    return { ok: false, message: SAVE_FAILED };
  }
  revalidateProfile(employeeId);
  return { ok: true };
}

export async function deleteAssignmentAction(employeeId: string, assignmentId: string) {
  await profile.deleteAssignment(db, employeeId, assignmentId);
  revalidateProfile(employeeId);
}

// ---------------------------------------------------------------------------
// Education, trainings, software skills
// ---------------------------------------------------------------------------

const childSchemas = {
  education: educationSchema,
  training: trainingSchema,
  softwareSkill: softwareSkillSchema,
};

export async function saveChildAction(
  kind: profile.ChildKind,
  employeeId: string,
  rowId: string | null,
  _prev: ActionState,
  form: FormData,
) {
  const state = await run(childSchemas[kind], formDataToObject(form), (input) =>
    profile.saveChild(db, kind, employeeId, rowId, input as profile.ChildInput[typeof kind]),
  );
  if (state?.ok) revalidateProfile(employeeId);
  return state;
}

export async function deleteChildAction(kind: profile.ChildKind, employeeId: string, rowId: string) {
  await profile.deleteChild(db, kind, employeeId, rowId);
  revalidateProfile(employeeId);
}
