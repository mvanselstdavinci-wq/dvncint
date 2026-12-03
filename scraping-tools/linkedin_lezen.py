#!/usr/bin/env python3
"""
linkedin_lezen.py — STAP 1 (inlezen): leest een LinkedIn-profiel en zet het om naar
hetzelfde standaardprofiel (JSON) als cv_lezen.py. Daarna werken de PowerPoint-tool
en de databasetool er direct mee.

Met toestemming, zonder scrapen:
    De medewerker slaat zijn eigen profiel op via LinkedIn > Profiel > Meer > Opslaan als PDF
    en levert die PDF aan. We halen niets op van linkedin.com zelf (scrapen is in strijd met
    de gebruiksvoorwaarden van LinkedIn); de export is dus tegelijk de toestemming.

Gebruik:
    python3 linkedin_lezen.py Profile.pdf -o profiel.json

Werkt met Engelse en Nederlandse exports (getest op een echte export). De export bevat
geen foto, geen telefoonnummer (tenzij ingevuld op LinkedIn) en maximaal 3 'Top Skills';
die vul je aan (zie "controleren" in de uitvoer).

Vereist: cv_lezen.py in dezelfde map, pip install pymupdf python-docx
"""
import argparse, json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cv_lezen import (regels_pdf, secties, items, normaliseer_periode, samenstellen,  # noqa: E402
                      EMAIL_RE, TEL_RE, LINKEDIN_RE, BULLET_RE)

# 'January 2024 - Present (1 year 11 months)', 'maart 2021 - heden (4 jaar 9 maanden)', '2018 - 2021 (3 years)'
DATUMREGEL = re.compile(r"^\s*(?:[^\W\d]+\.?\s+)?\d{4}\s*[-–]\s*(?:(?:[^\W\d]+\.?\s+)?\d{4}|present|heden|now)"
                        r"\s*(?:\(([^)]*)\))?\s*$", re.I)
# totale duur bij een werkgever met meerdere functies: '3 years 4 months', '5 jaar 2 maanden'
DUUR = re.compile(r"^\(?\s*(?:less than a year|minder dan een jaar|"
                  r"\d+\s+(?:years?|jaar|months?|maanden|maand)(?:\s+\d+\s+(?:months?|maanden|maand))?)\s*\)?$", re.I)
VOETTEKST = re.compile(r"^\s*(?:Page|Pagina)\s+\d+\s+(?:of|van)\s+\d+\s*$", re.I)


def is_grijs(r):
    c = r.get("color", 0)
    red, green, blue = (c >> 16) & 255, (c >> 8) & 255, c & 255
    return abs(red - green) < 12 and abs(green - blue) < 12 and 70 < red < 215


def lijst(regels, kolom, samenvoegen=True):
    """Zijbalk-lijst: elke regel is een item, tenzij de regel een afgebroken vervolg is: de vorige
    regel was (bijna) vol en het eerste woord van deze regel had er niet meer op gepast."""
    import pymupdf as fitz
    links, rechts = kolom
    res, vorige = [], None
    for r in regels:
        t = BULLET_RE.sub("", r["text"]).strip()
        if vorige is not None and samenvoegen:
            vol = (vorige["x1"] - links) >= 0.8 * (rechts - links)
            woord = (t.split() or [""])[0]
            # rechts = breedste regel op de pagina; de echte kolomrand ligt daar iets voorbij (+10%)
            past_nog = vorige["x1"] + fitz.get_text_length(" " + woord, "helv", r["size"]) <= rechts + 0.1 * (rechts - links)
            if t[:1].islower() or (vol and not past_nog and not vorige["text"].rstrip().endswith(")")):
                res[-1] += " " + t
                vorige = r
                continue
        res.append(t)
        vorige = r
    return res


def ervaring(regels, body):
    """LinkedIn-opbouw: [Werkgever] [totale duur] Functie / Datumregel / [Locatie] / Beschrijving."""
    n = len(regels)
    datums = [i for i, r in enumerate(regels) if DATUMREGEL.match(r["text"])]
    blokken, werkgever = [], None
    for d in datums:
        rol_i, start = d - 1, d - 1
        j = d - 2
        if j >= 0 and DUUR.match(regels[j]["text"]) and j - 1 >= 0:
            werkgever, start = regels[j - 1]["text"], j - 1
        elif j >= 0 and regels[j]["size"] > body + 0.3 and not DATUMREGEL.match(regels[j]["text"]):
            werkgever, start = regels[j]["text"], j
        blokken.append(dict(start=start, rol=regels[rol_i]["text"] if rol_i >= 0 else "", datum=d,
                            werkgever=werkgever))
    uit = []
    for k, b in enumerate(blokken):
        eind = blokken[k + 1]["start"] if k + 1 < len(blokken) else n
        oms = regels[b["datum"] + 1: eind]
        locatie = None
        if oms:
            t = oms[0]["text"].strip()
            if is_grijs(oms[0]) or (len(t) < 60 and not t.endswith((".", ":")) and not BULLET_RE.match(t)
                                    and ("," in t or len(t.split()) <= 3) and len(oms) > 1):
                locatie, oms = t, oms[1:]
        periode = re.sub(r"\s*\([^)]*\)\s*$", "", regels[b["datum"]]["text"]).strip()
        uit.append(dict(rol=b["rol"], organisatie=b["werkgever"], periode=normaliseer_periode(periode),
                        locatie=locatie, beschrijving=items(oms)))
    return uit


