import { readFile } from "node:fs/promises";
import path from "node:path";
import { formatMonth } from "@/lib/format";
import { PHOTO_DIR, PHOTO_FILE_PATTERN } from "@/lib/photos";
import type { Profile } from "@/lib/profile";
import { taxonomy } from "@/db/taxonomy";

// Selects and formats what goes on a CV. Only data from the database; nothing is added.

export type CvOptions = {
  /** Birth date, city, phone (and email in Word) only when true. */
  personalData: boolean;
  /** Assignments to include; defaults to all with onCv. */
  assignmentIds?: string[];
};

export type CvAssignment = { role: string; client: string; period: string; activities: string; result: string | null };
export type CvEducation = { title: string; institution: string; period: string; description: string | null };
export type CvPhoto = { data: Uint8Array; extension: "jpg" | "png" };

export type CvData = {
  name: string;
  roleTitle: string;
  intro: string | null;
  email: string | null;
  personal: { birthDate: string | null; city: string | null; phone: string | null } | null;
  photo: CvPhoto | null;
  assignments: CvAssignment[];
  education: CvEducation[];
  trainings: { year: number; title: string }[];
  software: string[];
  /** All skills, strongest first, with specializations (slide "Expertise"; decided 2026-11-30, deviates from SPEC §6 "level >= 3"). */
  expertise: string[];
};

const year = (iso: string | null) => (iso ? iso.slice(0, 4) : null);

export function formatAssignmentPeriod(start: string, end: string | null) {
  return `${formatMonth(start)} - ${end ? formatMonth(end) : "Heden"}`;
}

function formatYears(start: string | null, end: string | null) {
  const [from, to] = [year(start), year(end)];
  if (from && to) return from === to ? from : `${from} - ${to}`;
  return from ? `${from} - Heden` : (to ?? "");
}

function formatBirthDate(iso: string | null) {
  if (!iso) return null;
  const [y, m, d] = iso.split("-");
  return `${d}-${m}-${y}`;
}

export function buildCvData(profile: Profile, options: CvOptions, photo: CvPhoto | null = null): CvData {
  const selected = options.assignmentIds
    ? profile.assignments.filter((a) => options.assignmentIds!.includes(a.id))
    : profile.assignments.filter((a) => a.onCv);
  const skillNames = new Map(taxonomy.vakvaardigheden.items.map((s) => [s.id, s.naam]));

  return {
    name: profile.name,
    roleTitle: profile.roleTitle ?? profile.jobLevel,
    intro: profile.intro,
    email: profile.email,
    personal: options.personalData
      ? { birthDate: formatBirthDate(profile.birthDate), city: profile.city, phone: profile.phone }
      : null,
    photo,
    // Newest first.
    assignments: [...selected]
      .sort((a, b) => b.startDate.localeCompare(a.startDate))
      .map((a) => ({
        role: a.role,
        client: a.project.showClientName ? a.project.client : a.project.anonymousDescription!,
        period: formatAssignmentPeriod(a.startDate, a.endDate),
        activities: a.activities,
        result: a.result,
      })),
    education: [...profile.education]
      .sort((a, b) => (b.endDate ?? b.startDate ?? "9999").localeCompare(a.endDate ?? a.startDate ?? "9999"))
      .map((e) => ({
        title: e.title,
        institution: e.institution,
        period: formatYears(e.startDate, e.endDate),
        description: e.description,
      })),
    trainings: [...profile.trainings].sort((a, b) => b.year - a.year).map((t) => ({ year: t.year, title: t.title })),
    software: profile.softwareSkills.map((s) => s.name),
    expertise: [...profile.skillLevels]
      .sort((a, b) => b.level - a.level)
      .map((s) => {
        const name = skillNames.get(s.skillId) ?? s.skillId;
        return s.specializations.length ? `${name} (${s.specializations.join(", ")})` : name;
      }),
  };
}

/** Loads the uploaded photo of an employee, if any. */
export async function loadPhoto(photoPath: string | null): Promise<CvPhoto | null> {
  const file = photoPath?.replace(/^\/foto\//, "");
  // Older WebP uploads are skipped: not reliably supported in Word and PowerPoint.
  if (!file || !PHOTO_FILE_PATTERN.test(file) || file.endsWith(".webp")) return null;
  try {
    const data = await readFile(path.join(PHOTO_DIR, file));
    return { data, extension: file.split(".").pop() as CvPhoto["extension"] };
  } catch {
    return null;
  }
}

export function exportFileName(name: string, extension: string) {
  return `CV ${name}.${extension}`.replace(/[\\/:*?"<>|]/g, "");
}
