import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { buildSeedData } from "@/db/seed";
import { NS, Package, elements } from "@/lib/export/ooxml";
import { MAX_SOFTWARE, extractWordText, renderWordCv } from "@/lib/export/word";
import { createTestDb } from "../helpers/db";
import { NOW, PLACEHOLDER_TEXTS, WORD_TEMPLATE, cvFor } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await createTestDb({ seed: true });
});

const allText = async (buffer: Uint8Array) => (await extractWordText(buffer)).flatMap((s) => s.texts).join("\n");

describe("word export", () => {
  it("fills the template without leaving placeholder text", async () => {
    const data = await cvFor(db, 0);
    const { buffer, pages } = await renderWordCv(data, { now: NOW, template: WORD_TEMPLATE });
    const text = await allText(buffer);
    for (const placeholder of PLACEHOLDER_TEXTS) expect(text).not.toContain(placeholder);
    expect(text).toContain(data.name);
    expect(text).toContain(data.roleTitle);
    expect(pages).toBe(2);
  });

  it("matches the snapshot", async () => {
    const { buffer } = await renderWordCv(await cvFor(db, 0, { personalData: true }), { now: NOW, template: WORD_TEMPLATE });
    expect(await extractWordText(buffer)).toMatchSnapshot();
  });

  it("keeps the competencies block as in the template", async () => {
    const text = await allText((await renderWordCv(await cvFor(db, 1), { now: NOW, template: WORD_TEMPLATE })).buffer);
    for (const value of ["Effectief", "Ondernemend", "Verbindend", "Innovatief", "Duurzaam", "Competenties"]) {
      expect(text).toContain(value);
    }
  });

  it("shows the anonymous description for hidden clients", async () => {
    const hidden = buildSeedData().projects.filter((p) => !p.showClientName);
    let checked = 0;
    for (let i = 0; i < 20; i++) {
      const text = await allText((await renderWordCv(await cvFor(db, i), { now: NOW, template: WORD_TEMPLATE })).buffer);
      for (const project of hidden) {
        expect(text).not.toContain(project.client);
        if (text.includes(`@ ${project.anonymousDescription}`)) checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("leaves out personal data unless asked", async () => {
    const off = await cvFor(db, 0);
    const on = await cvFor(db, 0, { personalData: true });
    const offText = await allText((await renderWordCv(off, { now: NOW, template: WORD_TEMPLATE })).buffer);
    const onText = await allText((await renderWordCv(on, { now: NOW, template: WORD_TEMPLATE })).buffer);
    expect(offText).not.toContain("Persoonlijke gegevens");
    expect(offText).not.toContain(on.personal!.phone!);
    expect(offText).not.toContain(on.personal!.city!);
    expect(onText).toContain("Persoonlijke gegevens");
    expect(onText).toContain(on.personal!.phone!);
    expect(onText).toContain(on.personal!.birthDate!);
  });

  it("repeats page 2 for extra assignments and education", async () => {
    const data = await cvFor(db, 0);
    const existing = data.assignments.length;
    while (data.assignments.length < 8) data.assignments.push({ ...data.assignments[0], role: `Rol ${data.assignments.length + 1}` });
    while (data.education.length < 3) data.education.push({ ...data.education[0], title: `Opleiding ${data.education.length + 1}` });
    const { buffer, pages, warnings } = await renderWordCv(data, { now: NOW, template: WORD_TEMPLATE });
    expect(pages).toBe(4);
    expect(warnings).toEqual([]);
    const text = await allText(buffer);
    for (let i = existing + 1; i <= 8; i++) expect(text).toContain(`Rol ${i} @`);
    expect(text).toContain("Opleiding 3 @");

    const doc = await (await Package.load(buffer)).xml("word/document.xml");
    const ids = elements(doc, NS.wp, "docPr").map((d) => d.getAttribute("id"));
    expect(new Set(ids).size).toBe(ids.length);
    const breaks = elements(doc, NS.w, "br").filter((b) => b.getAttributeNS(NS.w, "type") === "page");
    expect(breaks).toHaveLength(3);
  });

  it("shows only selected assignments, newest first", async () => {
    const data = await cvFor(db, 0);
    const { buffer } = await renderWordCv({ ...data, assignments: data.assignments.slice(0, 1) }, { now: NOW, template: WORD_TEMPLATE });
    const shapes = await extractWordText(buffer);
    expect(shapes.filter((s) => s.texts.length === 3 && s.texts[1].includes(" @ "))).toHaveLength(1 + data.education.length);
  });

  it("warns when software skills do not fit", async () => {
    const data = await cvFor(db, 0);
    data.software = Array.from({ length: MAX_SOFTWARE + 2 }, (_, i) => `Tool ${i}`);
    expect((await renderWordCv(data, { now: NOW, template: WORD_TEMPLATE })).warnings).toEqual(["2 software skills niet getoond"]);
  });

  it("replaces or removes the photo", async () => {
    const withPhoto = await Package.load((await renderWordCv(await cvFor(db, 0, undefined, true), { now: NOW, template: WORD_TEMPLATE })).buffer);
    expect(withPhoto.has("word/media/cv-photo.png")).toBe(true);
    const without = await (await Package.load((await renderWordCv(await cvFor(db, 0), { now: NOW, template: WORD_TEMPLATE })).buffer)).xml("word/document.xml");
    expect(elements(without, "http://schemas.openxmlformats.org/drawingml/2006/picture", "pic")).toHaveLength(0);
  });

  it("is a regular document, not a template", async () => {
    const pkg = await Package.load((await renderWordCv(await cvFor(db, 0), { now: NOW, template: WORD_TEMPLATE })).buffer);
    const ct = await pkg.text("[Content_Types].xml");
    expect(ct).toContain("wordprocessingml.document.main+xml");
    expect(ct).not.toContain("template.main+xml");
  });
});