def opleiding(regels, body):
    """LinkedIn-opbouw: School / 'Graad, Richting · (2020 - 2022)'."""
    uit, cur = [], None
    for r in regels:
        t = r["text"].strip()
        if r["size"] > body + 0.3:
            cur = dict(instelling=t, regels=[]); uit.append(cur)
        elif cur is not None:
            cur["regels"].append(t)
    res = []
    for o in uit:
        tekst = " ".join(o["regels"])
        m = re.search(r"·?\s*\(([^)]*\d{4}[^)]*)\)\s*$", tekst)
        periode = normaliseer_periode(m.group(1)) if m else None
        graad = (tekst[:m.start()] if m else tekst).strip(" ·")
        res.append(dict(rol=graad or o["instelling"], organisatie=o["instelling"], periode=periode,
                        beschrijving=[]))
    return res


def lees_linkedin(pad):
    pad = Path(pad)
    regels, _ = regels_pdf(pad)
    regels = [r for r in regels if not VOETTEKST.match(r["text"])]
    sec, body, grootste = secties(regels, kopfactor=1.15)
    alle_tekst = "\n".join(r["text"] for r in regels)

    kop = sec.get("kop", [])
    naamregels = [r for r in kop if r["size"] >= grootste - 0.1]
    naam = re.sub(r"\s+", " ", " ".join(r["text"] for r in naamregels)).strip() or pad.stem
    # titels achter de naam ('Sanne de Vries, MSc') horen niet op de slide
    naam = re.sub(r",\s*(?:MSc|MBA|BSc|MA|BA|PhD|LLM|Drs\.?|Ir\.?|Mr\.?|RA|RC)\b.*$", "", naam, flags=re.I).strip()
    # kopregel = tekst onder de naam; de grijze regel daaronder is de woonplaats en hoort er niet bij
    headline = " ".join(r["text"] for r in kop
                        if r not in naamregels and r["size"] > body + 0.3 and not is_grijs(r)).strip()
    functie = re.split(r"\s+(?:at|bij|@)\s+", headline.split("|")[0].strip())[0].strip() or None

    # contact: afgebroken regels (lange URL's) weer aan elkaar plakken
    contact = ""
    for r in sec.get("contact", []):
        t = r["text"].strip()
        contact += ("" if contact.endswith(("-", "/", ".")) else "\n") + t
    email = (EMAIL_RE.findall(contact) or [None])[0]
    tel = (TEL_RE.findall(contact) or [None])[0]
    linkedin = (LINKEDIN_RE.findall(contact) or [None])[0]

    zijbalk = [r for r in regels if r["col"] == 0 and "linkedin.com" not in r["text"].lower()]
    kolom = (min((r["x0"] for r in zijbalk), default=0), max((r["x1"] for r in zijbalk), default=200))

    ervaring_ = ervaring(sec.get("ervaring", []), body)
    for e in ervaring_:
        e.pop("locatie", None)
    extra = ["LinkedIn-export: maximaal 3 'Top Skills' — vul expertise aan",
             "LinkedIn-export bevat geen foto — voeg zelf een pasfoto toe"]
    overig = {k[8:]: items(v) for k, v in sec.items() if k.startswith("overig")}
    for k in ("prijzen", "publicaties"):
        if sec.get(k):
            overig[k] = lijst(sec[k], kolom)

    return samenstellen(
        naam=naam, functie=functie, tel=tel, email=email, linkedin=linkedin, adres=None,
        over_mij=" ".join(items(sec.get("profiel", []))),
        expertise=lijst(sec.get("vaardigheden", []), kolom, samenvoegen=False),
        certificering=lijst(sec.get("certificering", []), kolom),
        ervaring=ervaring_, opleiding=opleiding(sec.get("opleiding", []), body),
        talen=lijst(sec.get("talen", []), kolom), overig=overig,
        bestand=pad.name, alle_tekst=alle_tekst, rubrieken=[k for k in sec if k != "kop"], extra=extra)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Lees een LinkedIn-export (PDF) naar een profiel (JSON)")
    ap.add_argument("pdf")
    ap.add_argument("-o", "--uit", default=None, help="JSON-bestand (standaard: naast de PDF)")
    a = ap.parse_args()
    uit = a.uit or str(Path(a.pdf).with_suffix(".json"))
    data = lees_linkedin(a.pdf)
    Path(uit).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Opgeslagen: {uit}")
    for c in data["controleren"]:
        print("  ! " + c)
