import { readFile } from "node:fs/promises";
import { DOMParser, type Document, type Element } from "@xmldom/xmldom";
import type { CvData } from "./cv-data";
import { NS, Package, REL_TYPES, elements, firstChild, imageSize, readRels, relsPath, remove, resolveTarget } from "./ooxml";
import { DECK_LAYOUT, DECK_TEMPLATE_PATH } from "./templates";

// Fills templates/cv-deck.pptx (CV-deck v2). The empty CV slide (layout "1_Tekst volledige breedte")
// is cloned per profile and its placeholders are filled; layout and styling come from the template.

const NS_P14 = "http://schemas.microsoft.com/office/powerpoint/2010/main";
const SLIDE_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.slide+xml";

// Placeholder idx values on the CV slide layout.
const PH = {
  name: "20",
  role: "21",
  about: "15",
  expertise: "16",
  trainings: "25",
  assignments: "18",
  phone: "23",
  email: "24",
} as const;

// Lines that fit in the fixed placeholders (SPEC §6 limits for expertise and assignments).
export const MAX_EXPERTISE = 7;
export const MAX_ASSIGNMENTS = 10;
export const MAX_TRAININGS_SLIDE = 8;

type SlideRef = { id: string; relId: string; path: string; layout: string };

async function listSlides(pkg: Package): Promise<{ presentation: Document; slides: SlideRef[] }> {
  const presentation = await pkg.xml("ppt/presentation.xml");
  const rels = await readRels(pkg, "ppt/presentation.xml");
  const slides: SlideRef[] = [];
  for (const sldId of elements(presentation, NS.p, "sldId")) {
    const relId = sldId.getAttributeNS(NS.r, "id")!;
    const path = resolveTarget("ppt/presentation.xml", rels.find((r) => r.id === relId)!.target);
    const layoutRel = (await readRels(pkg, path)).find((r) => r.type === REL_TYPES.slideLayout)!;
    slides.push({ id: sldId.getAttribute("id")!, relId, path, layout: layoutRel.target.split("/").pop()! });
  }
  return { presentation, slides };
}

function placeholder(slide: Document, idx: string) {
  return elements(slide, NS.p, "sp").find((sp) => elements(sp, NS.p, "ph")[0]?.getAttribute("idx") === idx);
}

/** Sets one paragraph per line; removes the placeholder when there is nothing to show. */
function setPlaceholderLines(slide: Document, idx: string, lines: string[]) {
  const sp = placeholder(slide, idx);
  if (!sp) throw new Error(`Placeholder idx ${idx} not found on CV slide`);
  const content = lines.filter((l) => l.trim());
  if (!content.length) {
    remove(sp);
    return;
  }
  const txBody = firstChild(sp, NS.p, "txBody")!;
  elements(txBody, NS.a, "p").forEach(remove);
  for (const line of content) {
    const p = slide.createElementNS(NS.a, "a:p");
    const r = slide.createElementNS(NS.a, "a:r");
    const rPr = slide.createElementNS(NS.a, "a:rPr");
    rPr.setAttribute("lang", "nl-NL");
    rPr.setAttribute("dirty", "0");
    const t = slide.createElementNS(NS.a, "a:t");
    t.appendChild(slide.createTextNode(line));
    r.appendChild(rPr);
    r.appendChild(t);
    p.appendChild(r);
    txBody.appendChild(p);
  }
}

function cropToFill(slide: Document, pic: Element, width: number, height: number) {
  const ext = elements(pic, NS.a, "ext")[0];
  const frameRatio = Number(ext.getAttribute("cx")) / Number(ext.getAttribute("cy"));
  const imageRatio = width / height;
  const blipFill = elements(pic, NS.p, "blipFill")[0];
  elements(blipFill, NS.a, "srcRect").forEach(remove);
  const srcRect = slide.createElementNS(NS.a, "a:srcRect");
  const side = Math.round(((1 - Math.min(frameRatio / imageRatio, imageRatio / frameRatio)) / 2) * 100000);
  if (imageRatio > frameRatio) {
    srcRect.setAttribute("l", String(side));
    srcRect.setAttribute("r", String(side));
  } else {
    srcRect.setAttribute("t", String(side));
    srcRect.setAttribute("b", String(side));
  }
  const blip = elements(blipFill, NS.a, "blip")[0];
  blipFill.insertBefore(srcRect, blip.nextSibling);
}

function fillCvSlide(slide: Document, data: CvData) {
  setPlaceholderLines(slide, PH.name, [data.name]);
  setPlaceholderLines(slide, PH.role, [data.roleTitle]);
  setPlaceholderLines(slide, PH.about, data.intro ? [data.intro] : []);
  setPlaceholderLines(slide, PH.expertise, data.expertise.slice(0, MAX_EXPERTISE));
  setPlaceholderLines(slide, PH.trainings, data.trainings.slice(0, MAX_TRAININGS_SLIDE).map((t) => t.title));
  setPlaceholderLines(
    slide,
    PH.assignments,
    data.assignments.slice(0, MAX_ASSIGNMENTS).map((a) => `${a.role} @ ${a.client} (${a.period})`),
  );
  setPlaceholderLines(slide, PH.email, data.email ? [data.email] : []);
  setPlaceholderLines(slide, PH.phone, data.personal?.phone ? [data.personal.phone] : []);
}

