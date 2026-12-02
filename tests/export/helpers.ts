import type { Db } from "@/db/client";
import { buildCvData, type CvData, type CvOptions } from "@/lib/export/cv-data";
import { solidPng } from "@/lib/export/png";
import { readWordTemplate } from "@/lib/export/templates";
import { getProfile, listEmployees } from "@/lib/profile";

export const NOW = new Date("2026-12-01T09:00:00Z");
export const WORD_TEMPLATE = await readWordTemplate();
export const PHOTO = { data: solidPng(300, 400, 0x80), extension: "png" as const };

export async function cvFor(db: Db, index: number, options: CvOptions = { personalData: false }, photo = false): Promise<CvData> {
  const employees = await listEmployees(db);
  const profile = (await getProfile(db, employees[index].id))!;
  return buildCvData(profile, options, photo ? PHOTO : null);
}

export const PLACEHOLDER_TEXTS = ["Sed ut perspiciatis", "Naam Achternaam", "Rol / titel", "Functie @ Bedrijf", "Datum - Heden", "Universiteit Naarden", "Yellowtail Academy", "Geboortedatum", "Microsoft Office", "Wft Hypotheek"];
