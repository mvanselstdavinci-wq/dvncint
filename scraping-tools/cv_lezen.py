#!/usr/bin/env python3
"""
cv_lezen.py — STAP 1 (inlezen): leest een CV (PDF of Word) en zet het om naar
één standaardprofiel (JSON). Dat profiel is de invoer voor de PowerPoint-tool
(cv_naar_powerpoint.py) en de databasetool (cv_naar_database.py).
Een LinkedIn-export wordt automatisch herkend en doorgegeven aan linkedin_lezen.py.

Gebruik:
    python3 cv_lezen.py "CV - Naam.pdf" -o profiel.json [--foto foto.png]

Vereist: pip install pymupdf python-docx

Werkwijze (geen AI, puur regels — voorspelbaar en controleerbaar):
 1. Tekst + opmaak per regel ophalen (lettergrootte, vet, positie).
 2. Kolommen herkennen (veel CV's hebben een zijbalk) en per kolom lezen.
 3. Rubrieken herkennen aan de kopteksten die NL/EN CV's gebruiken
    (Profiel/Over mij, Werkervaring, Opleiding, Vaardigheden, Certificaten, …).
 4. Per rubriek de inhoud ontleden (functie | organisatie, periode, beschrijving).
 5. Mappen op de slide: naam, functie, mobiel, email, over_mij, expertise,
    certificering, opdrachten, foto. Wat niet op de slide past (opleiding,
    talen, referenties, adres) komt onder "niet_op_slide".
 6. "controleren" somt op wat een mens moet nalopen (taal, functie, e-mail, …).
"""
import argparse, json, re, sys, unicodedata
from collections import Counter
from pathlib import Path

# ---------------------------------------------------------------- rubrieken
RUBRIEKEN = {
    "profiel": ["profiel", "persoonlijk profiel", "over mij", "about me", "about", "profile",
                "summary", "samenvatting", "introductie", "personal profile", "stukje over jezelf",
                "professional summary"],
    "contact": ["contact", "contactgegevens", "persoonsgegevens", "persoonlijke gegevens", "personalia",
                "persoonlijke informatie", "personal details", "personal information", "gegevens"],
    "ervaring": ["werkervaring", "ervaring", "experience", "work experience", "professional experience",
                 "loopbaan", "employment", "employment history", "opdrachten", "projecten", "projects",
                 "relevante ervaring", "stages", "stage", "internships", "carriere", "career",
                 "werkervaring en projecten", "relevant experience"],
    "opleiding": ["opleiding", "opleidingen", "education", "academic background", "studie",
                  "opleiding en cursussen", "opleidingen en cursussen"],
    "vaardigheden": ["vaardigheden", "skills", "competenties", "competencies", "expertise", "kennis",
                     "ict vaardigheden", "ict-vaardigheden", "software", "tools", "kerncompetenties",
                     "key skills", "kennis en vaardigheden", "vaardigheden en competenties",
                     "technical skills", "hard skills", "soft skills", "kwaliteiten",
                     "top skills", "belangrijkste vaardigheden", "top vaardigheden"],
    "certificering": ["certificaten", "certificering", "certificeringen", "certifications", "certificates",
                      "cursussen", "trainingen", "courses", "cursussen en trainingen",
                      "cursussen en certificaten", "cursussen & certificaten", "licenses", "training",
                      "licenses & certifications", "certificaten en trainingen"],
    "talen": ["talen", "talenkennis", "languages", "language skills"],
    "hobby": ["hobby's", "hobbys", "hobby", "interesses", "interests", "hobbies",
              "hobby's en interesses"],
    "nevenactiviteiten": ["nevenactiviteiten", "vrijwilligerswerk", "volunteer", "volunteering",
                          "extracurricular", "extracurricular activities", "nevenfuncties"],
    "referenties": ["referenties", "references", "referees"],
    "prijzen": ["honors-awards", "honors & awards", "prijzen en onderscheidingen", "prijzen", "awards",
                "onderscheidingen"],
    "publicaties": ["publications", "publicaties"],
}

MAANDEN = (r"jan(uari|uary)?|feb(ruari|ruary)?|mrt|maart|mar(ch)?|apr(il)?|mei|may|jun[ie]?|jul[iy]?|"
           r"aug(ustus|ust)?|sep(t(ember)?)?|okt(ober)?|oct(ober)?|nov(ember)?|dec(ember)?")
