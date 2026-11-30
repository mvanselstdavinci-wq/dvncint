# Davinci competentiedatabase

Interne tool om per Davinci-collega vaardigheden, ervaring en beschikbaarheid vast te leggen, mensen te vinden voor projecten en CV's te maken in Word en PowerPoint. Lees altijd eerst `SPEC.md`.

## Regels

- Sandbox: alleen fictieve data, via het seed-script. Nooit echte persoonsgegevens, echte CV's of het CV-deck committen.
- `data/taxonomie.json` is leidend voor competenties, vaardigheden en domeinen. Geen vrije-tekst vaardigheden.
- CV-exports bevatten alleen wat in de database staat. Niets verzinnen of aanvullen.
- Persoonsgegevens (geboortedatum, woonplaats, telefoon) staan standaard níet op een export.
- UI-teksten in het Nederlands; code, commentaar en commits in het Engels.
- Per feature: eerst plan (plan mode), dan bouwen, dan tests, dan commit. Eén feature per commit.
- Vraag bij twijfel over scope of een open beslissing (SPEC.md hoofdstuk 8) eerst, en bouw niet op aannames.

## Stack

- Next.js (App Router), TypeScript, Tailwind + shadcn/ui
- Postgres (lokaal via Docker of Supabase) met Drizzle ORM
- Word-export: docxtemplater op `templates/cv.docx`; PDF via LibreOffice (headless)
- PowerPoint-export: pptxgenjs, layout nagebouwd volgens `templates/cv-slide.md`
- Tests: Vitest; snapshot-tests op de gegenereerde exports

## Structuur

```
/data/taxonomie.json   taxonomie (leidend)
/db/schema.ts          Drizzle-schema volgens SPEC.md hoofdstuk 4
/db/seed.ts            20 fictieve collega's, deterministisch
/templates/            CV-templates (zonder echte data)
/app/                  pagina's: profielen, zoeken, export
/lib/export/           word.ts, pptx.ts
```

## Commando's

- `npm run dev` — app lokaal
- `npm run db:reset` — database leeg en opnieuw seeden. Zonder `DATABASE_URL` draait de database lokaal via PGlite in `.data/pglite`; stop dan eerst de dev-server (één proces tegelijk).
- `npm test` — tests
