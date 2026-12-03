# Scraping tools: CV en LinkedIn inlezen

Twee scripts zetten een CV of LinkedIn-export om naar één standaardprofiel (`profiel.json`).
De app maakt daarna het CV in Word of PowerPoint uit de database. De stap daartussen,
`profiel.json` in de database zetten, bestaat nog niet in de app.

```
CV (PDF/Word) ──► cv_lezen.py ───────┐
                                     ├──► profiel.json ──► [import: nog te bouwen] ──► database ──► lib/export ──► CV (.docx / .pptx)
LinkedIn-PDF ──► linkedin_lezen.py ──┘
```

| Script | Invoer | Uitvoer |
| --- | --- | --- |
| `cv_lezen.py` | CV als PDF of Word (`.docx`/`.dotx`); een LinkedIn-export wordt herkend en doorgegeven | `profiel.json`, optioneel uitgeknipte pasfoto |
| `linkedin_lezen.py` | LinkedIn-profiel opgeslagen als PDF | `profiel.json` |

Beide scripts werken met vaste regels, zonder AI: voorspelbaar en controleerbaar. Wat een mens moet
nalopen, staat in het profiel onder `controleren`. De scripts gebruiken elkaar, dus laat ze in dezelfde map staan.

## Gebruik

```bash
cd scraping-tools
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt   # pymupdf, python-docx, Pillow

python3 cv_lezen.py "CV - Naam.pdf" -o profiel.json --foto pasfoto.png
python3 linkedin_lezen.py Profile.pdf -o profiel.json
```

Zonder `-o` komt de JSON naast het bronbestand. Na het opslaan print het script de punten uit `controleren`.

## Testen

`testbestanden/` bevat alleen verzonnen personen en bedrijven, gemaakt door `testbestanden/maak_testbestanden.py`:

| Bestand | Wat het test |
| --- | --- |
| `cv_lotte_vermeer.pdf` | CV met zijbalk (twee kolommen) en pasfoto |
| `cv_lotte_vermeer.docx` | Hetzelfde CV in Word, met kopstijlen en opsommingen |
| `linkedin_daan_hofstede.pdf` | Nagemaakte LinkedIn-export: zijbalk, twee pagina's, meerdere functies bij één werkgever |

```bash
python3 testbestanden/maak_testbestanden.py   # bestanden opnieuw maken
python3 -m unittest test_lezen.py -v          # 14 tests
python3 cv_lezen.py testbestanden/linkedin_daan_hofstede.pdf -o /tmp/profiel.json
```

Je eigen LinkedIn-profiel testen kan ook: sla het op als PDF en draai `linkedin_lezen.py` erop. Commit die PDF
en de JSON niet; de `.gitignore` houdt ze buiten de repo.

## 1. CV-scraper (`cv_lezen.py`)

Werkwijze:

