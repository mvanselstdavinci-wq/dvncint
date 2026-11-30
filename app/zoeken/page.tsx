import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import Link from "next/link";
import { FreeHours } from "@/components/profile/free-hours";
import { DeckDialog } from "@/components/search/deck-dialog";
import { SearchForm } from "@/components/search/search-form";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db } from "@/db/client";
import { parseSearchParams, searchEmployees, type SearchParams } from "@/lib/search";
import { getTaxonomyOptions } from "@/lib/taxonomy-options";

export const dynamic = "force-dynamic";

function toQuery(params: SearchParams, patch: Partial<Pick<SearchParams, "sorteer" | "richting">>) {
  const merged = { ...params, ...patch };
  const query = new URLSearchParams();
  for (const s of merged.vaardigheid) query.append("vaardigheid", `${s.skillId}:${s.minLevel}`);
  for (const key of ["domein", "team", "niveau", "vrij", "sorteer", "richting"] as const) {
    if (merged[key] != null) query.set(key, String(merged[key]));
  }
  return `/zoeken?${query}`;
}

function SortHeader({ params, column, label }: { params: SearchParams; column: "vrij" | "niveau"; label: string }) {
  const active = params.sorteer === column;
  const nextDirection = active && params.richting === "desc" ? "asc" : "desc";
  const Icon = params.richting === "desc" ? ArrowDownIcon : ArrowUpIcon;
  return (
    <Link href={toQuery(params, { sorteer: column, richting: nextDirection })} className="inline-flex items-center gap-1 hover:underline">
      {label}
      {active && <Icon className="size-3.5" />}
    </Link>
  );
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = parseSearchParams(await searchParams);
  const results = await searchEmployees(db, params);
  const taxonomy = getTaxonomyOptions();
  const skillName = new Map(taxonomy.skills.map((s) => [s.id, s.name]));
  const skillFiltered = params.vaardigheid.length > 0;

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Zoeken</h1>
        <p className="text-muted-foreground text-sm">Alle filters moeten tegelijk kloppen.</p>
      </div>
      <SearchForm
        taxonomy={taxonomy}
        initial={{
          skills: params.vaardigheid,
          domein: params.domein,
          team: params.team,
          niveau: params.niveau,
          vrij: params.vrij,
          sorteer: params.sorteer,
          richting: params.richting,
        }}
      />
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">
          {results.length === 1 ? "1 medewerker gevonden" : `${results.length} medewerkers gevonden`}
        </p>
        <DeckDialog key={results.map((r) => r.id).join()} people={results.map((r) => ({ id: r.id, name: r.name }))} />
      </div>
      <div className="bg-background rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Naam</TableHead>
              {/* "niveau" sorts on job level, or on the requested skill levels when filtering on skills. */}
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
                  <Link href={`/profielen/${r.id}`} className="font-medium hover:underline">
                    {r.name}
                  </Link>
                  {r.roleTitle && <div className="text-muted-foreground text-xs">{r.roleTitle}</div>}
                </TableCell>
                <TableCell>{r.jobLevel}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    <Badge>{r.primaryTeam}</Badge>
                    {r.otherTeams.map((t) => (
                      <Badge key={t} variant="outline">
                        {t}
                      </Badge>
                    ))}
                  </div>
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