DATUM = rf"(?:(?:{MAANDEN})\.?\s+)?(?:\d{{1,2}}[/-])?(?:19|20)\d{{2}}(?:/(?:19|20)?\d{{2}})?"
EIND = r"(?:heden|nu|present|now|current|huidig|today|" + DATUM + ")"
PERIODE_RE = re.compile(rf"({DATUM})\s*(?:-|–|—|tot|to|t/m)\s*({EIND})|\b({DATUM})\b", re.I)
EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
TEL_RE = re.compile(r"(?:\+31|0031|\b0)[ -]?(?:\(0\))?[ -]?(?:6|[1-9]\d)[ -]?(?:\d[ -]?){7,8}\b|\+\d[\d -]{8,14}\d")
LINKEDIN_RE = re.compile(r"(?:https?://)?(?:www\.)?linkedin\.com/in/[\w%-]+/?", re.I)
BULLET_RE = re.compile(r"^\s*[•●○◦▪■□►▶‣∙·\-–*✓✔]\s*")


def norm(t):
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode().lower()
    t = re.sub(r"[^a-z' &/-]", "", t).replace("&", "en").replace("/", " ")
    return re.sub(r"\s+", " ", t).strip(" :-")


SYNONIEMEN = {norm(s): r for r, lst in RUBRIEKEN.items() for s in lst}


def rubriek_van(text):
    n = norm(text)
    if not n or len(n) > 40:
        return None
    return SYNONIEMEN.get(n)


