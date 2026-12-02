import type { Document, Element } from "@xmldom/xmldom";
import type { CvData } from "./cv-data";
import { NS, Package, children, elements, firstChild, imageSize, relsPath, remove } from "./ooxml";

// Fills templates/cv.dotx (Davinci template CV 1.0) with CV data. The template's text boxes and
// layout are left as they are; only placeholder text is replaced and unused blocks are removed.
// Every text box exists twice (mc:Choice for Word 2010+, mc:Fallback as VML); both are updated.

const NS_WPS = "http://schemas.microsoft.com/office/word/2010/wordprocessingShape";
const NS_W14 = "http://schemas.microsoft.com/office/word/2010/wordml";

// Lines that fit in the fixed-size boxes (no autofit in the template).
export const MAX_SOFTWARE = 5;
export const MAX_TRAININGS = 4;

const WORK_PER_FIRST_PAGE = 3;
const WORK_PER_EXTRA_PAGE = 2;
const EDUCATION_PER_EXTRA_PAGE = 2;

type Box = { choice: Element; fallback?: Element };

type Shape = {
  run: Element;
  page: number;
  top: number;
  boxes: Box[];
  texts: string[];
};

function paragraphText(p: Element) {
  return elements(p, NS.w, "t")
    .map((t) => t.textContent ?? "")
    .join("");
}

function boxText(box: Element) {
  return elements(box, NS.w, "p").map(paragraphText).join("\n").trim();
}

function setParagraphText(p: Element, text: string) {
  const doc = p.ownerDocument!;
  const runs = children(p, NS.w, "r");
  let run = runs.find((r) => firstChild(r, NS.w, "t")) ?? runs[0];
  if (!run) {
    run = doc.createElementNS(NS.w, "w:r");
    const rPr = firstChild(firstChild(p, NS.w, "pPr") ?? p, NS.w, "rPr");
    if (rPr) run.appendChild(rPr.cloneNode(true));
    p.appendChild(run);
  }
  for (const r of runs) if (r !== run) remove(r);
  for (const child of Array.from(run.childNodes)) {
    if ((child as Element).localName !== "rPr") run.removeChild(child);
  }
  const t = doc.createElementNS(NS.w, "w:t");
  t.setAttribute("xml:space", "preserve");
  t.appendChild(doc.createTextNode(text));
  run.appendChild(t);
}

/** Replaces the paragraphs of a text box with one paragraph per line, formatted like the first one. */
function setLines(box: Box, lines: string[]) {
  for (const content of [box.choice, box.fallback]) {
    if (!content) continue;
    const paragraphs = children(content, NS.w, "p");
    const template = paragraphs[0];
    for (const line of lines.length ? lines : [""]) {
      const p = template.cloneNode(true) as Element;
      setParagraphText(p, line);
      content.insertBefore(p, template);
    }
    paragraphs.forEach(remove);
  }
}

/** Training lines: the template paragraph holds "<year><br/><title><br/>"; its two w:t elements are replaced. */
function setTrainingLines(box: Box, trainings: { year: number; title: string }[]) {
  for (const content of [box.choice, box.fallback]) {
    if (!content) continue;
    const paragraphs = children(content, NS.w, "p");
    const template = paragraphs.find((p) => elements(p, NS.w, "t").length >= 2) ?? paragraphs[0];
    for (const training of trainings) {
      const p = template.cloneNode(true) as Element;
      const [yearT, titleT, ...rest] = elements(p, NS.w, "t");
      yearT.textContent = String(training.year);
      titleT.textContent = training.title;
      rest.forEach((t) => (t.textContent = ""));
      content.insertBefore(p, paragraphs[0]);
    }
    paragraphs.forEach(remove);
  }
}

// ---------------------------------------------------------------------------
// Locating shapes
// ---------------------------------------------------------------------------

function bodyParagraphs(doc: Document) {
  const body = elements(doc, NS.w, "body")[0];
  return { body, paragraphs: children(body, NS.w, "p"), sectPr: firstChild(body, NS.w, "sectPr")! };
}

