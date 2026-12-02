import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import tailwind from "@tailwindcss/postcss";
import { build } from "esbuild";
import postcss from "postcss";
import { createMemoryDb } from "../db/memory";
import type { DemoData } from "../demo/data";
import { DATA_ELEMENT_ID, TEMPLATE_ELEMENT_ID } from "../demo/data";
import { WORD_TEMPLATE_PATH } from "../lib/export/templates";
import { getProfile, listEmployees } from "../lib/profile";
import { getTaxonomyOptions } from "../lib/taxonomy-options";

// Builds the read-only demo as one self-contained HTML file (npm run demo:build).
// Data always comes from the deterministic, fictitious seed in a fresh in-memory database,
// never from the local database.

export const DEMO_OUTPUT = "dist/competentiedatabase-demo.html";

export async function collectDemoData(): Promise<DemoData> {
  const db = await createMemoryDb({ seed: true });
  const employees = await listEmployees(db);
  const profiles: DemoData["profiles"] = {};
  for (const e of employees) {
    const profile = (await getProfile(db, e.id))!;
    profiles[e.id] = { ...profile, updatedAt: profile.updatedAt.toISOString() };
  }
  return { generatedAt: new Date().toISOString(), taxonomy: getTaxonomyOptions(), employees, profiles };
}

async function bundleScript() {
  const result = await build({
    entryPoints: ["demo/main.tsx"],
    bundle: true,
    write: false,
    minify: true,
    format: "iife",
    platform: "browser",
    target: "es2022",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  });
  return result.outputFiles[0].text;
}

async function compileCss() {
  const from = path.resolve("app/globals.css");
  const result = await postcss([tailwind({ base: process.cwd(), optimize: { minify: true } })]).process(readFileSync(from, "utf8"), { from });
  return result.css;
}

/** Keeps embedded text from closing its <script> or <style> element early. */
const escapeScript = (text: string) => text.replace(/<\/(script|style)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");

export async function buildDemoHtml() {
  const [data, script, css] = await Promise.all([collectDemoData(), bundleScript(), compileCss()]);
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  const template = readFileSync(WORD_TEMPLATE_PATH).toString("base64");
  return `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Davinci competentiedatabase (demo)</title>
<style>:root{--font-sans:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}</style>
<style>${escapeScript(css)}</style>
</head>
<body>
<div id="root"></div>
<script id="${DATA_ELEMENT_ID}" type="application/json">${json}</script>
<script id="${TEMPLATE_ELEMENT_ID}" type="text/plain">${template}</script>
<script>${escapeScript(script)}</script>
</body>
</html>
`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const html = await buildDemoHtml();
  mkdirSync(path.dirname(DEMO_OUTPUT), { recursive: true });
  writeFileSync(DEMO_OUTPUT, html);
  console.log(`Wrote ${DEMO_OUTPUT} (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(1)} MB)`);
}
