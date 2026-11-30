import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { cvExportQuery, deckExportQuery, exportCv, exportDeck, fileResponse, queryToObject } from "@/lib/export/service";
import { listEmployees } from "@/lib/profile";
import { createTestDb } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await createTestDb({ seed: true });
});

const parse = <T>(schema: { parse: (v: unknown) => T }, query: string) => schema.parse(queryToObject(new URLSearchParams(query)));

describe("export service", () => {
  it("parses options from the query string", () => {
    const id = "3a16e13d-5acc-4719-b2d1-1e4b3fa5d248";
    expect(parse(cvExportQuery, `formaat=docx&inzet=${id}`)).toEqual({ formaat: "docx", persoonsgegevens: false, inzet: [id] });
    expect(parse(cvExportQuery, "formaat=pptx&persoonsgegevens=1")).toEqual({ formaat: "pptx", persoonsgegevens: true });
    expect(() => parse(cvExportQuery, "formaat=pdf")).toThrow();
    expect(() => parse(deckExportQuery, "")).toThrow();
  });

  it("exports a CV and logs it", async () => {
    const [employee] = await listEmployees(db);
    const file = await exportCv(db, employee.id, { formaat: "docx", persoonsgegevens: false });
    expect(file?.fileName).toBe(`CV ${employee.name}.docx`);
    const logs = await db.select().from(schema.cvExport);
    expect(logs.at(-1)).toMatchObject({ employeeId: employee.id, format: "docx", options: { persoonsgegevens: false } });

    const response = fileResponse(file!);
    expect(response.headers.get("Content-Disposition")).toContain(encodeURIComponent(`CV ${employee.name}.docx`));
  });

  it("returns null for an unknown employee", async () => {
    expect(await exportCv(db, "00000000-0000-4000-8000-000000000000", { formaat: "docx", persoonsgegevens: false })).toBeNull();
  });

  it("exports a deck and logs one row per employee", async () => {
    const employees = (await listEmployees(db)).slice(0, 3);
    const before = await db.$count(schema.cvExport);
    const file = await exportDeck(db, { medewerker: employees.map((e) => e.id), persoonsgegevens: false });
    expect(file?.fileName).toBe("CV overzicht.pptx");
    expect(await db.$count(schema.cvExport)).toBe(before + 3);
  });
});