function hasPageBreak(p: Element) {
  return elements(p, NS.w, "br").some((b) => b.getAttributeNS(NS.w, "type") === "page");
}

function collectShapes(doc: Document): Shape[] {
  const { paragraphs } = bodyParagraphs(doc);
  const shapes: Shape[] = [];
  let page = 0;
  for (const p of paragraphs) {
    for (const run of children(p, NS.w, "r")) {
      const alt = firstChild(run, NS.mc, "AlternateContent");
      if (!alt) continue;
      const choice = firstChild(alt, NS.mc, "Choice");
      const fallback = firstChild(alt, NS.mc, "Fallback");
      const choiceBoxes = choice ? elements(choice, NS.w, "txbxContent") : [];
      const fallbackBoxes = fallback ? elements(fallback, NS.w, "txbxContent") : [];
      const posV = choice ? elements(choice, NS.wp, "positionV")[0] : undefined;
      shapes.push({
        run,
        page,
        top: Number(posV ? elements(posV, NS.wp, "posOffset")[0]?.textContent : 0),
        boxes: choiceBoxes.map((c, i) => ({ choice: c, fallback: fallbackBoxes[i] })),
        texts: choiceBoxes.map(boxText),
      });
    }
    if (hasPageBreak(p)) page++;
  }
  return shapes;
}

const isWorkBlock = (s: Shape) => s.boxes.length === 3 && s.texts[1] === "Functie @ Bedrijf";
const isEducationBlock = (s: Shape) => s.boxes.length === 3 && /^\d{4} - \d{4}$/.test(s.texts[2]);
const byPosition = (a: Shape, b: Shape) => a.page - b.page || a.top - b.top;

/** Repeats page 2 (the paragraphs after the page break) `count` times. */
function repeatLastPage(doc: Document, count: number) {
  const { body, paragraphs, sectPr } = bodyParagraphs(doc);
  const breakIndex = paragraphs.findIndex(hasPageBreak);
  // Snapshot before page breaks are appended below, so copies do not inherit them.
  const lastPage = paragraphs.slice(breakIndex + 1).map((p) => p.cloneNode(true) as Element);
  let nextId = Math.max(0, ...elements(doc, NS.wp, "docPr").map((d) => Number(d.getAttribute("id")))) + 1;

  for (let i = 0; i < count; i++) {
    const last = children(body, NS.w, "p").at(-1)!;
    const breakRun = doc.createElementNS(NS.w, "w:r");
    const br = doc.createElementNS(NS.w, "w:br");
    br.setAttributeNS(NS.w, "w:type", "page");
    breakRun.appendChild(br);
    last.appendChild(breakRun);

    for (const p of lastPage) {
      const copy = p.cloneNode(true) as Element;
      for (const docPr of elements(copy, NS.wp, "docPr")) docPr.setAttribute("id", String(nextId++));
      for (const el of [copy, ...elements(copy, NS.w, "p")]) {
        el.removeAttributeNS(NS_W14, "paraId");
        el.removeAttributeNS(NS_W14, "textId");
      }
      body.insertBefore(copy, sectPr);
    }
  }
}

// ---------------------------------------------------------------------------
// Photo
// ---------------------------------------------------------------------------

