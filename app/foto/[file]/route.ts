import { readFile } from "node:fs/promises";
import path from "node:path";
import { PHOTO_DIR, PHOTO_FILE_PATTERN } from "@/lib/photos";

const CONTENT_TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!PHOTO_FILE_PATTERN.test(file)) return new Response("Niet gevonden", { status: 404 });
  try {
    const data = await readFile(path.join(PHOTO_DIR, file));
    const ext = file.split(".").pop() as keyof typeof CONTENT_TYPES;
    return new Response(data, { headers: { "Content-Type": CONTENT_TYPES[ext], "Cache-Control": "private, max-age=86400" } });
  } catch {
    return new Response("Niet gevonden", { status: 404 });
  }
}
