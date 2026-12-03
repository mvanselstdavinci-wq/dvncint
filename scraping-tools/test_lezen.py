#!/usr/bin/env python3
"""
Tests for cv_lezen.py and linkedin_lezen.py on the fictitious files from
testbestanden/maak_testbestanden.py (generated fresh into a temp folder).

    python3 -m unittest test_lezen.py -v
"""
import sys
import tempfile
import unittest
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
sys.path.insert(0, str(HIER / "testbestanden"))

import maak_testbestanden as maak  # noqa: E402
from cv_lezen import is_linkedin_export, profiel_van  # noqa: E402

VELDEN = {"naam", "functie", "mobiel", "email", "over_mij", "expertise", "certificering",
          "opdrachten", "foto", "niet_op_slide", "controleren", "bron"}


class Basis(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.map = Path(cls.tmp.name)
        maak.cv_pdf(cls.map / "cv.pdf")
        maak.cv_docx(cls.map / "cv.docx")
        maak.linkedin_pdf(cls.map / "linkedin.pdf")

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()


class CvPdf(Basis):
    def setUp(self):
        self.p = profiel_van(self.map / "cv.pdf", str(self.map / "foto.png"))

    def test_standaardprofiel(self):
        self.assertEqual(set(self.p), VELDEN)

    def test_kopgegevens(self):
        self.assertEqual(self.p["naam"], "Lotte Vermeer")
        self.assertEqual(self.p["functie"], "Business Analist")
        self.assertEqual(self.p["mobiel"], "06 12345678")
        self.assertEqual(self.p["email"], "lotte.vermeer@example.com")
        self.assertTrue(self.p["over_mij"].startswith("Business analist met acht jaar"))

    def test_zijbalk(self):
        self.assertEqual(self.p["expertise"], maak.CV["vaardigheden"])
        self.assertEqual(self.p["certificering"], maak.CV["certificaten"])
        self.assertEqual(self.p["niet_op_slide"]["talen"], maak.CV["talen"])

    def test_werkervaring(self):
        erv = self.p["niet_op_slide"]["ervaring_gestructureerd"]
        self.assertEqual([(e["rol"], e["organisatie"], e["periode"]) for e in erv], [
            ("Senior Business Analist", "Fictieve Bank N.V.", "jan 2022 – heden"),
            ("Business Analist", "Voorbeeld Verzekeringen", "mrt 2018 – dec 2021"),
        ])
        self.assertEqual(len(erv[0]["beschrijving"]), 2)
        self.assertTrue(self.p["opdrachten"][0].startswith("Senior Business Analist – Fictieve Bank N.V. (jan 2022 – heden): "))

    def test_opleiding(self):
        o = self.p["niet_op_slide"]["opleiding"]
        self.assertEqual((o[0]["rol"], o[0]["organisatie"], o[0]["periode"]),
                         ("MSc Bedrijfskunde", "Universiteit van Nergenshuizen", "2012 – 2017"))

    def test_pasfoto(self):
        self.assertTrue(Path(self.p["foto"]).is_file())

    def test_controleren(self):
        self.assertTrue(any(c.startswith("email:") for c in self.p["controleren"]))
        self.assertFalse(any(c.startswith("taal:") for c in self.p["controleren"]))


class CvWord(Basis):
    def test_zelfde_inhoud_als_pdf(self):
        p = profiel_van(self.map / "cv.docx")
        self.assertEqual(p["naam"], "Lotte Vermeer")
        self.assertEqual(p["functie"], "Business Analist")
        self.assertEqual(p["email"], "lotte.vermeer@example.com")
        self.assertEqual(p["expertise"], maak.CV["vaardigheden"])
        self.assertEqual([e["organisatie"] for e in p["niet_op_slide"]["ervaring_gestructureerd"]],
                         ["Fictieve Bank N.V.", "Voorbeeld Verzekeringen"])
        self.assertEqual(p["niet_op_slide"]["adres"], maak.CV["adres"])


class LinkedIn(Basis):
    def setUp(self):
        self.p = profiel_van(self.map / "linkedin.pdf")

    def test_herkend_als_linkedin(self):
        self.assertTrue(is_linkedin_export(self.map / "linkedin.pdf"))
        self.assertFalse(is_linkedin_export(self.map / "cv.pdf"))

    def test_kopgegevens(self):
        self.assertEqual(set(self.p), VELDEN)
        self.assertEqual(self.p["naam"], "Daan Hofstede")              # 'MSc' stripped
        self.assertEqual(self.p["functie"], "Product Owner")           # headline up to 'at'
        self.assertEqual(self.p["email"], "daan.hofstede@example.com")
        self.assertEqual(self.p["niet_op_slide"]["linkedin"], maak.LI["url"])
        self.assertIsNone(self.p["mobiel"])

    def test_zijbalk(self):
        self.assertEqual(self.p["expertise"], maak.LI["skills"])
        self.assertEqual(self.p["certificering"], maak.LI["certs"])
        self.assertEqual(self.p["niet_op_slide"]["talen"], maak.LI["talen"])

    def test_meerdere_functies_bij_een_werkgever(self):
        erv = self.p["niet_op_slide"]["ervaring_gestructureerd"]
        self.assertEqual([(e["rol"], e["organisatie"], e["periode"]) for e in erv], [
            ("Product Owner", "Fictief Pensioenfonds", "January 2024 – heden"),
            ("Data Analyst", "Fictief Pensioenfonds", "August 2022 – December 2023"),
            ("Junior Consultant", "Voorbeeld Consultancy", "September 2019 – July 2022"),
        ])
        # location line is not part of the description
        self.assertEqual(erv[0]["beschrijving"], [maak.LI["ervaring"][0][2][0][3]])

    def test_opleiding_op_pagina_2(self):
        o = self.p["niet_op_slide"]["opleiding"]
        self.assertEqual((o[0]["rol"], o[0]["organisatie"], o[0]["periode"]),
                         ("Master of Science - MSc, Econometrics", "Universiteit van Nergenshuizen", "2017 – 2019"))

    def test_controleren(self):
        c = " ".join(self.p["controleren"])
        for verwacht in ("Top Skills", "geen foto", "mobiel:", "Engelstalig"):
            self.assertIn(verwacht, c)


if __name__ == "__main__":
    unittest.main()
