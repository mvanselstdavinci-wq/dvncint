#!/usr/bin/env python3
"""
Generates the fictitious test files for the CV tools. Every person, company and address
here is made up; never replace them with real data.

    python3 testbestanden/maak_testbestanden.py

Writes into this folder:
  cv_lotte_vermeer.pdf      two-column CV with a sidebar and a photo
  cv_lotte_vermeer.docx     the same CV as a Word document
  linkedin_daan_hofstede.pdf  imitates a LinkedIn "Save to PDF" export (sidebar, 2 pages, footer)
"""
from io import BytesIO
from pathlib import Path

import pymupdf as fitz

HIER = Path(__file__).resolve().parent
GRIJS = (0.45, 0.45, 0.45)
ZWART = (0, 0, 0)


class Pen:
    """Writes lines top-down in one column and wraps long text at the column width."""

    def __init__(self, page, x, y, breedte):
        self.page, self.x, self.y, self.breedte = page, x, y, breedte

    def regel(self, tekst, size=10.5, bold=False, kleur=ZWART, na=4, inspring=0):
        font = "hebo" if bold else "helv"
        woorden, regel = tekst.split(), ""
        for w in woorden:
            proef = (regel + " " + w).strip()
            if fitz.get_text_length(proef, font, size) > self.breedte - inspring and regel:
                self._schrijf(regel, size, font, kleur, inspring)
                regel = w
            else:
                regel = proef
        if regel:
            self._schrijf(regel, size, font, kleur, inspring)
        self.y += na

    def _schrijf(self, tekst, size, font, kleur, inspring):
        self.y += size * 1.25
        self.page.insert_text((self.x + inspring, self.y), tekst, fontsize=size, fontname=font, color=kleur)

    def ruimte(self, n):
        self.y += n


def pasfoto():
    from PIL import Image, ImageDraw
    im = Image.new("RGB", (240, 240), (205, 220, 235))
    d = ImageDraw.Draw(im)
    d.ellipse((70, 40, 170, 140), fill=(150, 170, 190))
    d.ellipse((30, 150, 210, 300), fill=(150, 170, 190))
    buf = BytesIO()
    im.save(buf, "PNG")
    return buf.getvalue()


# ---------------------------------------------------------------- fictitious CV
CV = dict(
    naam="Lotte Vermeer",
    functie="Business Analist",
    tel="06 12345678",
    email="lotte.vermeer@example.com",
    adres="Voorbeeldstraat 12, 3811 AB Amersfoort",
    profiel=("Business analist met acht jaar ervaring in de financiele sector. Ik vertaal wensen van "
             "gebruikers naar heldere requirements en houd overzicht in complexe veranderprojecten."),
    vaardigheden=["Requirements analyse", "Procesmodellering (BPMN)", "Scrum", "SQL", "Stakeholdermanagement"],
    certificaten=["Professional Scrum Master I (2021)", "BiSL Foundation (2019)"],
    ervaring=[
        ("Senior Business Analist", "Fictieve Bank N.V.", "jan 2022 - heden",
         ["Analyse van het hypotheekproces en opstellen van user stories voor het nieuwe acceptatiesysteem.",
          "Begeleiden van drie scrumteams bij refinement."]),
        ("Business Analist", "Voorbeeld Verzekeringen", "mrt 2018 - dec 2021",
         ["Procesmodellen opgesteld voor de schadeafhandeling.", "Testscenario's geschreven met de business."]),
    ],
    opleiding=[("MSc Bedrijfskunde", "Universiteit van Nergenshuizen", "2012 - 2017")],
    talen=["Nederlands (moedertaal)", "Engels (vloeiend)"],
)


def cv_pdf(pad):
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    page.draw_rect(fitz.Rect(0, 0, 190, 842), color=None, fill=(0.93, 0.95, 0.97))
    page.insert_image(fitz.Rect(35, 40, 155, 160), stream=pasfoto())

    z = Pen(page, 25, 175, 150)                       # sidebar
    z.regel("Contact", 13, bold=True, na=6)
    z.regel(CV["tel"], 9.5)
    z.regel(CV["email"], 9.5)
    z.regel(CV["adres"], 9.5, na=14)
    z.regel("Vaardigheden", 13, bold=True, na=6)
    for v in CV["vaardigheden"]:
        z.regel(v, 9.5)
    z.ruimte(10)
    z.regel("Certificaten", 13, bold=True, na=6)
    for c in CV["certificaten"]:
        z.regel(c, 9.5)
    z.ruimte(10)
    z.regel("Talen", 13, bold=True, na=6)
    for t in CV["talen"]:
        z.regel(t, 9.5)

    h = Pen(page, 220, 30, 345)                       # main column
    h.regel(CV["naam"], 24, bold=True, na=2)
    h.regel(CV["functie"], 13, kleur=GRIJS, na=18)
    h.regel("Profiel", 13, bold=True, na=6)
    h.regel(CV["profiel"], 10, na=16)
    h.regel("Werkervaring", 13, bold=True, na=6)
    for rol, org, periode, regels in CV["ervaring"]:
        h.regel(f"{rol} | {org}", 10.5, bold=True, na=1)
        h.regel(periode, 10, kleur=GRIJS, na=3)
        for r in regels:
            h.regel("• " + r, 10, na=1)
        h.ruimte(10)
    h.regel("Opleiding", 13, bold=True, na=6)
    for titel, inst, periode in CV["opleiding"]:
        h.regel(f"{titel} | {inst}", 10.5, bold=True, na=1)
        h.regel(periode, 10, kleur=GRIJS, na=3)
    doc.save(pad)


