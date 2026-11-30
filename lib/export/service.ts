import { z } from "zod";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { getProfile } from "@/lib/profile";
import { buildCvData, exportFileName, loadPhoto, type CvData } from "./cv-data";
import { renderDeck } from "./pptx";
import { renderWordCv } from "./word";

// Shared by the export routes: parse options, render, log to cv_export.

const flag = z.preprocess((v) => v === "1" || v === "true", z.boolean());
const ids = z.preprocess((v) => (v == null ? [] : Array.isArray(v) ? v : [v]), z.array(z.uuid()));

export const cvExportQuery = z.object({
  formaat: z.enum(["docx", "pptx"]),
  persoonsgegevens: flag,
  inzet: ids.optional(),
});

export const deckExportQuery = z.object({
  medewerker: ids.pipe(z.array(z.uuid()).min(1, "Kies minstens één medewerker")),
  persoonsgegevens: flag,
});

/** Query string to object; repeated keys become arrays. */
export function queryToObject(params: URLSearchParams) {
  const out: Record<string, string | string[]> = {};
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    out[key] = values.length > 1 || key === "inzet" || key === "medewerker" ? values : values[0];
  }
  return out;
}

export type ExportFile = { buffer: Buffer; fileName: string; contentType: string; warnings: string[] };

const CONTENT_TYPES = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

async function loadCvData(db: Db, employeeId: string, personalData: boolean, assignmentIds?: string[]): Promise<CvData | null> {
  const profile = await getProfile(db, employeeId);
  if (!profile) return null;
  return buildCvData(profile, { personalData, assignmentIds }, await loadPhoto(profile.photoPath));
}

export async function exportCv(db: Db, employeeId: string, query: z.output<typeof cvExportQuery>): Promise<ExportFile | null> {
  const data = await loadCvData(db, employeeId, query.persoonsgegevens, query.inzet);
  if (!data) return null;
  const result =
    query.formaat === "docx" ? await renderWordCv(data) : await renderDeck([data], { withIntro: false });
  await db.insert(schema.cvExport).values({
    employeeId,
    format: query.formaat,
    options: { persoonsgegevens: query.persoonsgegevens, inzetten: query.inzet ?? "op_cv" },
  });
  return {
    buffer: result.buffer,
    fileName: exportFileName(data.name, query.formaat),
    contentType: CONTENT_TYPES[query.formaat],
    warnings: result.warnings,
  };
}

export async function exportDeck(db: Db, query: z.output<typeof deckExportQuery>): Promise<ExportFile | null> {
  const profiles: CvData[] = [];
  for (const id of query.medewerker) {
    const data = await loadCvData(db, id, query.persoonsgegevens);
    if (data) profiles.push(data);
  }
  if (!profiles.length) return null;
  const result = await renderDeck(profiles, { withIntro: true });
  await db.insert(schema.cvExport).values(
    query.medewerker.map((employeeId) => ({
      employeeId,
      format: "pptx" as const,
      options: { deck: true, persoonsgegevens: query.persoonsgegevens, medewerkers: query.medewerker.length },
    })),
  );
  return { buffer: result.buffer, fileName: "CV overzicht.pptx", contentType: CONTENT_TYPES.pptx, warnings: result.warnings };
}

export function fileResponse(file: ExportFile) {
  return new Response(new Uint8Array(file.buffer), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${file.fileName.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      "X-Export-Warnings": encodeURIComponent(JSON.stringify(file.warnings)),
      "Cache-Control": "no-store",
    },
  });
}
