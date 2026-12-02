import { readFile } from "node:fs/promises";

// Committed templates, generated from the originals by scripts/make-templates.ts.
export const WORD_TEMPLATE_PATH = "templates/cv.dotx";
export const DECK_TEMPLATE_PATH = "templates/cv-deck.pptx";

// Layout of the CV slide in the deck ("1_Tekst volledige breedte").
export const DECK_LAYOUT = "slideLayout3.xml";

export function readWordTemplate() {
  return readFile(WORD_TEMPLATE_PATH);
}
