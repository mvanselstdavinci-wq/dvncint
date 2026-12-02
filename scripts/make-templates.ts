import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Element } from "@xmldom/xmldom";
import {
  NS,
  Package,
  elements,
  firstChild,
  imageSize,
  readRels,
  relsPath,
  remove,
  resolveTarget,
} from "../lib/export/ooxml";
import { solidPng } from "../lib/export/png";
import { DECK_LAYOUT, WORD_TEMPLATE_PATH, DECK_TEMPLATE_PATH } from "../lib/export/templates";

// Builds the committed templates from the original files in the project root (kept out of git).
// The format is not changed; only placeholder content and personal data are removed:
// - Word: the placeholder photo (a real person) becomes a neutral gray image; author metadata is cleared.
// - PowerPoint: only intro slides, one empty CV slide, the disclaimer and the closing slide are kept.
//
// Usage: npx tsx scripts/make-templates.ts

const ORIGINAL_WORD = "Davinci template CV - Versie 1.0.dotx";
const ORIGINAL_DECK = "20250412 TEMPLATE CV - Davinci v2.pptx";

// Slide numbers (1-based, original order) that are kept. The CV slide is emptied.
const INTRO_SLIDES = [1, 2, 3, 4, 5, 6, 7, 8];
const CV_SLIDE = 19;
const OUTRO_SLIDES = [44, 45];
const PERSON_SLIDES = Array.from({ length: 43 - 9 + 1 }, (_, i) => 9 + i);

const NEUTRAL_AUTHOR = "Davinci Conclusion";

async function neutralizeCoreProps(pkg: Package) {
  const doc = await pkg.xml("docProps/core.xml");
  for (const name of ["creator", "lastModifiedBy"]) {
    for (const el of [
      ...elements(doc, "http://purl.org/dc/elements/1.1/", name),
      ...elements(doc, "http://schemas.openxmlformats.org/package/2006/metadata/core-properties", name),
    ]) {
      el.textContent = NEUTRAL_AUTHOR;
    }
  }
  pkg.setXml("docProps/core.xml", doc);
}