1. **Tekst en opmaak per regel ophalen.** PDF via PyMuPDF (lettergrootte, vet, kleur, positie);
   Word via python-docx (alinea's, tabellen kolom voor kolom, en de koptekst waar vaak contactgegevens staan).
2. **Kolommen herkennen.** Veel CV's hebben een zijbalk. Het script zoekt de breedste lege verticale strook
   tussen 20% en 80% van de paginabreedte en leest elke kolom apart. Woorden op dezelfde hoogte worden samengevoegd.
3. **Rubrieken herkennen** aan Nederlandse en Engelse kopteksten (lijst `RUBRIEKEN`): profiel, contact,
   ervaring, opleiding, vaardigheden, certificering, talen, hobby, nevenactiviteiten, referenties, prijzen,
   publicaties. Een regel telt als kop als hij in die lijst staat én groter, vet of in hoofdletters is.
   Onbekende vette koppen worden `overig: <kop>`.
4. **Per rubriek ontleden.**
   - Werkervaring en opleiding (`entries`): kopregel → functie en organisatie (gesplitst op `|`, `–`, `bij`, `at`, `@`, komma),
     periode (regex op datums, `heden`/`present`), beschrijving als zinnen.
   - Vaardigheden: categorie met ingesprongen inhoud → `Categorie: inhoud`; komma-lijsten worden losse items.
   - Overige rubrieken: afgebroken regels worden weer samengevoegd tot items.
5. **Kopgegevens.** Naam = grootste tekst. Functie = de regel onder de naam (geen diploma), anders de eerste functie
   uit werkervaring. E-mail, telefoon, LinkedIn-URL en postcode worden alleen uit kop en contact gehaald, niet uit referenties.
6. **Pasfoto** (met `--foto`): de bovenste, ongeveer vierkante afbeelding (PDF, uitgeknipt op 300 dpi) of de
   grootste vierkante afbeelding in het Word-bestand.
7. **Profiel samenstellen** (`samenstellen`, zie hieronder) en de controlepunten toevoegen.

`profiel_van()` is de ene ingang: een `.json` wordt direct gelezen, een LinkedIn-export gaat naar
`linkedin_lezen.py`, al het andere naar `lees()`. Een LinkedIn-export herkent het script aan `(LinkedIn)` of
`Page 1 of N` plus een `linkedin.com/in/`-link op pagina 1.

Beperkingen: `.doc` eerst opslaan als `.docx`; gescande PDF's (alleen beeld, geen tekst) worden niet gelezen.

## 2. LinkedIn-scraper (`linkedin_lezen.py`)

Dit script haalt **niets** op van linkedin.com: scrapen is in strijd met de gebruiksvoorwaarden van LinkedIn.
De medewerker slaat het eigen profiel op via *LinkedIn > Profiel > Meer > Opslaan als PDF* en levert die PDF aan.
Die export is meteen de toestemming.

Werkwijze (hergebruikt `regels_pdf`, `secties`, `items` en `samenstellen` uit `cv_lezen.py`):

1. PDF inlezen, voetteksten `Page x of y` / `Pagina x van y` weghalen; koppen herkennen met een lagere drempel (1,15× de tekstgrootte).
2. **Naam** = grootste tekst, titels erachter (`MSc`, `MBA`, `Drs.` …) eraf. **Functie** = de headline onder de naam,
   tot `|` of `at`/`bij`/`@`. De grijze regel eronder (woonplaats) telt niet mee.
3. **Contact**: afgebroken regels (lange URL's) weer aan elkaar, dan e-mail, telefoon en LinkedIn-URL.
4. **Ervaring** volgens de vaste LinkedIn-opbouw: `[Werkgever] [totale duur] Functie / Datumregel / [Locatie] / Beschrijving`.
   Meerdere functies bij één werkgever worden herkend aan de totale duur (`3 years 4 months`, `5 jaar 2 maanden`).
   Locatie wordt weggelaten.
5. **Opleiding**: `School` / `Graad, Richting · (2020 - 2022)`.
6. **Zijbalk** (top skills, certificeringen, talen, prijzen, publicaties): elke regel is een item, tenzij de vorige regel
   vol was en het eerste woord er niet meer op paste.

Werkt met Engelse en Nederlandse exports. De export bevat geen foto, meestal geen telefoonnummer en maximaal 3
top skills; daarom zet het script die punten altijd in `controleren`.

## 3. Het standaardprofiel (`profiel.json`)

Beide scripts leveren via `samenstellen()` hetzelfde formaat, zodat de volgende stap niet hoeft te weten waar de gegevens vandaan komen.

| Veld | Inhoud |
| --- | --- |
| `naam`, `functie`, `mobiel`, `email` | Kopgegevens |
| `over_mij` | Profieltekst |
| `expertise` | Lijst vaardigheden |
| `certificering` | Lijst certificaten en cursussen |
| `opdrachten` | Per werkervaring één regel: `Rol – Organisatie (periode): beschrijving.` |
| `foto` | Pad naar de pasfoto, of `null` |
| `niet_op_slide.opleiding` | `[{rol, organisatie, periode, beschrijving[]}]` |
| `niet_op_slide.ervaring_gestructureerd` | Werkervaring als `[{rol, organisatie, periode, beschrijving[]}]` |
| `niet_op_slide.talen`, `nevenactiviteiten`, `hobby` | Lijsten |
| `niet_op_slide.linkedin`, `adres`, `referenties_aanwezig`, `overig` | Overige gegevens |
| `controleren` | Wat een mens moet nalopen (zie hieronder) |
| `bron` | `bestand`, `taal` (`nl`/`en`), gevonden `rubrieken` |

Vaste controlepunten: functieniveau bij Davinci invullen; e-mail die geen Davinci-adres is; geen telefoon;
geen profieltekst; Engelstalige bron (vertalen); meer dan 4 opdrachten (kies de relevantste); onbekende rubrieken;
geen pasfoto gevonden.

## 4. Conversie: van profiel naar database

**Status: nog niet gebouwd.** Het oude script `cv_naar_database.py` van de Confluence-pagina "CV Creatie" is
bewust niet meegenomen; de app neemt de import over. Hieronder de koppeling die een import moet maken
naar het schema in `db/schema.ts`:

| `profiel.json` | Database (`db/schema.ts`) | Let op |
| --- | --- | --- |
| `naam` | `employee.name` | |
| `functie` | `employee.roleTitle` | `employee.jobLevel` (verplicht) zelf kiezen |
| `email`, `mobiel` | `employee.email`, `employee.phone` | |
| `over_mij` | `employee.intro` | Max 600 tekens |
| `foto` | `employee.photoPath` | Bestand naar de fotomap van de app |
| `niet_op_slide.adres` | `employee.city` | Alleen de woonplaats |
| `niet_op_slide.ervaring_gestructureerd[]` | `project` + `assignment` | `rol` → `role`, `organisatie` → `project.client`, `beschrijving` → `activities`; periode omzetten naar `startDate`/`endDate`; `engagementType` en `showClientName`/`anonymousDescription` zelf invullen |
| `niet_op_slide.opleiding[]` | `education` | `rol` → `title`, `organisatie` → `institution`, periode → `startDate`/`endDate` |
| `certificering[]` | `training` | `year` is verplicht en staat niet altijd in het CV |
| `expertise[]` | `software_skill` of `skill_level` | Vakvaardigheden moeten op de taxonomie worden gemapt (niveau 1–4); software als vrije tekst |

Verplichte velden die een CV niet levert: `jobLevel`, `primaryTeam`, `availableHoursPerWeek`. Een import moet die dus laten invullen.

## 5. Conversie: van database naar CV (in de app)

Dit deel bestaat al (`lib/export/`, F3 en F4 in `SPEC.md`). Een CV bevat alleen wat in de database staat; er wordt niets verzonnen.

1. `service.ts` — routes `app/export/cv` en `app/export/deck` lezen de opties (`formaat` docx/pptx, `persoonsgegevens`, `inzet`),
   laden het profiel en loggen elke export in `cv_export`.
2. `cv-data.ts` — `buildCvData()` kiest en formatteert: inzetten met `onCv` (of de gekozen), nieuwste eerst;
   anonieme klantomschrijving als `showClientName` uit staat; opleidingen en trainingen nieuwste eerst;
   expertise = alle vakvaardigheden, sterkste eerst, met specialisaties; persoonsgegevens alleen als de optie aan staat.
3. `word.ts` — vult `templates/cv.dotx` (Davinci template CV 1.0). Max 5 software skills en 4 trainingen per tekstvak;
   werkervaring loopt door naar een volgende pagina.
4. `pptx.ts` — kloont per profiel de CV-slide uit `templates/cv-deck.pptx` (layout "1_Tekst volledige breedte") en vult de placeholders.
   Max 7 regels expertise, 10 opdrachten, 8 trainingen; wat niet past komt als waarschuwing terug.
   Voor een deck van meerdere profielen blijven de intro-slides en de disclaimer staan.

## Privacy

- Gebruik CV's en LinkedIn-exports van collega's alleen met hun toestemming.
- Commit **nooit** echte CV's, LinkedIn-exports, gegenereerde profielen of foto's. De `.gitignore` blokkeert die bestandstypen in `scraping-tools/`.
- Alleen fictieve testbestanden horen in `testbestanden/`.

Bron: de code van de Confluence-pagina "CV Creatie". Vanaf nu is deze map de bron.
