import { db } from "@/db/client";
import { deckExportQuery, exportDeck, fileResponse, queryToObject } from "@/lib/export/service";

export async function GET(request: Request) {
  const query = deckExportQuery.safeParse(queryToObject(new URL(request.url).searchParams));
  if (!query.success) return new Response("Kies minstens één medewerker", { status: 400 });
  const file = await exportDeck(db, query.data).catch((err) => {
    console.error(err);
    return undefined;
  });
  if (file === undefined) return new Response("Export mislukt", { status: 500 });
  if (file === null) return new Response("Geen medewerkers gevonden", { status: 404 });
  return fileResponse(file);
}
