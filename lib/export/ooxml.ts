import { deflateSync } from "node:zlib";
import { DOMParser, XMLSerializer, type Document, type Element } from "@xmldom/xmldom";
import JSZip from "jszip";

// Minimal helpers for editing Office Open XML packages (docx/dotx/pptx) in place.

export const NS = {
  rels: "http://schemas.openxmlformats.org/package/2006/relationships",
  ct: "http://schemas.openxmlformats.org/package/2006/content-types",
  r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  w: "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  a: "http://schemas.openxmlformats.org/drawingml/2006/main",
  p: "http://schemas.openxmlformats.org/presentationml/2006/main",
  mc: "http://schemas.openxmlformats.org/markup-compatibility/2006",
  wp: "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
  v: "urn:schemas-microsoft-com:vml",
};

export const REL_TYPES = {
  image: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image",
  slide: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide",
  slideLayout: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout",
  notesSlide: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide",
};

export class Package {
  private constructor(readonly zip: JSZip) {}

  static async load(data: Buffer | Uint8Array | ArrayBuffer) {
    return new Package(await JSZip.loadAsync(data));
  }

  has(path: string) {
    return this.zip.file(path) !== null;
  }

  paths(prefix = "") {
    return Object.keys(this.zip.files).filter((p) => p.startsWith(prefix) && !this.zip.files[p].dir);
  }

  async text(path: string) {
    const file = this.zip.file(path);
    if (!file) throw new Error(`Missing part: ${path}`);
    return file.async("string");
  }

  async xml(path: string): Promise<Document> {
    return new DOMParser().parseFromString(await this.text(path), "text/xml");
  }

  setXml(path: string, doc: Document) {
    this.zip.file(path, new XMLSerializer().serializeToString(doc));
  }

  setText(path: string, content: string) {
    this.zip.file(path, content);
  }

  setBinary(path: string, data: Uint8Array) {
    this.zip.file(path, data);
  }

  remove(path: string) {
    this.zip.remove(path);
  }

  /** Writes the package without directory entries (Office packages only contain parts). */
  async write(): Promise<Buffer> {
    for (const [name, file] of Object.entries(this.zip.files)) if (file.dir) delete this.zip.files[name];
    return this.zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  }

  /** Removes media files that no remaining relationship points to. */
  async removeUnreferencedMedia(mediaDir: string) {
    const referenced = new Set<string>();
    for (const relFile of this.paths().filter((p) => p.endsWith(".rels") && !p.startsWith("_rels/"))) {
      const owner = relFile.replace("_rels/", "").replace(/\.rels$/, "");
      if (!this.has(owner)) continue;
      for (const rel of await readRels(this, owner)) if (!rel.external) referenced.add(resolveTarget(owner, rel.target));
    }
    for (const media of this.paths(mediaDir)) if (!referenced.has(media)) this.remove(media);
  }
}

// ---------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------

export function elements(parent: Document | Element, ns: string, localName: string): Element[] {
  return Array.from(parent.getElementsByTagNameNS(ns, localName));
}

export function children(parent: Element, ns: string, localName: string): Element[] {
  return Array.from(parent.childNodes).filter(
    (n): n is Element => n.nodeType === 1 && (n as Element).namespaceURI === ns && (n as Element).localName === localName,
  );
}

export function firstChild(parent: Element, ns: string, localName: string): Element | undefined {
  return children(parent, ns, localName)[0];
}

export function remove(node: Element) {
  node.parentNode?.removeChild(node);
}

// ---------------------------------------------------------------------------
// Relationships and content types
// ---------------------------------------------------------------------------

export function relsPath(partPath: string) {
  const slash = partPath.lastIndexOf("/");
  return `${partPath.slice(0, slash)}/_rels/${partPath.slice(slash + 1)}.rels`;
}

/** Resolves a relationship target relative to the part that owns it. */
export function resolveTarget(partPath: string, target: string) {
  if (target.startsWith("/")) return target.slice(1);
  const parts = partPath.split("/").slice(0, -1);
  for (const segment of target.split("/")) {
    if (segment === "..") parts.pop();
    else if (segment !== ".") parts.push(segment);
  }
  return parts.join("/");
}

export async function readRels(pkg: Package, partPath: string) {
  const path = relsPath(partPath);
  if (!pkg.has(path)) return [];
  const doc = await pkg.xml(path);
  return elements(doc, NS.rels, "Relationship").map((r) => ({
    id: r.getAttribute("Id")!,
    type: r.getAttribute("Type")!,
    target: r.getAttribute("Target")!,
    external: r.getAttribute("TargetMode") === "External",
  }));
}

/** Solid grayscale PNG of the given size, used as a neutral placeholder image. */
export function solidPng(width: number, height: number, gray = 0xd9): Uint8Array {
  const row = Buffer.alloc(width + 1, gray);
  row[0] = 0; // filter type none
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Reads width/height from a JPEG or PNG header. */
export function imageSize(data: Uint8Array): { width: number; height: number; type: "png" | "jpeg" } {
  const buf = Buffer.from(data);
  if (buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), type: "png" };
  let offset = 2;
  while (offset < buf.length) {
    const marker = buf.readUInt16BE(offset);
    const length = buf.readUInt16BE(offset + 2);
    if (marker >= 0xffc0 && marker <= 0xffcf && ![0xffc4, 0xffc8, 0xffcc].includes(marker)) {
      return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7), type: "jpeg" };
    }
    offset += 2 + length;
  }
  throw new Error("Unsupported image format");
}
