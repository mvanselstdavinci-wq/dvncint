import { FileDownIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { buildCvData, exportFileName } from "@/lib/export/cv-data";
import { renderWordCv } from "@/lib/export/word";
import { formatPeriod } from "@/lib/format";
import type { Profile } from "@/lib/profile";
import { TEMPLATE_ELEMENT_ID, type DemoProfile } from "./data";

// Word CV made in the browser with the same code as the app (lib/export). PowerPoint is not in the
// demo: the deck template is too large for a single HTML file.

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

let template: Uint8Array | undefined;
function wordTemplate() {
  template ??= Uint8Array.from(atob(document.getElementById(TEMPLATE_ELEMENT_ID)!.textContent!.trim()), (c) => c.charCodeAt(0));
  return template;
}

function save(data: Uint8Array, fileName: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([data as Uint8Array<ArrayBuffer>], { type: DOCX }));
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function ExportDialog({ profile }: { profile: DemoProfile }) {
  const [personal, setPersonal] = useState(false);
  const [selected, setSelected] = useState(() => new Set(profile.assignments.filter((a) => a.onCv).map((a) => a.id)));
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      // buildCvData does not use updatedAt, the only field that differs from Profile.
      const data = buildCvData(profile as unknown as Profile, { personalData: personal, assignmentIds: [...selected] });
      const result = await renderWordCv(data, { template: wordTemplate() });
      save(result.buffer, exportFileName(data.name, "docx"));
      if (result.warnings.length) toast.warning(`CV gemaakt. Past niet in het template: ${result.warnings.join(", ")}`);
      else toast.success("CV gemaakt");
    } catch (error) {
      console.error(error);
      toast.error("Export mislukt");
    } finally {
      setBusy(false);
    }
  }

  const toggle = (id: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm">
          <FileDownIcon /> CV maken
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>CV maken</DialogTitle>
          <DialogDescription>Het CV bevat alleen wat in het profiel staat.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Formaat</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="formaat" checked readOnly />
              Word (Davinci template CV 1.0)
            </label>
            <label className="text-muted-foreground flex items-center gap-2 text-sm">
              <input type="radio" name="formaat" disabled />
              PowerPoint-slide (CV-deck v2): alleen in de volledige versie
            </label>
          </fieldset>
          <div className="flex items-center gap-2">
            <Checkbox id="persoonsgegevens" checked={personal} onCheckedChange={(c) => setPersonal(c === true)} />
            <Label htmlFor="persoonsgegevens" className="font-normal">
              Persoonsgegevens tonen (geboortedatum, woonplaats, e-mail, telefoon)
            </Label>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Inzetten ({selected.size} gekozen)</legend>
            {profile.assignments.length === 0 && <p className="text-muted-foreground text-sm">Geen inzetten.</p>}
            <div className="grid max-h-56 gap-2 overflow-y-auto">
              {profile.assignments.map((a) => (
                <div key={a.id} className="flex items-start gap-2">
                  <Checkbox id={`inzet-${a.id}`} checked={selected.has(a.id)} onCheckedChange={(c) => toggle(a.id, c === true)} />
                  <Label htmlFor={`inzet-${a.id}`} className="grid gap-0.5 font-normal">
                    <span>
                      {a.role} @ {a.project.showClientName ? a.project.client : a.project.anonymousDescription}
                    </span>
                    <span className="text-muted-foreground text-xs">{formatPeriod(a.startDate, a.endDate)}</span>
                  </Label>
                </div>
              ))}
            </div>
          </fieldset>
        </div>
        <DialogFooter>
          <Button onClick={download} disabled={busy}>
            {busy ? "Bezig…" : "Downloaden"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
