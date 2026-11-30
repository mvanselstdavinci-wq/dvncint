"use client";

import { PlusIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { JOB_LEVELS, TEAMS } from "@/db/constants";
import { scaleLabel } from "@/lib/format";
import type { TaxonomyOptions } from "@/lib/taxonomy-options";

const selectClass =
  "border-input bg-background h-8 w-full rounded-lg border px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type SkillFilter = { skillId: string; minLevel: number };

/** GET form: filters end up in the URL so a search can be shared. */
export function SearchForm({
  taxonomy,
  initial,
}: {
  taxonomy: TaxonomyOptions;
  initial: { skills: SkillFilter[]; domein?: string; team?: string; niveau?: string; vrij?: number; sorteer: string; richting: string };
}) {
  const [skills, setSkills] = useState<SkillFilter[]>(initial.skills.length ? initial.skills : [{ skillId: "", minLevel: 3 }]);
  const update = (index: number, patch: Partial<SkillFilter>) =>
    setSkills((list) => list.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  return (
    <form method="get" action="/zoeken" className="bg-background grid gap-4 rounded-lg border p-4">
      <div className="grid gap-2">
        <Label>Vakvaardigheid met minimumniveau</Label>
        {skills.map((s, i) => (
          <div key={i} className="flex gap-2">
            <select
              aria-label="Vakvaardigheid"
              className={selectClass}
              value={s.skillId}
              onChange={(e) => update(i, { skillId: e.target.value })}
            >
              <option value="">Alle vakvaardigheden</option>
              {taxonomy.skills.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Minimumniveau"
              className={`${selectClass} max-w-44`}
              value={s.minLevel}
              onChange={(e) => update(i, { minLevel: Number(e.target.value) })}
            >
              {Object.entries(taxonomy.skillScale).map(([value, description]) => (
                <option key={value} value={value}>
                  ≥ {value} {scaleLabel(description)}
                </option>
              ))}
            </select>
            {/* Only filled rows are submitted. */}
            {s.skillId && <input type="hidden" name="vaardigheid" value={`${s.skillId}:${s.minLevel}`} />}
            {skills.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Filter verwijderen"
                onClick={() => setSkills((list) => list.filter((_, j) => j !== i))}
              >
                <XIcon />
              </Button>
            )}
          </div>
        ))}
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSkills((list) => [...list, { skillId: "", minLevel: 3 }])}
          >
            <PlusIcon /> Vakvaardigheid toevoegen
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="grid gap-1.5">
          <Label htmlFor="domein">Domein</Label>
          <select id="domein" name="domein" defaultValue={initial.domein ?? ""} className={selectClass}>
            <option value="">Alle domeinen</option>
            {taxonomy.domains.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="team">Team</Label>
          <select id="team" name="team" defaultValue={initial.team ?? ""} className={selectClass}>
            <option value="">Alle teams</option>
            {TEAMS.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="niveau">Functieniveau</Label>
          <select id="niveau" name="niveau" defaultValue={initial.niveau ?? ""} className={selectClass}>
            <option value="">Alle niveaus</option>
            {JOB_LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="vrij">Minimaal vrije uren per week</Label>
          <Input id="vrij" name="vrij" type="number" min={0} max={60} step="0.5" defaultValue={initial.vrij ?? ""} />
        </div>
      </div>
      <input type="hidden" name="sorteer" value={initial.sorteer} />
      <input type="hidden" name="richting" value={initial.richting} />
      <div className="flex gap-2">
        <Button type="submit">Zoeken</Button>
        <Button variant="ghost" asChild>
          <Link href="/zoeken">Wissen</Link>
        </Button>
      </div>
    </form>
  );
}