def cv_docx(pad):
    import docx
    from docx.shared import Pt
    d = docx.Document()
    p = d.add_paragraph()
    r = p.add_run(CV["naam"]); r.bold = True; r.font.size = Pt(24)
    p = d.add_paragraph()
    r = p.add_run(CV["functie"]); r.font.size = Pt(14)
    d.add_paragraph(f"{CV['tel']} | {CV['email']}")
    d.add_paragraph(CV["adres"])
    d.add_heading("Profiel", level=1)
    d.add_paragraph(CV["profiel"])
    d.add_heading("Werkervaring", level=1)
    for rol, org, periode, regels in CV["ervaring"]:
        p = d.add_paragraph(); r = p.add_run(f"{rol} | {org}"); r.bold = True
        d.add_paragraph(periode)
        for x in regels:
            d.add_paragraph(x, style="List Bullet")
    d.add_heading("Opleiding", level=1)
    for titel, inst, periode in CV["opleiding"]:
        p = d.add_paragraph(); r = p.add_run(f"{titel} | {inst}"); r.bold = True
        d.add_paragraph(periode)
    d.add_heading("Vaardigheden", level=1)
    d.add_paragraph(", ".join(CV["vaardigheden"]))
    d.add_heading("Certificaten", level=1)
    for c in CV["certificaten"]:
        d.add_paragraph(c, style="List Bullet")
    d.save(pad)


# ---------------------------------------------------------------- fictitious LinkedIn export
LI = dict(
    naam="Daan Hofstede, MSc",
    headline="Product Owner at Fictief Pensioenfonds | Agile | Data",
    plaats="Utrecht, Utrecht, Netherlands",
    email="daan.hofstede@example.com",
    url="www.linkedin.com/in/daan-hofstede-voorbeeld",
    skills=["Product Management", "Agile Methodologies", "Stakeholder Management"],
    talen=["Dutch (Native or Bilingual)", "English (Full Professional)"],
    certs=["Professional Scrum Product Owner I", "Prince2 Foundation"],
    summary=("Product owner with a background in data analysis. I help teams turn complex pension "
             "regulations into simple digital services for participants."),
    ervaring=[
        ("Fictief Pensioenfonds", "3 years 4 months", [
            ("Product Owner", "January 2024 - Present (1 year 11 months)", "Utrecht, Netherlands",
             "Responsible for the participant portal and its roadmap. Works with two development teams."),
            ("Data Analyst", "August 2022 - December 2023 (1 year 5 months)", "Utrecht, Netherlands",
             "Built dashboards on contribution data for the board."),
        ]),
        ("Voorbeeld Consultancy", None, [
            ("Junior Consultant", "September 2019 - July 2022 (2 years 11 months)", "Amsterdam, Netherlands",
             "Advised insurers on reporting processes."),
        ]),
    ],
    opleiding=[("Universiteit van Nergenshuizen", "Master of Science - MSc, Econometrics · (2017 - 2019)")],
)


def linkedin_pdf(pad):
    doc = fitz.open()

    def nieuwe_pagina(nr):
        page = doc.new_page(width=595, height=842)
        page.draw_rect(fitz.Rect(0, 0, 190, 842), color=None, fill=(0.95, 0.95, 0.95))
        page.insert_text((270, 820), f"Page {nr} of 2", fontsize=9, fontname="helv", color=GRIJS)
        return page

    page = nieuwe_pagina(1)
    z = Pen(page, 25, 30, 150)
    z.regel("Contact", 13, na=6)
    z.regel(LI["email"], 10.5)
    z.regel(LI["url"] + " (LinkedIn)", 10.5, na=14)
    z.regel("Top Skills", 13, na=6)
    for s in LI["skills"]:
        z.regel(s, 10.5)
    z.ruimte(10)
    z.regel("Languages", 13, na=6)
    for t in LI["talen"]:
        z.regel(t, 10.5)
    z.ruimte(10)
    z.regel("Certifications", 13, na=6)
    for c in LI["certs"]:
        z.regel(c, 10.5)

    h = Pen(page, 220, 30, 345)
    h.regel(LI["naam"], 26, na=2)
    h.regel(LI["headline"], 12, na=2)
    h.regel(LI["plaats"], 10.5, kleur=GRIJS, na=16)
    h.regel("Summary", 15.75, na=6)
    h.regel(LI["summary"], 10.5, na=16)
    h.regel("Experience", 15.75, na=6)
    for werkgever, duur, functies in LI["ervaring"]:
        h.regel(werkgever, 12, na=1)
        if duur:
            h.regel(duur, 10.5, kleur=GRIJS, na=2)
        for rol, datum, plaats, oms in functies:
            h.regel(rol, 10.5, na=1)
            h.regel(datum, 10.5, kleur=GRIJS, na=1)
            h.regel(plaats, 10.5, kleur=GRIJS, na=2)
            h.regel(oms, 10.5, na=10)

    page = nieuwe_pagina(2)                            # education continues on page 2, as in real exports
    h = Pen(page, 220, 30, 345)
    h.regel("Education", 15.75, na=6)
    for school, regel in LI["opleiding"]:
        h.regel(school, 12, na=1)
        h.regel(regel, 10.5, na=10)
    doc.save(pad)


if __name__ == "__main__":
    cv_pdf(HIER / "cv_lotte_vermeer.pdf")
    cv_docx(HIER / "cv_lotte_vermeer.docx")
    linkedin_pdf(HIER / "linkedin_daan_hofstede.pdf")
    print("Testbestanden aangemaakt in", HIER)