async function setPhoto(pkg: Package, doc: Document, photo: CvData["photo"]) {
  const drawingRun = elements(doc, NS.w, "drawing")
    .map((d) => d.parentNode as Element)
    .find((run) => elements(run, "http://schemas.openxmlformats.org/drawingml/2006/picture", "pic").length > 0);
  if (!drawingRun) throw new Error("Photo placeholder not found in Word template");
  if (!photo) {
    remove(drawingRun);
    return;
  }

  const blip = elements(drawingRun, NS.a, "blip")[0];
  const relId = blip.getAttributeNS(NS.r, "embed")!;
  const relFile = relsPath("word/document.xml");
  const rels = await pkg.xml(relFile);
  const rel = elements(rels, NS.rels, "Relationship").find((r) => r.getAttribute("Id") === relId)!;
  const target = `media/cv-photo.${photo.extension}`;
  pkg.setBinary(`word/${target}`, photo.data);
  rel.setAttribute("Target", target);
  pkg.setXml(relFile, rels);
  await ensureDefaultContentType(pkg, photo.extension, photo.extension === "png" ? "image/png" : "image/jpeg");

  // Crop to fill the frame without distortion (centered).
  const extent = elements(drawingRun, NS.wp, "extent")[0];
  const frameRatio = Number(extent.getAttribute("cx")) / Number(extent.getAttribute("cy"));
  const { width, height } = imageSize(photo.data);
  const imageRatio = width / height;
  const blipFill = blip.parentNode as Element;
  elements(blipFill, NS.a, "srcRect").forEach(remove);
  const srcRect = doc.createElementNS(NS.a, "a:srcRect");
  if (imageRatio > frameRatio) {
    const side = Math.round(((1 - frameRatio / imageRatio) / 2) * 100000);
    srcRect.setAttribute("l", String(side));
    srcRect.setAttribute("r", String(side));
  } else {
    const side = Math.round(((1 - imageRatio / frameRatio) / 2) * 100000);
    srcRect.setAttribute("t", String(side));
    srcRect.setAttribute("b", String(side));
  }
  blipFill.insertBefore(srcRect, blip.nextSibling);
}

async function ensureDefaultContentType(pkg: Package, extension: string, contentType: string) {
  const ct = await pkg.xml("[Content_Types].xml");
  if (!elements(ct, NS.ct, "Default").some((d) => d.getAttribute("Extension") === extension)) {
    const def = ct.createElementNS(NS.ct, "Default");
    def.setAttribute("Extension", extension);
    def.setAttribute("ContentType", contentType);
    ct.documentElement!.insertBefore(def, ct.documentElement!.firstChild);
    pkg.setXml("[Content_Types].xml", ct);
  }
}

// ---------------------------------------------------------------------------
// Package-level changes
// ---------------------------------------------------------------------------

/** The template is a .dotx; the export must open as a regular document. */
async function templateToDocument(pkg: Package) {
  const ct = await pkg.xml("[Content_Types].xml");
  for (const o of elements(ct, NS.ct, "Override")) {
    if (o.getAttribute("PartName") === "/word/document.xml") {
      o.setAttribute("ContentType", "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml");
    }
  }
  pkg.setXml("[Content_Types].xml", ct);
}

async function setCoreProps(pkg: Package, title: string, now: Date) {
  const doc = await pkg.xml("docProps/core.xml");
  const set = (ns: string, name: string, value: string) => {
    for (const el of elements(doc, ns, name)) el.textContent = value;
  };
  set("http://purl.org/dc/elements/1.1/", "creator", "Davinci competentiedatabase");
  set("http://purl.org/dc/elements/1.1/", "title", title);
  set("http://schemas.openxmlformats.org/package/2006/metadata/core-properties", "lastModifiedBy", "Davinci competentiedatabase");
  set("http://purl.org/dc/terms/", "created", now.toISOString().replace(/\.\d+Z$/, "Z"));
  set("http://purl.org/dc/terms/", "modified", now.toISOString().replace(/\.\d+Z$/, "Z"));
  pkg.setXml("docProps/core.xml", doc);
}

// ---------------------------------------------------------------------------

export type WordResult = { buffer: Uint8Array; warnings: string[]; pages: number };

