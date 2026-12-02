import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { FreeHours } from "@/components/profile/free-hours";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { JOB_LEVELS, TEAMS } from "@/db/constants";
import { scaleLabel } from "@/lib/format";
import { parseSearchParams, type SearchParams } from "@/lib/search-params";
import type { DemoData } from "./data";
import { Teams } from "./profiles";
import { searchProfiles } from "./search";

// Same filters and sorting as app/zoeken/page.tsx; the query lives in the hash (#/zoeken?...).

const selectClass =
  "border-input bg-background h-8 w-full rounded-lg border px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type SkillFilter = { skillId: string; minLevel: number };

function parseQuery(query: string) {
  const params = new URLSearchParams(query);
  const raw: Record<string, string | string[]> = {};
  for (const key of new Set(params.keys())) raw[key] = key === "vaardigheid" ? params.getAll(key) : params.get(key)!;
  return parseSearchParams(raw);
}

function toHash(params: SearchParams) {
  const query = new URLSearchParams();
  for (const s of params.vaardigheid) query.append("vaardigheid", `${s.skillId}:${s.minLevel}`);
  for (const key of ["domein", "team", "niveau", "vrij", "sorteer", "richting"] as const) {
    if (params[key] != null) query.set(key, String(params[key]));
  }
  return `#/zoeken?${query}`;
}

function SortHeader({ params, column, label }: { params: SearchParams; column: "vrij" | "niveau"; label: string }) {
  const active = params.sorteer === column;
  const richting = active && params.richting === "desc" ? "asc" : "desc";
  const Icon = params.richting === "desc" ? ArrowDownIcon : ArrowUpIcon;
  return (
    <a href={toHash({ ...params, sorteer: column, richting })} className="inline-flex items-center gap-1 hover:underline">
      {label}
      {active && <Icon className="size-3.5" />}
    </a>
  );
}

function SearchForm({ taxonomy, params }: { taxonomy: DemoData["taxonomy"]; params: SearchParams }) {
  const [skills, setSkills] = useState<SkillFilter[]>(params.vaardigheid.length ? params.vaardigheid : [{ skillId: "", minLevel: 3 }]);
  const [domein, setDomein] = useState(params.domein ?? "");
  const [team, setTeam] = useState<string>(params.team ?? "");
  const [niveau, setNiveau] = useState<string>(params.niveau ?? "");
  const [vrij, setVrij] = useState(params.vrij?.toString() ?? "");
  const update = (index: number, patch: Partial<SkillFilter>) =>
    setSkills((list) => list.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    // Only filled skill rows count; the rest goes through the same parser as the app.
    const raw: Record<string, string | string[]> = {
      vaardigheid: skills.filter((s) => s.skillId).map((s) => `${s.skillId}:${s.minLevel}`),
      domein,
      team,
      niveau,
      vrij,
      sorteer: params.sorteer,
      richting: params.richting,
    };
    window.location.hash = toHash(parseSearchParams(raw));
  }

  return (
    <form onSubmit={submit} className="bg-background grid gap-4 rounded-lg border p-4">
      <div className="grid gap-2">
        <Label>Vakvaardigheid met minimumniveau</Label>
        {skills.map((s, i) => (
          <div key={i} className="flex gap-2">
            <select aria-label="Vakvaardigheid" className={selectClass} value={s.skillId} onChange={(e) => update(i, { skillId: e.target.value })}>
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
          <Button type="button" variant="outline" size="sm" onClick={() => setSkills((list) => [...list, { skillId: "", minLevel: 3 }])}>
            <PlusIcon /> Vakvaardigheid toevoegen
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="grid gap-1.5">
          <Label htmlFor="domein">Domein</Label>
          <select id="domein" value={domein} onChange={(e) => setDomein(e.target.value)} className={selectClass}>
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
          <select id="team" value={team} onChange={(e) => setTeam(e.target.value)} className={selectClass}>
            <option value="">Alle teams</option>
            {TEAMS.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="niveau">Functieniveau</Label>
          <select id="niveau" value={niveau} onChange={(e) => setNiveau(e.target.value)} className={selectClass}>
            <option value="">Alle niveaus</option>
            {JOB_LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="vrij">Minimaal vrije uren per week</Label>
          <Input id="vrij" type="number" min={0} max={60} step="0.5" value={vrij} onChange={(e) => setVrij(e.target.value)} />
        </div>
      </div>
      <div className="flex gap-2">
        <Button type="submit">Zoeken</Button>
        <Button variant="ghost" asChild>
          <a href="#/zoeken">Wissen</a>
        </Button>
      </div>
    </form>
  );
}

export function SearchPage({ data, query }: { data: DemoData; query: string }) {
  const params = parseQuery(query);
  const results = searchProfiles(data, params);
  const skillName = new Map(data.taxonomy.skills.map((s) => [s.id, s.name]));
  const skillFiltered = params.vaardigheid.length > 0;

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Zoeken</h1>
        <p className="text-muted-foreground text-sm">Alle filters moeten tegelijk kloppen.</p>
      </div>
      {/* Remount on a new query, so the form shows the filters from the hash (back/forward). */}
      <SearchForm key={query} taxonomy={data.taxonomy} params={params} />
      <p className="text-muted-foreground text-sm">
        {results.length === 1 ? "1 medewerker gevonden" : `${results.length} medewerkers gevonden`}
      </p>
      <div className="bg-background rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Naam</TableHead>
              <TableHead>{skillFiltered ? "Functieniveau" : <SortHeader params={params} column="niveau" label="Functieniveau" />}</TableHead>
              <TableHead>Team</TableHead>
              <TableHead>
                {skillFiltered ? <SortHeader params={params} column="niveau" label="Gevraagde vaardigheden" /> : "Vakvaardigheden"}
              </TableHead>
              <TableHead className="text-right">
                <SortHeader params={params} column="vrij" label="Vrije uren" />
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {results.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground py-8 text-center">
                  Niemand voldoet aan alle filters.
                </TableCell>
              </TableRow>
            )}
            {results.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <a href={`#/profielen/${r.id}`} className="font-medium hover:underline">
                    {r.name}
                  </a>
                  {r.roleTitle && <div className="text-muted-foreground text-xs">{r.roleTitle}</div>}
                </TableCell>
                <TableCell>{r.jobLevel}</TableCell>
                <TableCell>
                  <Teams primary={r.primaryTeam} other={r.otherTeams} />
                </TableCell>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-wrap gap-1">
                    {r.skills.map((s) => (
                      <Badge key={s.skillId} variant="secondary">
                        {skillName.get(s.skillId)} · {s.level}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <FreeHours hours={r.freeHours} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
