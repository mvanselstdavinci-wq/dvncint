"use client";

import { FileDownIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { downloadExport } from "@/lib/download";

export type ExportAssignment = { id: string; label: string; period: string; onCv: boolean };

/** CV export from a profile (F3/F4): format, personal data, which assignments. */
export function ExportDialog({ employeeId, assignments }: { employeeId: string; assignments: ExportAssignment[] }) {
  const [format, setFormat] = useState<"docx" | "pptx">("docx");
  const [personal, setPersonal] = useState(false);
  const [selected, setSelected] = useState(() => new Set(assignments.filter((a) => a.onCv).map((a) => a.id)));
  const [busy, setBusy] = useState(false);

  async function download() {
    const params = new URLSearchParams({ formaat: format });
    if (personal) params.set("persoonsgegevens", "1");
    for (const id of selected) params.append("inzet", id);
    setBusy(true);
    try {
      const result = await downloadExport(`/export/cv/${employeeId}?${params}`);
      if (!result.ok) toast.error(result.message);
      else if (result.warnings.length) toast.warning(`CV gemaakt. Past niet in het template: ${result.warnings.join(", ")}`);
      else toast.success("CV gemaakt");
    } catch {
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
            {(
              [
                ["docx", "Word (Davinci template CV 1.0)"],
                ["pptx", "PowerPoint-slide (CV-deck v2)"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex items-center gap-2 text-sm">
                <input type="radio" name="formaat" value={value} checked={format === value} onChange={() => setFormat(value)} />
                {label}
              </label>
            ))}
          </fieldset>
          <div className="flex items-center gap-2">
            <Checkbox id="persoonsgegevens" checked={personal} onCheckedChange={(c) => setPersonal(c === true)} />
            <Label htmlFor="persoonsgegevens" className="font-normal">
              Persoonsgegevens tonen ({format === "docx" ? "geboortedatum, woonplaats, e-mail, telefoon" : "mobiel nummer"})
            </Label>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Inzetten ({selected.size} gekozen)</legend>
            {assignments.length === 0 && <p className="text-muted-foreground text-sm">Geen inzetten.</p>}
            <div className="grid max-h-56 gap-2 overflow-y-auto">
              {assignments.map((a) => (
                <div key={a.id} className="flex items-start gap-2">
                  <Checkbox id={`inzet-${a.id}`} checked={selected.has(a.id)} onCheckedChange={(c) => toggle(a.id, c === true)} />
                  <Label htmlFor={`inzet-${a.id}`} className="grid gap-0.5 font-normal">
                    <span>{a.label}</span>
                    <span className="text-muted-foreground text-xs">{a.period}</span>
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