/** `template` is the bytes of templates/cv.dotx (readWordTemplate() in Node), so this also runs in the browser. */
export async function renderWordCv(data: CvData, options: { now?: Date; template: Uint8Array }): Promise<WordResult> {
  const pkg = await Package.load(options.template);
  const doc = await pkg.xml("word/document.xml");
  const warnings: string[] = [];

  // Extra pages for work experience and education beyond the template's slots.
  const templateShapes = collectShapes(doc);
  const workSlots = templateShapes.filter(isWorkBlock).length;
  const educationSlots = templateShapes.filter(isEducationBlock).length;
  const extraPages = Math.max(
    0,
    Math.ceil((data.assignments.length - workSlots) / WORK_PER_EXTRA_PAGE),
    Math.ceil((data.education.length - educationSlots) / EDUCATION_PER_EXTRA_PAGE),
  );
  if (extraPages > 0) repeatLastPage(doc, extraPages);

  const shapes = collectShapes(doc);
  const single = (text: string) => shapes.find((s) => s.boxes.length === 1 && s.texts[0] === text);
  const group = (header: string) => shapes.filter((s) => s.boxes.length === 2 && s.texts[0] === header);

  setLines(single("Naam Achternaam")!.boxes[0], [data.name]);
  setLines(single("Rol / titel")!.boxes[0], [data.roleTitle]);
  const intro = shapes.find((s) => s.page === 0 && s.boxes.length === 1 && s.texts[0].startsWith("Sed ut"))!;
  setLines(intro.boxes[0], data.intro ? [data.intro] : []);

  // Work experience: page 1 top to bottom, then the following pages.
  const workBlocks = shapes.filter(isWorkBlock).sort(byPosition);
  workBlocks.forEach((block, i) => {
    const a = data.assignments[i];
    if (!a) return remove(block.run);
    setLines(block.boxes[0], a.result ? [a.activities, a.result] : [a.activities]);
    setLines(block.boxes[1], [`${a.role} @ ${a.client}`]);
    setLines(block.boxes[2], [a.period]);
  });
  if (data.assignments.length > workBlocks.length) warnings.push(`${data.assignments.length - workBlocks.length} inzetten niet getoond`);

  const educationBlocks = shapes.filter(isEducationBlock).sort(byPosition);
  educationBlocks.forEach((block, i) => {
    const e = data.education[i];
    if (!e) return remove(block.run);
    setLines(block.boxes[0], e.description ? [e.description] : []);
    setLines(block.boxes[1], [`${e.title} @ ${e.institution}`]);
    setLines(block.boxes[2], [e.period]);
  });
  // "Opleidingen" heading only on pages that show education.
  const educationPages = new Set(educationBlocks.slice(0, data.education.length).map((b) => b.page));
  for (const heading of shapes.filter((s) => s.boxes.length === 1 && s.texts[0] === "Opleidingen")) {
    if (!educationPages.has(heading.page)) remove(heading.run);
  }

  const [personal] = group("Persoonlijke gegevens");
  const personalLines = data.personal
    ? [data.personal.birthDate, data.personal.city, data.email, data.personal.phone].filter((v): v is string => !!v)
    : [];
  if (personalLines.length) setLines(personal.boxes[1], personalLines);
  else remove(personal.run);

  const [software] = group("Software skills");
  if (data.software.length) setLines(software.boxes[1], data.software.slice(0, MAX_SOFTWARE));
  else remove(software.run);
  if (data.software.length > MAX_SOFTWARE) warnings.push(`${data.software.length - MAX_SOFTWARE} software skills niet getoond`);

  // Trainings only on the template's page 2; removed from repeated pages.
  const trainingGroups = shapes.filter((s) => s.boxes.length === 2 && s.texts[0].startsWith("Trainingen")).sort(byPosition);
  trainingGroups.forEach((g, i) => {
    if (i === 0 && data.trainings.length) setTrainingLines(g.boxes[1], data.trainings.slice(0, MAX_TRAININGS));
    else remove(g.run);
  });
  if (data.trainings.length > MAX_TRAININGS) warnings.push(`${data.trainings.length - MAX_TRAININGS} trainingen niet getoond`);

  await setPhoto(pkg, doc, data.photo);
  pkg.setXml("word/document.xml", doc);
  await templateToDocument(pkg);
  await setCoreProps(pkg, `CV ${data.name}`, options.now ?? new Date());

  return { buffer: await pkg.write(), warnings, pages: 2 + extraPages };
}

/** Plain text per text box, for tests and checks. */
export async function extractWordText(buffer: Uint8Array) {
  const pkg = await Package.load(buffer);
  const doc = await pkg.xml("word/document.xml");
  return collectShapes(doc).map((s) => ({ page: s.page, texts: s.texts }));
}

