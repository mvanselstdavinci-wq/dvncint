import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { FormDialog } from "@/components/profile/form-dialog";
import { BasicsFields } from "@/components/profile/forms";
import { FreeHours } from "@/components/profile/free-hours";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db } from "@/db/client";
import { formatHours } from "@/lib/format";
import { listEmployees } from "@/lib/profile";
import { createEmployeeAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function ProfilesPage() {
  const employees = await listEmployees(db);
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Profielen</h1>
          <p className="text-muted-foreground text-sm">{employees.length} medewerkers</p>
        </div>
        <FormDialog
          title="Nieuwe medewerker"
          action={createEmployeeAction}
          submitLabel="Aanmaken"
          wide
          trigger={
            <Button>
              <PlusIcon /> Nieuwe medewerker
            </Button>
          }
        >
          <BasicsFields />
        </FormDialog>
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
            {employees.map((e) => (
              <TableRow key={e.id}>
                <TableCell>
                  <Link href={`/profielen/${e.id}`} className="font-medium hover:underline">
                    {e.name}
                  </Link>
                  {e.roleTitle && <div className="text-muted-foreground text-xs">{e.roleTitle}</div>}
                </TableCell>
                <TableCell>{e.jobLevel}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    <Badge>{e.primaryTeam}</Badge>
                    {e.otherTeams.map((t) => (
                      <Badge key={t} variant="outline">
                        {t}
                      </Badge>
                    ))}
                  </div>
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