function warningsFor(data: CvData) {
  const warnings: string[] = [];
  const over = (count: number, max: number, label: string) => {
    if (count > max) warnings.push(`${data.name}: ${count - max} ${label} niet getoond`);
  };
  over(data.expertise.length, MAX_EXPERTISE, "vaardigheden");
  over(data.assignments.length, MAX_ASSIGNMENTS, "inzetten");
  over(data.trainings.length, MAX_TRAININGS_SLIDE, "trainingen");
  return warnings;
}

// ---------------------------------------------------------------------------
// Package edits
// ---------------------------------------------------------------------------

async function addOverride(pkg: Package, partName: string, contentType: string) {
  const ct = await pkg.xml("[Content_Types].xml");
  const o = ct.createElementNS(NS.ct, "Override");
  o.setAttribute("PartName", `/${partName}`);
  o.setAttribute("ContentType", contentType);
  ct.documentElement!.appendChild(o);
  pkg.setXml("[Content_Types].xml", ct);
}

async function ensureDefault(pkg: Package, extension: string, contentType: string) {
  const ct = await pkg.xml("[Content_Types].xml");
  if (elements(ct, NS.ct, "Default").some((d) => d.getAttribute("Extension") === extension)) return;
  const d = ct.createElementNS(NS.ct, "Default");
  d.setAttribute("Extension", extension);
  d.setAttribute("ContentType", contentType);
  ct.documentElement!.insertBefore(d, ct.documentElement!.firstChild);
  pkg.setXml("[Content_Types].xml", ct);
}

/** Removes a slide, its relationship, content type, notes and section entry. */
async function removeSlide(pkg: Package, presentation: Document, slide: SlideRef) {
  for (const el of elements(presentation, NS.p, "sldId")) if (el.getAttribute("id") === slide.id) remove(el);
  for (const el of elements(presentation, NS_P14, "sldId")) if (el.getAttribute("id") === slide.id) remove(el);

  const presRels = await pkg.xml(relsPath("ppt/presentation.xml"));
  for (const rel of elements(presRels, NS.rels, "Relationship")) if (rel.getAttribute("Id") === slide.relId) remove(rel);
  pkg.setXml(relsPath("ppt/presentation.xml"), presRels);

  const parts = [slide.path];
  for (const rel of await readRels(pkg, slide.path)) {
    if (rel.type === REL_TYPES.notesSlide) parts.push(resolveTarget(slide.path, rel.target));
  }
  const ct = await pkg.xml("[Content_Types].xml");
  for (const o of elements(ct, NS.ct, "Override")) {
    if (parts.includes(o.getAttribute("PartName")!.slice(1))) remove(o);
  }
  pkg.setXml("[Content_Types].xml", ct);
  for (const part of parts) {
    pkg.remove(part);
    pkg.remove(relsPath(part));
  }
}

async function setCoreProps(pkg: Package, title: string, now: Date) {
  const doc = await pkg.xml("docProps/core.xml");
  const stamp = now.toISOString().replace(/\.\d+Z$/, "Z");
  const values: [string, string, string][] = [
    ["http://purl.org/dc/elements/1.1/", "creator", "Davinci competentiedatabase"],
    ["http://purl.org/dc/elements/1.1/", "title", title],
    ["http://schemas.openxmlformats.org/package/2006/metadata/core-properties", "lastModifiedBy", "Davinci competentiedatabase"],
    ["http://purl.org/dc/terms/", "created", stamp],
    ["http://purl.org/dc/terms/", "modified", stamp],
  ];
  for (const [ns, name, value] of values) for (const el of elements(doc, ns, name)) el.textContent = value;
  pkg.setXml("docProps/core.xml", doc);
}

// ---------------------------------------------------------------------------

export type DeckResult = { buffer: Uint8Array; warnings: string[]; slides: number };

/**
 * One CV slide per profile. With `withIntro`, the deck keeps the template's intro slides before
 * and the disclaimer and closing slide after the CVs (SPEC F4); otherwise only the CV slides.
 */
