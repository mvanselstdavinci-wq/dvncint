import { z } from "zod";
import { db } from "@/db/client";
import { cvExportQuery, exportCv, fileResponse, queryToObject } from "@/lib/export/service";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("Medewerker niet gevonden", { status: 404 });
  const query = cvExportQuery.safeParse(queryToObject(new URL(request.url).searchParams));
  if (!query.success) return new Response("Ongeldige exportopties", { status: 400 });
  const file = await exportCv(db, id, query.data).catch((err) => {
    console.error(err);
    return undefined;
  });
  if (file === undefined) return new Response("Export mislukt", { status: 500 });
  if (file === null) return new Response("Medewerker niet gevonden", { status: 404 });
  return fileResponse(file);
}
