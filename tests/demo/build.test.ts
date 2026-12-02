import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { DATA_ELEMENT_ID, TEMPLATE_ELEMENT_ID, type DemoData } from "@/demo/data";
import { buildCvData } from "@/lib/export/cv-data";
import type { Profile } from "@/lib/profile";
import { getProfile } from "@/lib/profile";
import { buildDemoHtml } from "@/scripts/build-demo";
import { createTestDb } from "../helpers/db";
import { WORD_TEMPLATE } from "../export/helpers";

let html: string;
let data: DemoData;
let db: Db;
beforeAll(async () => {
  [html, db] = await Promise.all([buildDemoHtml(), createTestDb({ seed: true })]);
  const json = html.match(new RegExp(`<script id="${DATA_ELEMENT_ID}" type="application/json">(.*?)</script>`, "s"))![1];
  data = JSON.parse(json);
}, 120_000);

describe("demo build", () => {
  it("embeds the 20 fictitious colleagues from the seed", () => {
    expect(data.employees).toHaveLength(20);
    expect(Object.keys(data.profiles)).toHaveLength(20);
    expect(data.taxonomy.skills.length).toBeGreaterThan(0);
  });

  it("embeds the Word template unchanged", () => {
    const base64 = html.match(new RegExp(`<script id="${TEMPLATE_ELEMENT_ID}" type="text/plain">(.*?)</script>`, "s"))![1];
    expect(Buffer.from(base64, "base64").equals(Buffer.from(WORD_TEMPLATE))).toBe(true);
  });

  it("is self-contained", () => {
    expect(html).not.toMatch(/<script[^>]+src=/);
    expect(html).not.toMatch(/<link[^>]+href=/);
    expect(html).not.toMatch(/url\(\s*["']?\//);
  });

  it("gives the same CV data as the app", async () => {
    for (const id of Object.keys(data.profiles)) {
      const profile = (await getProfile(db, id))!;
      const options = { personalData: true };
      expect(buildCvData(data.profiles[id] as unknown as Profile, options)).toEqual(buildCvData(profile, options));
    }
  });
});