/** Removes parts and every relationship and content-type override that points to them. */
async function removeParts(pkg: Package, paths: Set<string>) {
  for (const relFile of pkg.paths().filter((p) => p.endsWith(".rels"))) {
    const owner = relFile.replace("_rels/", "").replace(/\.rels$/, "");
    const doc = await pkg.xml(relFile);
    let changed = false;
    for (const rel of elements(doc, NS.rels, "Relationship")) {
      if (rel.getAttribute("TargetMode") === "External") continue;
      const base = relFile.startsWith("_rels/") ? "" : owner;
      const target = base ? resolveTarget(base, rel.getAttribute("Target")!) : rel.getAttribute("Target")!.replace(/^\//, "");
      if (paths.has(target)) {
        remove(rel);
        changed = true;
      }
    }
    if (changed) pkg.setXml(relFile, doc);
  }
  const ct = await pkg.xml("[Content_Types].xml");
  for (const o of elements(ct, NS.ct, "Override")) {
    if (paths.has(o.getAttribute("PartName")!.replace(/^\//, ""))) remove(o);
  }
  pkg.setXml("[Content_Types].xml", ct);
  for (const p of paths) {
    pkg.remove(p);
    pkg.remove(relsPath(p));
  }
}

async function ensurePngContentType(pkg: Package) {
  const ct = await pkg.xml("[Content_Types].xml");
  if (!elements(ct, NS.ct, "Default").some((d) => d.getAttribute("Extension") === "png")) {
    const def = ct.createElementNS(NS.ct, "Default");
    def.setAttribute("Extension", "png");
    def.setAttribute("ContentType", "image/png");
    ct.documentElement!.insertBefore(def, ct.documentElement!.firstChild);
    pkg.setXml("[Content_Types].xml", ct);
  }
}

/** Replaces the image behind a relationship with a neutral gray PNG of the same aspect ratio. */
async function neutralizeImage(pkg: Package, partPath: string, relId: string) {
  const relFile = relsPath(partPath);
  const doc = await pkg.xml(relFile);
  const rel = elements(doc, NS.rels, "Relationship").find((r) => r.getAttribute("Id") === relId)!;
  const oldPath = resolveTarget(partPath, rel.getAttribute("Target")!);
  const { width, height } = imageSize(await pkg.zip.file(oldPath)!.async("uint8array"));
  const scale = Math.min(1, 300 / Math.max(width, height));
  const newPath = oldPath.replace(/\.[a-z]+$/, "-placeholder.png");
  pkg.setBinary(newPath, solidPng(Math.round(width * scale), Math.round(height * scale)));
  rel.setAttribute("Target", rel.getAttribute("Target")!.replace(/[^/]+$/, newPath.split("/").pop()!));
  pkg.setXml(relFile, doc);
  await ensurePngContentType(pkg);
  return oldPath;
}

// ---------------------------------------------------------------------------
// Word
// ---------------------------------------------------------------------------

async function makeWordTemplate() {
  const pkg = await Package.load(readFileSync(ORIGINAL_WORD));
  const rels = await readRels(pkg, "word/document.xml");
  const photos = rels.filter((r) => r.type.endsWith("/image"));
  if (photos.length !== 1) throw new Error(`Expected one image in the Word body, found ${photos.length}`);
  const oldPath = await neutralizeImage(pkg, "word/document.xml", photos[0].id);
  pkg.remove(oldPath);
  await neutralizeCoreProps(pkg);
  writeFileSync(WORD_TEMPLATE_PATH, await pkg.write());
  console.log(`Wrote ${WORD_TEMPLATE_PATH}`);
}

// ---------------------------------------------------------------------------
// PowerPoint
// ---------------------------------------------------------------------------

/** Text of a shape, paragraphs joined by a space. */
function shapeText(shape: Element) {
  return elements(shape, NS.a, "p")
    .map((p) => elements(p, NS.a, "t").map((t) => t.textContent ?? "").join(""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

const sha1 = (data: Uint8Array) => createHash("sha1").update(data).digest("hex");

async function makeDeckTemplate() {
  const pkg = await Package.load(readFileSync(ORIGINAL_DECK));

  const presRels = await readRels(pkg, "ppt/presentation.xml");
  const presentation = await pkg.xml("ppt/presentation.xml");
  const slideIds = elements(presentation, NS.p, "sldId");
  const slidePath = (n: number) => {
    const rId = slideIds[n - 1].getAttributeNS(NS.r, "id");
    return resolveTarget("ppt/presentation.xml", presRels.find((r) => r.id === rId)!.target);
  };

  // Names on the person slides (placeholder idx 20), used for the leak check below.
  const names: string[] = [];
  const personPhotoHashes = new Set<string>();
  for (const n of PERSON_SLIDES) {
    const doc = await pkg.xml(slidePath(n));
    for (const sp of elements(doc, NS.p, "sp")) {
      if (elements(sp, NS.p, "ph")[0]?.getAttribute("idx") === "20") {
        const name = shapeText(sp);
        if (name) names.push(name);
      }
    }
    for (const rel of await readRels(pkg, slidePath(n))) {
      if (!rel.type.endsWith("/image")) continue;
      const media = pkg.zip.file(resolveTarget(slidePath(n), rel.target));
      if (media) personPhotoHashes.add(sha1(await media.async("uint8array")));
    }
  }
  if (names.length < 30) throw new Error(`Expected names on person slides, found ${names.length}`);

  // Empty the CV slide: blank all placeholder text, neutral photo.
  const cvPath = slidePath(CV_SLIDE);
  const cv = await pkg.xml(cvPath);
  for (const sp of elements(cv, NS.p, "sp")) {
    const txBody = firstChild(sp, NS.p, "txBody");
    if (!txBody) continue;
    const paragraphs = elements(txBody, NS.a, "p");
    paragraphs.slice(1).forEach(remove);
    if (paragraphs[0]) for (const r of [...elements(paragraphs[0], NS.a, "r"), ...elements(paragraphs[0], NS.a, "br")]) remove(r);
  }
  pkg.setXml(cvPath, cv);
  const cvImage = (await readRels(pkg, cvPath)).find((r) => r.type.endsWith("/image"));
  if (!cvImage) throw new Error("CV slide has no photo");
  await neutralizeImage(pkg, cvPath, cvImage.id);

  // Drop all other slides, their notes and comments.
  const keep = new Set([...INTRO_SLIDES, CV_SLIDE, ...OUTRO_SLIDES]);
  const dropped = new Set<string>();
  const droppedIds = new Set<string>();
  for (let n = 1; n <= slideIds.length; n++) {
    if (keep.has(n)) continue;
    const path = slidePath(n);
    dropped.add(path);
    droppedIds.add(slideIds[n - 1].getAttribute("id")!);
    for (const rel of await readRels(pkg, path)) {
      if (rel.type.endsWith("/notesSlide") || rel.type.includes("comment")) dropped.add(resolveTarget(path, rel.target));
    }
    remove(slideIds[n - 1]);
  }
  // Section list (p14) references slide ids too.
  for (const ref of elements(presentation, "http://schemas.microsoft.com/office/powerpoint/2010/main", "sldId")) {
    if (droppedIds.has(ref.getAttribute("id")!)) remove(ref);
  }
  pkg.setXml("ppt/presentation.xml", presentation);

  // Metadata with names: SharePoint custom XML, comment authors, slide titles.
  for (const p of pkg.paths("customXml/")) if (!p.includes("_rels")) dropped.add(p);
  if (pkg.has("ppt/authors.xml")) dropped.add("ppt/authors.xml");
  await removeParts(pkg, dropped);
  pkg.setText(
    "docProps/app.xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Office PowerPoint</Application></Properties>',
  );
  await neutralizeCoreProps(pkg);

  await pkg.removeUnreferencedMedia("ppt/media/");

  // Leak check: no person name in any XML part, no person-slide media left.
  const leaks: string[] = [];
  for (const path of pkg.paths()) {
    if (/\.(xml|rels)$/.test(path)) {
      const text = (await pkg.text(path)).replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
      for (const name of names) if (text.includes(name)) leaks.push(`${path}: name`);
    } else if (path.startsWith("ppt/media/")) {
      if (personPhotoHashes.has(sha1(await pkg.zip.file(path)!.async("uint8array")))) leaks.push(`${path}: person photo`);
    }
  }
  if (leaks.length) throw new Error(`Leak check failed:\n${leaks.join("\n")}`);

  const layout = (await readRels(pkg, cvPath)).find((r) => r.type.endsWith("/slideLayout"))!;
  if (!layout.target.endsWith(DECK_LAYOUT)) throw new Error(`CV slide uses ${layout.target}, expected ${DECK_LAYOUT}`);

  writeFileSync(DECK_TEMPLATE_PATH, await pkg.write());
  console.log(`Wrote ${DECK_TEMPLATE_PATH} (${keep.size} slides, leak check passed for ${names.length} names)`);
}

mkdirSync("templates", { recursive: true });
await makeWordTemplate();
await makeDeckTemplate();
