import { FreeHours } from "@/components/profile/free-hours";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatHours } from "@/lib/format";
import type { DemoData } from "./data";

// Same list as app/profielen/page.tsx, without "Nieuwe medewerker".

export function Teams({ primary, other }: { primary: string; other: string[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      <Badge>{primary}</Badge>
      {other.map((t) => (
        <Badge key={t} variant="outline">
          {t}
        </Badge>
      ))}
    </div>
  );
}

export function ProfilesPage({ data }: { data: DemoData }) {
  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Profielen</h1>
        <p className="text-muted-foreground text-sm">{data.employees.length} medewerkers</p>
      </div>
      <div className="bg-background rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Naam</TableHead>
              <TableHead>Functieniveau</TableHead>
              <TableHead>Team</TableHead>
              <TableHead className="text-right">Beschikbaar</TableHead>
              <TableHead className="text-right">Vrij</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.employees.map((e) => (
              <TableRow key={e.id}>
                <TableCell>
                  <a href={`#/profielen/${e.id}`} className="font-medium hover:underline">
                    {e.name}
                  </a>
                  {e.roleTitle && <div className="text-muted-foreground text-xs">{e.roleTitle}</div>}
                </TableCell>
                <TableCell>{e.jobLevel}</TableCell>
                <TableCell>
                  <Teams primary={e.primaryTeam} other={e.otherTeams} />
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatHours(e.availableHours)}</TableCell>
                <TableCell className="text-right">
                  <FreeHours hours={e.freeHours} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
