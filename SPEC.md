# SPEC — Davinci competentiedatabase (sandbox)

Versie 0.1 · 30 november 2026 · Maxim van Selst en Jermo van Katwijk

## 1. Doel

Eén plek waar per Davinci-collega vaardigheden, ervaring en beschikbaarheid staan. Daarmee:

1. vind je snel wie past bij een project of aanvraag;
2. maak je met één klik een CV in Word (Davinci template CV 1.0) of als PowerPoint-slide (CV-deck v2).

Het vervangt het handmatige proces op de Confluence-pagina's "CV Actueel houden" en "Klant CV".

## 2. Scope sandbox (klaar op 18 december 2026)

**Wel**

- Profielen bekijken en bewerken
- Zoeken en filteren op vaardigheid, niveau, team, domein en beschikbaarheid
- CV-export naar Word en PDF
- CV-export naar PowerPoint: één slide per profiel, of een deck met intro en disclaimer
- Testdata: 20 verzonnen collega's met de echte indeling (niveaus, teams, vaardigheden)

**Niet (volgt in de MVP)**

- Inloggen en rollen
- Echte persoonsgegevens
- CV's inlezen met AI
- Automatisch matchen op een aanvraag
- Koppeling met planning of urenregistratie

## 3. Gebruikers

| Rol | Wat doet die | In sandbox |
| --- | --- | --- |
| Medewerker | Houdt eigen profiel en projecten bij, maakt eigen CV | Ja (iedereen kan alles) |
| Teamlead | Zoekt mensen voor projecten, beoordeelt functiehuis-competenties | Ja |
| Vaardigheden-coach | Valideert niveau van vakvaardigheden | Alleen als veld |
| Beheerder | Beheert de taxonomie | Taxonomie staat in `data/taxonomie.json` |

## 4. Datamodel

Velden met * zijn verplicht. Alles in de sandbox is fictief.

**medewerker**

| Veld | Type | Toelichting |
| --- | --- | --- |
| id* | uuid | |
| naam* | tekst | |
| functieniveau* | enum | Junior Consultant, Senior Consultant, Managing Consultant, Principal Consultant, Director, Extern |
| rol_titel | tekst | Zoals op het CV, bv. "Business Analist" |
| primair_team* | enum | ECH, Hypotheken, KNB Beheer, KNB Projecten, Discovery |
| overige_teams | enum[] | Zelfde lijst |
| intro | tekst (max 600 tekens) | Korte introductie voor het CV, 2–3 zinnen |
| foto | bestand | |
| email, telefoon | tekst | |
| woonplaats, geboortedatum | tekst, datum | Optioneel; standaard níet op het CV (zie 6) |
| beschikbaar_uren_per_week* | getal | Contracturen minus vaste verplichtingen |
| laatst_bijgewerkt | datum | Automatisch; basis voor herinneringen in de MVP |

**competentie_score** (functiehuis, 19 competenties)

| Veld | Type | Toelichting |
| --- | --- | --- |
| medewerker_id*, competentie_id* | ref | competentie_id uit taxonomie, laag `functiehuis` |
| score* | 1–5 | |
| beoordeeld_door, datum | tekst, datum | Teamlead, in het evaluatiegesprek |

**vaardigheid_niveau** (vakvaardigheden)

| Veld | Type | Toelichting |
| --- | --- | --- |
| medewerker_id*, vaardigheid_id* | ref | Laag `vakvaardigheden` |
| niveau* | 1–4 | Zie taxonomie |
| specialisaties | tekst[] | Uit de lijst per vaardigheid, bv. "PMO" |
| gevalideerd_door, datum | tekst, datum | Vaardigheden-coach |

**domeinkennis**

| Veld | Type | Toelichting |
| --- | --- | --- |
| medewerker_id*, domein_id* | ref | Laag `domeinkennis` |
| niveau* | 1–3 | |

**project**

| Veld | Type | Toelichting |
| --- | --- | --- |
| id* | uuid | |
| klant* | tekst | Echte naam, intern |
| klantnaam_tonen* | ja/nee | Mag de naam op een CV? |
| anonieme_omschrijving | tekst | Gebruikt als klantnaam_tonen = nee, bv. "Grote Nederlandse bank" |
| domein_id | ref | |
| omschrijving | tekst | Waar ging het project over |

**inzet** (een medewerker op een project)

| Veld | Type | Toelichting |
| --- | --- | --- |
| medewerker_id*, project_id* | ref | |
| rol* | tekst | bv. "Projectleider" |
| start* | datum | |
| eind | datum | Leeg = heden |
| uren_per_week | getal | Telt mee in bezetting zolang eind leeg of in de toekomst |
| inzetvorm* | enum | `uitvoerend` of `adviserend` |
| werkzaamheden* | tekst | Wat deed je |
| resultaat | tekst | Wat leverde het op |
| vaardigheden | ref[] | Welke vakvaardigheden zijn ingezet |
| op_cv | ja/nee | Standaard ja |

