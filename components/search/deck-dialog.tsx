"use client";

import { PresentationIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { downloadExport } from "@/lib/download";

/** Deck from search results (F4): intro slides, one CV slide per person, disclaimer. */
export function DeckDialog({ people }: { people: { id: string; name: string }[] }) {
  const [selected, setSelected] = useState(() => new Set(people.map((p) => p.id)));
  const [personal, setPersonal] = useState(false);
  const [busy, setBusy] = useState(false);

  async function download() {
    const params = new URLSearchParams();
    for (const p of people) if (selected.has(p.id)) params.append("medewerker", p.id);
    if (personal) params.set("persoonsgegevens", "1");
    setBusy(true);
    try {
      const result = await downloadExport(`/export/deck?${params}`);
      if (!result.ok) toast.error(result.message);
      else if (result.warnings.length) toast.warning(`Deck gemaakt. Past niet op de slide: ${result.warnings.join(", ")}`);
      else toast.success("Deck gemaakt");
    } catch {
      toast.error("Export mislukt");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={people.length === 0}>
          <PresentationIcon /> Deck maken
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>CV-deck maken</DialogTitle>
          <DialogDescription>Met de intro-slides en de disclaimer uit het CV-deck. Eén slide per medewerker.</DialogDescription>
        </DialogHeader>
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Medewerkers ({selected.size} gekozen)</legend>
          <div className="grid max-h-64 gap-2 overflow-y-auto">
            {people.map((p) => (
              <div key={p.id} className="flex items-center gap-2">
                <Checkbox
                  id={`deck-${p.id}`}
                  checked={selected.has(p.id)}
                  onCheckedChange={(c) =>
                    setSelected((s) => {
                      const next = new Set(s);
                      if (c === true) next.add(p.id);
                      else next.delete(p.id);
                      return next;
                    })
                  }
                />
                <Label htmlFor={`deck-${p.id}`} className="font-normal">
                  {p.name}
                </Label>
              </div>
            ))}
          </div>
        </fieldset>
        <div className="flex items-center gap-2">
          <Checkbox id="deck-persoonsgegevens" checked={personal} onCheckedChange={(c) => setPersonal(c === true)} />
          <Label htmlFor="deck-persoonsgegevens" className="font-normal">
            Mobiel nummer tonen
          </Label>
        </div>
        <DialogFooter>
          <Button onClick={download} disabled={busy || selected.size === 0}>
            {busy ? "Bezig…" : "Downloaden"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
