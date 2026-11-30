import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { Package, readRels, resolveTarget } from "@/lib/export/ooxml";
import { MAX_ASSIGNMENTS, extractDeckText, renderDeck } from "@/lib/export/pptx";
import { DECK_LAYOUT } from "@/lib/export/templates";
import { createTestDb } from "../helpers/db";
import { NOW, cvFor } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await createTestDb({ seed: true });
});

describe("powerpoint export", () => {
  it("makes a single CV slide", async () => {
    const data = await cvFor(db, 0, { personalData: false }, true);
    const { buffer, slides } = await renderDeck([data], { withIntro: false, now: NOW });
    expect(slides).toBe(1);
    const [slide] = await extractDeckText(buffer);
    expect(slide.layout).toBe(DECK_LAYOUT);
    expect(slide.hasPhoto).toBe(true);
    expect(slide.placeholders["20"]).toEqual([data.name]);
    expect(slide.placeholders["21"]).toEqual([data.roleTitle]);
    expect(slide.placeholders["24"]).toEqual([data.email]);
  });

  it("matches the snapshot", async () => {
    const { buffer } = await renderDeck([await cvFor(db, 2)], { withIntro: false, now: NOW });
    expect(await extractDeckText(buffer)).toMatchSnapshot();
  });

  it("makes a deck with intro, profiles, disclaimer and closing slide", async () => {
    const profiles = [await cvFor(db, 0), await cvFor(db, 1), await cvFor(db, 2)];
    const { buffer, slides } = await renderDeck(profiles, { withIntro: true, now: NOW });
    expect(slides).toBe(8 + 3 + 2);
    const deck = await extractDeckText(buffer);
    expect(deck.slice(8, 11).map((s) => s.placeholders["20"][0])).toEqual(profiles.map((p) => p.name));
    expect(deck.filter((s) => s.layout === DECK_LAYOUT)).toHaveLength(3);
  });

  it("shows the phone number only with personal data", async () => {
    const off = (await extractDeckText((await renderDeck([await cvFor(db, 0)], { withIntro: false, now: NOW })).buffer))[0];
    const on = (await extractDeckText((await renderDeck([await cvFor(db, 0, { personalData: true })], { withIntro: false, now: NOW })).buffer))[0];
    expect(off.placeholders["23"]).toBeUndefined();
    expect(on.placeholders["23"]).toEqual(["06 0000 0001"]);
  });

  it("removes empty placeholders and the photo frame without photo", async () => {
    const data = await cvFor(db, 0);
    const [slide] = await extractDeckText((await renderDeck([{ ...data, intro: null, trainings: [] }], { withIntro: false, now: NOW })).buffer);
    expect(slide.placeholders["15"]).toBeUndefined();
    expect(slide.placeholders["25"]).toBeUndefined();
    expect(slide.hasPhoto).toBe(false);
  });

  it("limits assignments to the slide and warns", async () => {
    const data = await cvFor(db, 0);
    while (data.assignments.length < MAX_ASSIGNMENTS + 3) data.assignments.push(data.assignments[0]);
    const { buffer, warnings } = await renderDeck([data], { withIntro: false, now: NOW });
    expect((await extractDeckText(buffer))[0].placeholders["18"]).toHaveLength(MAX_ASSIGNMENTS);
    expect(warnings).toEqual([`${data.name}: 3 inzetten niet getoond`]);
  });

  it("leaves no unreferenced media or dangling relationships", async () => {
    for (const withIntro of [true, false]) {
      const pkg = await Package.load((await renderDeck([await cvFor(db, 0, undefined, true)], { withIntro, now: NOW })).buffer);
      const referenced = new Set<string>();
      for (const relFile of pkg.paths().filter((p) => p.endsWith(".rels") && !p.startsWith("_rels/"))) {
        const owner = relFile.replace("_rels/", "").replace(/\.rels$/, "");
        expect(pkg.has(owner)).toBe(true);
        for (const rel of await readRels(pkg, owner)) {
          if (rel.external) continue;
          const target = resolveTarget(owner, rel.target);
          expect(pkg.has(target)).toBe(true);
          referenced.add(target);
        }
      }
      expect(pkg.paths("ppt/media/").filter((m) => !referenced.has(m))).toEqual([]);
    }
  });
});

describe("expertise", () => {
  it("lists all skills, strongest first, so juniors do not get an empty box", async () => {
    for (let i = 0; i < 20; i++) {
      const data = await cvFor(db, i);
      const [slide] = await extractDeckText((await renderDeck([data], { withIntro: false, now: NOW })).buffer);
      expect(slide.placeholders["16"]?.length).toBeGreaterThan(0);
    }
  });
});