**opleiding**: titel*, instelling*, start, eind, omschrijving
**training**: titel*, jaar*, type (`certificering` of `cursus`)
**software_skill**: naam*
**cv_export** (log): medewerker_id, formaat (`docx`, `pdf`, `pptx`), opties, datum

**Afgeleid**

- `bezette_uren` = som van `uren_per_week` over lopende inzetten
- `vrije_uren` = `beschikbaar_uren_per_week` − `bezette_uren`

## 5. Functionaliteit en acceptatiecriteria

**F1 — Profiel**
- Je ziet alle gegevens van een medewerker op één pagina, inclusief vrije uren.
- Je kunt elk veld uit hoofdstuk 4 bewerken en inzetten toevoegen, wijzigen en verwijderen.
- Vaardigheden en domeinen kies je uit de taxonomie; vrije tekst kan alleen bij specialisaties.

**F2 — Zoeken**
- Filters: vakvaardigheid met minimumniveau, domein, team, functieniveau, minimaal aantal vrije uren.
- Filters combineren met EN.
- Resultaat: lijst met naam, niveau, team, de gevraagde vaardigheden met niveau, en vrije uren. Sorteerbaar op vrije uren en niveau.

**F3 — CV in Word**
- Vanuit een profiel maak je een `.docx` en een `.pdf` in de Davinci-look.
- Opties per export: persoonsgegevens aan/uit (standaard uit), welke inzetten erop komen (standaard alle met `op_cv = ja`).
- Werkervaring en opleidingen staan op volgorde, nieuwste eerst, en lopen door naar pagina 2 als dat nodig is.
- Bij `klantnaam_tonen = nee` staat de anonieme omschrijving op het CV.

**F4 — CV in PowerPoint**
- Vanuit een profiel maak je één slide in de layout van het CV-deck.
- Vanuit de zoekresultaten maak je een deck van meerdere profielen, met de intro-slides en de disclaimer uit het CV-deck.

**F5 — Testdata**
- Een script vult de database met 20 verzonnen collega's, verdeeld over alle teams en niveaus, elk met 2–6 inzetten.
- Opnieuw draaien geeft dezelfde data.

## 6. Veldkoppeling CV-templates

**Word (Davinci template CV 1.0)**

| Blok in template | Bron |
| --- | --- |
| Foto | medewerker.foto |
| Naam Achternaam | medewerker.naam |
| Rol / titel | medewerker.rol_titel, anders functieniveau |
| Introductie | medewerker.intro |
| Werkervaring (herhaalbaar) | inzet: start–eind, rol @ klant (of anonieme omschrijving), werkzaamheden + resultaat |
| Persoonlijke gegevens | geboortedatum, woonplaats, email, telefoon — alleen als optie aan |
| Competenties (labels) | **Besluit nodig**: vaste kernwaarden (Effectief, Ondernemend, Verbindend, Innovatief, Duurzaam) of eigen top-5 vakvaardigheden |
| Software skills | software_skill |
| Opleidingen (herhaalbaar) | opleiding: start–eind, titel @ instelling, omschrijving |
| Trainingen & cursussen | training: jaar, titel |

Het huidige template bestaat uit losse tekstvakken met een vast aantal blokken (6 werkervaring, 2 opleidingen). Het wordt opnieuw opgebouwd met tabellen en herhaalbare blokken, in dezelfde look.

**PowerPoint (CV-deck v2, layout "1_Tekst volledige breedte")**

| Plek op slide | Bron |
| --- | --- |
| Foto (links boven) | medewerker.foto |
| Naam (links) | medewerker.naam |
| Functie (links) | functieniveau of rol_titel |
| Email (links onder) | medewerker.email |
| Intro (boven, volle breedte) | medewerker.intro |
| Vaardigheden (midden links, max 7 regels) | vakvaardigheden met niveau ≥ 3, plus specialisaties |
| Ervaring (onder, max 10 regels) | meest recente inzetten: klant (of anoniem) en rol |

## 7. Regels

- Alleen fictieve data in de sandbox. Het CV-deck en echte CV's komen niet in de repo.
- De taxonomie in `data/taxonomie.json` is leidend; geen vrije-tekst vaardigheden.
- Een CV bevat alleen wat in de database staat. Er wordt niets verzonnen of aangevuld.
- Persoonsgegevens (geboortedatum, woonplaats, telefoon) staan standaard níet op een export.

## 8. Open beslissingen

| Vraag | Wie beslist | Nodig voor |
| --- | --- | --- |
| Competentie-labels op het CV: vaste kernwaarden of eigen top-5? | Leidinggevende / teamleads | F3 |
| Zijn de 6 vakvaardigheden compleet (zie taxonomie, voorstel "Afsprakenstelsels")? | Coaches | Testdata |
| Horen persoonsgegevens op een klant-CV? | Leidinggevende | F3 |
| Waar wordt beschikbaarheid nu bijgehouden? | Teamleads | MVP |