# ---------------------------------------------------------------- inlezen
def regels_pdf(pad):
    import pymupdf as fitz
    doc = fitz.open(pad)
    regels, fotos = [], []
    for pnr, page in enumerate(doc):
        W = page.rect.width
        ruw = []
        for b in page.get_text("dict")["blocks"]:
            if b["type"] == 1:
                x0, y0, x1, y1 = b["bbox"]
                fotos.append((pnr, (x0, y0, x1, y1)))
                continue
            for l in b["lines"]:
                sp = [s for s in l["spans"] if s["text"].strip()]
                if not sp:
                    continue
                txt = "".join(s["text"] for s in l["spans"]).replace("\xa0", " ").strip()
                hoofd = max(sp, key=lambda s: len(s["text"]))
                x0, y0, x1, y1 = l["bbox"]
                ruw.append(dict(text=txt, size=round(hoofd["size"], 1), bold=bool(hoofd["flags"] & 16)
                                or "bold" in hoofd["font"].lower() or "semibold" in hoofd["font"].lower(),
                                color=hoofd.get("color", 0), x0=x0, x1=x1, y0=y0, y1=y1, page=pnr))
        # kolommen: zoek de breedste (vrijwel) lege verticale strook tussen 20% en 80% van de breedte;
        # een enkele regel die over de rand loopt (bv. een lange URL) mag de strook niet blokkeren
        bezet = [0] * (int(W) + 1)
        for r in ruw:
            for x in range(max(0, int(r["x0"])), min(int(W), int(r["x1"])) + 1):
                bezet[x] += 1
        drempel = max(1, len(ruw) // 30)
        beste, start = (0, None), None
        for x in range(int(W * 0.2), int(W * 0.8)):
            if bezet[x] <= drempel:
                start = x if start is None else start
                if x - start > beste[0]:
                    beste = (x - start, (start + x) / 2)
            else:
                start = None
        splits = beste[1] if beste[0] >= 8 else None
        for r in ruw:
            r["col"] = 0 if splits is None or r["x0"] < splits else 1
        # woorden op dezelfde hoogte in dezelfde kolom samenvoegen (uitgevulde tekst)
        ruw.sort(key=lambda r: (r["col"], round(r["y0"] / 3), r["x0"]))
        samen = []
        for r in ruw:
            v = samen[-1] if samen else None
            if v and v["col"] == r["col"] and abs(v["y0"] - r["y0"]) < 2.5 and r["x0"] - v["x1"] < 40 \
                    and abs(v["size"] - r["size"]) < 0.6:
                v["text"] += " " + r["text"]; v["x1"] = r["x1"]
            else:
                samen.append(dict(r))
        samen.sort(key=lambda r: (r["col"], r["y0"]))
        regels += samen
    return regels, (doc, fotos)


def regels_docx(pad):
    import docx
    from docx.table import Table
    from docx.text.paragraph import Paragraph
    d = docx.Document(pad)
    regels = []

    def para(p, col):
        t = p.text.replace("\xa0", " ").strip()
        if not t:
            return
        runs = [r for r in p.runs if r.text.strip()]
        size = next((r.font.size.pt for r in runs if r.font.size), None)
        if size is None and p.style is not None and p.style.font.size:
            size = p.style.font.size.pt
        kop = p.style is not None and (p.style.name.lower().startswith(("heading", "kop", "title", "titel")))
        bold = kop or (runs and all(r.bold or (r.style and r.style.font.bold) for r in runs))
        regels.append(dict(text=t, size=(size or 11) + (4 if kop else 0), bold=bool(bold),
                           x0=0, x1=100, y0=len(regels), y1=len(regels) + 1, page=0, col=col,
                           bullet=p.style is not None and "list" in p.style.name.lower()))

    def blok(el, col=0):
        for kind in el.iter_inner_content() if hasattr(el, "iter_inner_content") else []:
            if isinstance(kind, Paragraph):
                para(kind, col)
            elif isinstance(kind, Table):
                for ci, column in enumerate(kind.columns):   # tabel-layout: kolom voor kolom
                    seen = set()
                    for cell in column.cells:
                        if id(cell._tc) in seen:
                            continue
                        seen.add(id(cell._tc)); blok(cell, col * 10 + ci)
    blok(d)
    for s in d.sections:                     # contactgegevens staan vaak in de kop
        for p in s.header.paragraphs:
            para(p, -1)
    regels.sort(key=lambda r: (r["col"], r["y0"]))
    return regels, d


def foto_pdf(bron, uit):
    doc, fotos = bron
    kandidaten = []
    for pnr, (x0, y0, x1, y1) in fotos:
        w, h = x1 - x0, y1 - y0
        if w < 40 or h < 40 or not 0.6 < w / h < 1.6:
            continue
        kandidaten.append((y0 + pnr * 10000, pnr, (x0, y0, x1, y1)))
    if not kandidaten:
        return None
    _, pnr, bbox = min(kandidaten)                       # bovenste vierkant-achtige afbeelding
    import pymupdf as fitz
    doc[pnr].get_pixmap(clip=fitz.Rect(bbox), dpi=300).save(uit)
    return uit


def foto_docx(d, uit):
    beelden = [r.target_part for r in d.part.rels.values() if "image" in r.reltype]
    if not beelden:
        return None
    from io import BytesIO
    from PIL import Image
    best = None
    for b in beelden:
        try:
            im = Image.open(BytesIO(b.blob))
        except Exception:
            continue
        w, h = im.size
        if w >= 100 and h >= 100 and 0.6 < w / h < 1.6 and (best is None or w * h > best.size[0] * best.size[1]):
            best = im
    if best is None:
        return None
    best.convert("RGB").save(uit)
    return uit


# ---------------------------------------------------------------- structuur
def secties(regels, kopfactor=1.3):
    tel = Counter()
    for r in regels:
        tel[r["size"]] += len(r["text"])
    body = tel.most_common(1)[0][0] if tel else 10
    grootste = max((r["size"] for r in regels), default=body)

    def is_kop(r):
        t = r["text"].strip()
        return bool(rubriek_van(t)) and not t.endswith(".") and (
            r["size"] >= body * kopfactor or r["bold"] or (t.isupper() and len(t) > 3))
    kopmaten = [r["size"] for r in regels if is_kop(r)]
    kopmaat = min(kopmaten) if kopmaten else body * kopfactor

    out = {}           # rubriek -> list[regel]
    huidig = {}        # per kolom de actieve rubriek
    for r in regels:
        rub = rubriek_van(r["text"]) if is_kop(r) else None
        if r["size"] >= grootste - 0.1 and grootste > body * 1.5:
            huidig[r["col"]] = "kop"                    # de naam
        elif rub:
            huidig[r["col"]] = rub; out.setdefault(rub, []); continue
        elif (r["size"] >= kopmaat - 0.3 and r["size"] > body * 1.2 and r["bold"] and len(r["text"]) < 40
              and not PERIODE_RE.search(r["text"])):
            huidig[r["col"]] = "overig: " + r["text"].strip(); out.setdefault(huidig[r["col"]], []); continue
        out.setdefault(huidig.get(r["col"], "kop"), []).append(r)
    return out, body, grootste


def items(regels, body=None):
    """Voeg afgebroken regels samen tot items/zinnen."""
    if not regels:
        return []
    breedte = max(r["x1"] for r in regels) - min(r["x0"] for r in regels)
    links = min(r["x0"] for r in regels)
    res, vorige = [], None
    for r in regels:
        t = BULLET_RE.sub("", r["text"]).strip()
        nieuw = (vorige is None or BULLET_RE.match(r["text"]) or r.get("bullet")
                 or vorige["text"].rstrip().endswith((".", ")", "!", "?", ":"))
                 or re.search(r"(?:19|20)\d{2}\)?$", vorige["text"].strip())
                 or ((vorige["x1"] - links) < 0.9 * breedte and t[:1].isupper()
                     and abs(r["x0"] - vorige["x0"]) < 3))
        if r["x1"] == 100:                      # docx: elke alinea is compleet
            nieuw = True
        if nieuw:
            res.append(t)
        elif re.search(r"[^\W\d]-$", res[-1]) and t[:1].islower():   # afgebroken woord: 'tailor-' + 'made'
            res[-1] += t
        else:
            res[-1] += " " + t
        vorige = r
    return [re.sub(r"\s+", " ", x).strip() for x in res if x.strip()]


def vaardigheden(regels):
    """Categorie + ingesprongen inhoud → 'Categorie: inhoud'; anders losse items."""
    if not regels:
        return []
    links = min(r["x0"] for r in regels)
    res = []
    for r in regels:
        t = BULLET_RE.sub("", r["text"]).strip()
        if r["x0"] - links > 5 and res:
            sep = ": " if not res[-1].endswith((":", ",")) and ":" not in res[-1] else " "
            res[-1] += sep + t
        else:
            res.append(t)
    uit = []
    for x in res:                            # 'Excel, SQL, Power BI' op één regel → los
        if ":" not in x and x.count(",") >= 2 and len(x) < 120:
            uit += [s.strip() for s in x.split(",") if s.strip()]
        else:
            uit.append(re.sub(r"\s+", " ", x))
    return uit


def entries(regels, body):
    """Werkervaring/opleiding: kopregel(s) + periode + beschrijving."""
    res, cur = [], None
    for r in regels:
        t = r["text"].strip()
        per = PERIODE_RE.search(t)
        alleen_periode = per and len(t) - len(per.group(0)) < 6
        kop = (r["bold"] or r["size"] > body + 0.4) and not BULLET_RE.match(t) and len(t) < 110
        if (kop and not alleen_periode) and (cur is None or cur["regels"] or cur["periode"]):
            cur = dict(kop=[t], periode=None, regels=[]); res.append(cur)
            if per and not alleen_periode:
                cur["periode"] = per.group(0)
        elif alleen_periode and cur is not None and not cur["periode"]:
            cur["periode"] = per.group(0)
            rest = t.replace(per.group(0), "").strip(" |,-–")
            if rest: cur["kop"].append(rest)
        elif cur is None:
            cur = dict(kop=[t], periode=per.group(0) if per else None, regels=[]); res.append(cur)
        elif not cur["regels"] and (kop or r["size"] > body + 0.2) and not BULLET_RE.match(t):
            cur["kop"].append(t)
        else:
            cur["regels"].append(r)
    uit = []
    for e in res:
        koppen = [k.replace(e["periode"] or "@@", "").strip(" |,-–") for k in e["kop"]]
        koppen = [k for k in koppen if k]
        if len(koppen) >= 2:
            delen = koppen
        else:
            k = koppen[0] if koppen else ""
            for sep in (r"\s+[|•·]\s+", r"\s+[–—-]\s+", r"\s+(?:at|bij|@)\s+", r",\s+"):
                delen = [d.strip() for d in re.split(sep, k, maxsplit=1) if d.strip()]
                if len(delen) > 1:
                    break
        uit.append(dict(rol=delen[0] if delen else "", organisatie=" – ".join(delen[1:]) or None,
                        periode=normaliseer_periode(e["periode"]), beschrijving=items(e["regels"])))
    return uit


def normaliseer_periode(p):
    if not p:
        return None
    p = re.sub(r"\s*(?:-|–|—|tot|to|t/m)\s*", " – ", p.strip())
    p = re.sub(r"\b(present|now|current|today|nu)\b", "heden", p, flags=re.I)
    delen = p.split(" – ")
    return delen[0] if len(delen) == 2 and delen[0] == delen[1] else p   # 'maart 2026 – maart 2026' → 'maart 2026'


def taal(tekst):
    w = re.findall(r"[a-z]+", tekst.lower())
    en = sum(x in {"the", "and", "of", "with", "to", "for", "in", "on"} for x in w)
    nl = sum(x in {"de", "het", "en", "van", "een", "met", "voor", "op", "bij"} for x in w)
    return "en" if en > nl else "nl"


# ---------------------------------------------------------------- hoofdlogica
def samenstellen(*, naam, functie, tel, email, linkedin, adres, over_mij, expertise, certificering,
                 ervaring, opleiding, talen=(), neven=(), hobby=(), overig=None, referenties=False,
                 bestand="", alle_tekst="", foto=None, foto_gezocht=False, rubrieken=(), extra=()):
    """Bouwt het standaardprofiel. Elke inleestool (CV, LinkedIn, …) levert dit formaat op,
    zodat de PowerPoint- en databasetool niet hoeven te weten waar de gegevens vandaan komen."""
    controleren = list(extra)
    controleren.append("functie: vul je functieniveau bij Davinci in (bron gaf: %s)" % (functie or "niets"))
    if email and not email.lower().endswith("@davinci-conclusion.nl"):
        controleren.append(f"email: {email} is geen Davinci-adres")
    if not tel:
        controleren.append("mobiel: geen telefoonnummer gevonden")
    if not over_mij:
        controleren.append("over_mij: geen profieltekst gevonden — zelf schrijven")

    opdrachten = []
    for e in ervaring:
        kop_e = e["rol"] + (f" – {e['organisatie']}" if e["organisatie"] else "") + \
                (f" ({e['periode']})" if e["periode"] else "")
        zinnen = [b if b.endswith((".", "!", "?")) else b + "." for b in e["beschrijving"]]
        opdrachten.append(kop_e + (": " + " ".join(zinnen) if zinnen else ""))

    if taal(alle_tekst) == "en":
        controleren.append("taal: bron is Engelstalig — teksten nog naar het Nederlands vertalen")
    if len(opdrachten) > 4:
        controleren.append(f"opdrachten: {len(opdrachten)} gevonden — kies de 3-4 meest relevante voor de slide")
    for k in (overig or {}):
        if k not in ("prijzen", "publicaties"):
            controleren.append(f"onbekende rubriek '{k}' — zie niet_op_slide")
    if foto_gezocht and not foto:
        controleren.append("foto: geen pasfoto gevonden")

    return {
        "naam": naam, "functie": functie, "mobiel": tel, "email": email,
        "over_mij": over_mij, "expertise": list(expertise), "certificering": list(certificering),
        "opdrachten": opdrachten, "foto": foto,
        "niet_op_slide": {
            "opleiding": opleiding,
            "ervaring_gestructureerd": ervaring,
            "talen": list(talen), "nevenactiviteiten": list(neven), "hobby": list(hobby),
            "linkedin": linkedin, "adres": adres,
            "referenties_aanwezig": bool(referenties),
            "overig": overig or {},
        },
        "controleren": controleren,
        "bron": {"bestand": bestand, "taal": taal(alle_tekst), "rubrieken": list(rubrieken)},
    }


def lees(pad, foto_uit=None):
    """Leest een gewoon CV (PDF of Word)."""
    pad = Path(pad)
    if pad.suffix.lower() == ".pdf":
        regels, bron = regels_pdf(pad)
    elif pad.suffix.lower() in (".docx", ".dotx"):
        regels, bron = regels_docx(pad)
    else:
        sys.exit("Alleen .pdf en .docx worden ondersteund (zet .doc eerst om naar .docx).")
    sec, body, grootste = secties(regels)
    alle_tekst = "\n".join(r["text"] for r in regels)

    # naam: grootste tekst (eventueel over twee regels)
    kop = sec.get("kop", [])
    naamregels = [r for r in regels if r["size"] >= grootste - 0.1]
    naam = " ".join(r["text"] for r in naamregels) if naamregels and grootste > body * 1.5 else \
        (kop[0]["text"] if kop else pad.stem)
    naam = re.sub(r"\s+", " ", naam).strip()
    ondertitel = " ".join(r["text"] for r in kop if r not in naamregels and r["size"] > body
                          and not EMAIL_RE.search(r["text"]) and not TEL_RE.search(r["text"])) or None

    # contact: alleen uit kop/contact (niet uit referenties!)
    contact_tekst = "\n".join(r["text"] for k in ("kop", "contact") for r in sec.get(k, []))
    if not contact_tekst.strip():
        contact_tekst = "\n".join(r["text"] for k, v in sec.items() if k != "referenties" for r in v)
    email = (EMAIL_RE.findall(contact_tekst) or [None])[0]
    tel = (TEL_RE.findall(contact_tekst) or [None])[0]
    linkedin = (LINKEDIN_RE.findall(contact_tekst) or [None])[0]
    adres = next((r["text"] for r in sec.get("contact", []) + kop
                  if re.search(r"\b\d{4}\s?[A-Z]{2}\b", r["text"])), None)

    ervaring = entries(sec.get("ervaring", []), body)
    opleiding = entries(sec.get("opleiding", []), body)

    functie = ondertitel if ondertitel and not re.search(r"\b(msc|bsc|ma|ba|hbo|wo|mbo|master|bachelor)\b",
                                                         ondertitel, re.I) else None
    if not functie and ervaring:
        functie = ervaring[0]["rol"]

    foto = None
    if foto_uit:
        foto = foto_pdf(bron, foto_uit) if pad.suffix.lower() == ".pdf" else foto_docx(bron, foto_uit)

    return samenstellen(
        naam=naam, functie=functie, tel=tel, email=email, linkedin=linkedin, adres=adres,
        over_mij=" ".join(items(sec.get("profiel", []))),
        expertise=vaardigheden(sec.get("vaardigheden", [])),
        certificering=items(sec.get("certificering", [])),
        ervaring=ervaring, opleiding=opleiding,
        talen=items(sec.get("talen", [])), neven=items(sec.get("nevenactiviteiten", [])),
        hobby=items(sec.get("hobby", [])),
        overig={**{k[8:]: items(v) for k, v in sec.items() if k.startswith("overig")},
                **{k: items(sec[k]) for k in ("prijzen", "publicaties") if sec.get(k)}},
        referenties=sec.get("referenties"), bestand=pad.name, alle_tekst=alle_tekst,
        foto=foto, foto_gezocht=bool(foto_uit), rubrieken=[k for k in sec if k != "kop"])


def is_linkedin_export(pad):
    """Herkent een LinkedIn 'Opslaan als PDF'-export aan de vaste kenmerken op pagina 1."""
    if Path(pad).suffix.lower() != ".pdf":
        return False
    import pymupdf as fitz
    tekst = fitz.open(pad)[0].get_text()
    return "(LinkedIn)" in tekst or bool(re.search(r"\b(Page|Pagina) 1 (of|van) \d+", tekst)
                                          and "linkedin.com/in/" in tekst.lower())


def profiel_van(pad, foto_uit=None):
    """Eén ingang voor alle bronnen: profiel-JSON, LinkedIn-export of gewoon CV."""
    pad = Path(pad)
    if pad.suffix.lower() == ".json":
        return json.loads(pad.read_text(encoding="utf-8"))
    if is_linkedin_export(pad):
        from linkedin_lezen import lees_linkedin
        return lees_linkedin(pad)
    return lees(pad, foto_uit)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Lees een CV (PDF/DOCX) of LinkedIn-PDF naar een profiel (JSON)")
    ap.add_argument("cv")
    ap.add_argument("-o", "--uit", default=None, help="JSON-bestand (standaard: naast het CV)")
    ap.add_argument("--foto", default=None, help="pad voor de uitgeknipte pasfoto (png)")
    a = ap.parse_args()
    uit = a.uit or str(Path(a.cv).with_suffix(".json"))
    data = profiel_van(a.cv, a.foto)
    Path(uit).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Opgeslagen: {uit}")
    for c in data["controleren"]:
        print("  ! " + c)