export async function renderDeck(profiles: CvData[], options: { withIntro: boolean; now?: Date }): Promise<DeckResult> {
  if (profiles.length === 0) throw new Error("No profiles to export");
  const pkg = await Package.load(await readFile(DECK_TEMPLATE_PATH));
  const { presentation, slides } = await listSlides(pkg);
  const cvIndex = slides.findIndex((s) => s.layout === DECK_LAYOUT);
  if (cvIndex === -1) throw new Error("CV slide not found in deck template");
  const cvSlide = slides[cvIndex];

  const cvXml = await pkg.text(cvSlide.path);
  const cvRels = await readRels(pkg, cvSlide.path);
  const presRels = await pkg.xml(relsPath("ppt/presentation.xml"));
  const sldIdLst = elements(presentation, NS.p, "sldIdLst")[0];
  const templateSldId = elements(sldIdLst, NS.p, "sldId").find((s) => s.getAttribute("id") === cvSlide.id)!;
  const templateSection = elements(presentation, NS_P14, "sldId").find((s) => s.getAttribute("id") === cvSlide.id);

  let nextSlideId = Math.max(...slides.map((s) => Number(s.id))) + 1;
  let nextRel = Math.max(...elements(presRels, NS.rels, "Relationship").map((r) => Number(r.getAttribute("Id")!.slice(3)))) + 1;
  let nextSlideNumber = Math.max(...pkg.paths("ppt/slides/slide").map((p) => Number(p.match(/slide(\d+)\.xml$/)?.[1] ?? 0))) + 1;
  const warnings: string[] = [];

  for (const [i, data] of profiles.entries()) {
    const path = `ppt/slides/slide${nextSlideNumber++}.xml`;
    const slide = new DOMParser().parseFromString(cvXml, "text/xml");
    fillCvSlide(slide, data);
    warnings.push(...warningsFor(data));

    // Relationships: layout as in the template; the photo gets its own media part.
    const relLines: string[] = [];
    const pic = elements(slide, NS.p, "pic")[0];
    for (const rel of cvRels) {
      if (rel.type === REL_TYPES.image) {
        if (!data.photo || !pic) continue;
        const media = `cv-photo-${i + 1}.${data.photo.extension}`;
        pkg.setBinary(`ppt/media/${media}`, data.photo.data);
        await ensureDefault(pkg, data.photo.extension, data.photo.extension === "png" ? "image/png" : "image/jpeg");
        const { width, height } = imageSize(data.photo.data);
        cropToFill(slide, pic, width, height);
        relLines.push(`<Relationship Id="${rel.id}" Type="${rel.type}" Target="../media/${media}"/>`);
      } else if (rel.type !== REL_TYPES.notesSlide) {
        relLines.push(`<Relationship Id="${rel.id}" Type="${rel.type}" Target="${rel.target}"/>`);
      }
    }
    if (!data.photo && pic) remove(pic);

    pkg.setXml(path, slide);
    pkg.setText(
      relsPath(path),
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="${NS.rels}">${relLines.join("")}</Relationships>`,
    );
    await addOverride(pkg, path, SLIDE_CONTENT_TYPE);

    const relId = `rId${nextRel++}`;
    const rel = presRels.createElementNS(NS.rels, "Relationship");
    rel.setAttribute("Id", relId);
    rel.setAttribute("Type", REL_TYPES.slide);
    rel.setAttribute("Target", path.replace("ppt/", ""));
    presRels.documentElement!.appendChild(rel);

    const id = String(nextSlideId++);
    const sldId = presentation.createElementNS(NS.p, "p:sldId");
    sldId.setAttribute("id", id);
    sldId.setAttributeNS(NS.r, "r:id", relId);
    sldIdLst.insertBefore(sldId, templateSldId);
    if (templateSection) {
      const sectionId = presentation.createElementNS(NS_P14, "p14:sldId");
      sectionId.setAttribute("id", id);
      templateSection.parentNode!.insertBefore(sectionId, templateSection);
    }
  }
  pkg.setXml(relsPath("ppt/presentation.xml"), presRels);

  // The empty template slide never ends up in an export; without intro only the CV slides remain.
  const toRemove = options.withIntro ? [cvSlide] : slides;
  for (const slide of toRemove) await removeSlide(pkg, presentation, slide);
  // Sections left without slides make PowerPoint repair the file.
  for (const section of elements(presentation, NS_P14, "section")) {
    if (elements(section, NS_P14, "sldId").length === 0) remove(section);
  }
  pkg.setXml("ppt/presentation.xml", presentation);
  await pkg.removeUnreferencedMedia("ppt/media/");

  await setCoreProps(pkg, profiles.length === 1 ? `CV ${profiles[0].name}` : "CV overzicht", options.now ?? new Date());
  const slideCount = elements(presentation, NS.p, "sldId").length;
  return { buffer: await pkg.write(), warnings, slides: slideCount };
}

/** Text per slide (placeholder idx -> lines), for tests and checks. */
export async function extractDeckText(buffer: Uint8Array) {
  const pkg = await Package.load(buffer);
  const { slides } = await listSlides(pkg);
  return Promise.all(
    slides.map(async (s) => {
      const doc = await pkg.xml(s.path);
      const placeholders: Record<string, string[]> = {};
      for (const sp of elements(doc, NS.p, "sp")) {
        const idx = elements(sp, NS.p, "ph")[0]?.getAttribute("idx");
        if (idx) placeholders[idx] = elements(sp, NS.a, "p").map((p) => elements(p, NS.a, "t").map((t) => t.textContent).join(""));
      }
      return { layout: s.layout, placeholders, hasPhoto: elements(doc, NS.p, "pic").length > 0 };
    }),
  );
}
