# Davinci competentiedatabase (sandbox)

Interne tool om per Davinci-collega vaardigheden, ervaring en beschikbaarheid vast te leggen, mensen te vinden voor projecten en CV's te exporteren naar Word en PowerPoint.

Dit is een **sandbox**: alle data is fictief en wordt gegenereerd door het seed-script (20 verzonnen collega's). Er staan geen echte persoonsgegevens of CV's in deze repository.

Achtergrond en functionele specificatie: zie [`SPEC.md`](SPEC.md).

## Lokaal draaien

Je hebt alleen **Node.js 20.9 of nieuwer** nodig (zie `.nvmrc`). Een aparte database is niet nodig: zonder `DATABASE_URL` draait er een ingebouwde Postgres (PGlite) in de map `.data/`.

```bash
git clone <repo-url>
cd <repo-map>
npm install
npm run setup     # maakt de database aan en vult hem met fictieve testdata
npm run dev       # start de app
```

Open daarna http://localhost:3000.

### Wat kun je testen?

- **Profielen** (`/profielen`): collega's bekijken, aanmaken en bewerken (vaardigheden, ervaring, opdrachten, beschikbaarheid, foto).
- **Zoeken** (`/zoeken`): zoeken met gecombineerde filters (vaardigheden, domeinen, beschikbaarheid) en sorteren.
- **CV-export**: vanuit een profiel een CV downloaden in Word; vanuit de zoekresultaten een CV-deck in PowerPoint.

### Opnieuw beginnen

```bash
npm run db:reset
```

Maakt de database leeg en vult hem opnieuw met dezelfde fictieve data. **Stop eerst de dev-server** (Ctrl+C): de ingebouwde database kan maar door één proces tegelijk worden gebruikt.

### Tests

```bash
npm test          # Vitest, inclusief snapshot-tests op de Word- en PowerPoint-exports
npm run typecheck
```

### Optioneel: eigen Postgres

Wil je een echte Postgres gebruiken (bijvoorbeeld via Docker), kopieer dan `.env.example` naar `.env` en zet `DATABASE_URL`. Voorbeeld:

```bash
docker run -d --name competentiedb -p 5432:5432 \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=competentiedatabase postgres:17
cp .env.example .env   # en haal het # weg voor DATABASE_URL
npm run setup
```

## Demo als één HTML-bestand

Voor een snelle demo zonder server of database:

```bash
npm run demo:build   # schrijft dist/competentiedatabase-demo.html (ongeveer 1,5 MB)
```

Het bestand werkt los, ook als je het dubbelklikt. Je kunt profielen bekijken, zoeken met dezelfde filters, en een Word-CV downloaden. Wijzigen kan niet. PowerPoint zit er niet in, omdat de deck-template te groot is. De gegevens komen altijd uit de fictieve seed, nooit uit je lokale database. Na een wijziging in de app bouw je het bestand opnieuw en upload je het nieuwe bestand.

Op Netlify gaat dit vanzelf: koppel de GitHub-repo aan een Netlify-site, en `netlify.toml` zorgt dat elke push naar `main` de demo opnieuw bouwt en publiceert.

## Stack

Next.js (App Router), TypeScript, Tailwind + shadcn/ui, Drizzle ORM op Postgres/PGlite, Vitest. Exports vullen de Davinci-templates in `templates/` (JSZip + xmldom).

## Mappen

```
data/taxonomie.json   taxonomie (leidend voor competenties, vaardigheden en domeinen)
db/                   schema, migraties, seed en reset
app/                  pagina's: profielen, zoeken; app/export: downloads
demo/                 alleen-lezen demo (één HTML-bestand, scripts/build-demo.ts)
lib/export/           Word- en PowerPoint-export
templates/            opgeschoonde CV-templates (zonder echte data)
tests/                Vitest-tests
```

## Problemen?

- **Database is locked / PGlite-fout**: draait er nog een dev-server of een tweede terminal met `npm run dev`? Stop die en probeer opnieuw. Helpt dat niet: `npm run db:reset`.
- **Lege lijst met profielen**: `npm run setup` is nog niet gedraaid.
