import { ArrowLeftIcon } from "lucide-react";
import { FreeHours } from "@/components/profile/free-hours";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, formatHours, formatPeriod, initials, scaleLabel } from "@/lib/format";
import type { DemoData, DemoProfile } from "./data";
import { ExportDialog } from "./export";
import { Teams } from "./profiles";

// Read-only version of app/profielen/[id]/page.tsx: same cards, no edit, delete or photo buttons.

type Taxonomy = DemoData["taxonomy"];

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-muted-foreground text-sm">{children}</p>;
}

export function ProfilePage({ profile, taxonomy }: { profile: DemoProfile; taxonomy: Taxonomy }) {
  return (
    <div className="grid gap-4">
      <a href="#/profielen" className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm">
        <ArrowLeftIcon className="size-4" /> Alle profielen
      </a>
      <HeaderCard profile={profile} />
      <div className="grid gap-4 lg:grid-cols-2">
        <SkillsCard profile={profile} taxonomy={taxonomy} />
        <DomainsCard profile={profile} taxonomy={taxonomy} />
      </div>
      <AssignmentsCard profile={profile} taxonomy={taxonomy} />
      <CompetenciesCard profile={profile} taxonomy={taxonomy} />
      <div className="grid gap-4 lg:grid-cols-3">
        <EducationCard profile={profile} />
        <TrainingsCard profile={profile} />
        <SoftwareCard profile={profile} />
      </div>
    </div>
  );
}

function HeaderCard({ profile }: { profile: DemoProfile }) {
  const { availability } = profile;
  return (
    <Card>
      <CardContent className="grid gap-6 md:grid-cols-[auto_1fr_auto]">
        <div className="bg-muted text-muted-foreground flex size-28 items-center justify-center rounded-full text-3xl font-semibold">
          {initials(profile.name)}
        </div>

        <div className="grid content-start gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{profile.name}</h1>
            <p className="text-muted-foreground">{profile.roleTitle ? `${profile.roleTitle} · ${profile.jobLevel}` : profile.jobLevel}</p>
          </div>
          <Teams primary={profile.primaryTeam} other={profile.otherTeams} />
          {profile.intro ? <p className="max-w-prose text-sm">{profile.intro}</p> : <Empty>Nog geen introductie.</Empty>}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">E-mail</dt>
            <dd>{profile.email ?? "–"}</dd>
            <dt className="text-muted-foreground">Telefoon</dt>
            <dd>{profile.phone ?? "–"}</dd>
            <dt className="text-muted-foreground">Woonplaats</dt>
            <dd>{profile.city ?? "–"}</dd>
            <dt className="text-muted-foreground">Geboortedatum</dt>
            <dd>{profile.birthDate ? formatDate(profile.birthDate) : "–"}</dd>
          </dl>
          <p className="text-muted-foreground text-xs">Laatst bijgewerkt: {formatDate(new Date(profile.updatedAt))}</p>
        </div>

        <div className="grid content-start gap-3">
          <div className="bg-muted/50 grid min-w-48 gap-1 rounded-lg border p-3 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Beschikbaar</span>
              <span className="tabular-nums">{formatHours(availability.availableHours)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Bezet</span>
              <span className="tabular-nums">{formatHours(availability.occupiedHours)}</span>
            </div>
            <div className="flex justify-between gap-4 border-t pt-1">
              <span className="font-medium">Vrij per week</span>
              <FreeHours hours={availability.freeHours} />
            </div>
          </div>
          <div>
            <ExportDialog profile={profile} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function SkillsCard({ profile, taxonomy }: { profile: DemoProfile; taxonomy: Taxonomy }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Vakvaardigheden</CardTitle>
        <CardDescription>Niveau 1–4, gevalideerd door een vaardigheden-coach</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {profile.skillLevels.length === 0 && <Empty>Nog geen vakvaardigheden.</Empty>}
        {profile.skillLevels.map((s) => (
          <div key={s.skillId} className="grid gap-1 border-b pb-3 last:border-0 last:pb-0">
            <div className="font-medium">{s.skill.name}</div>
            <div className="text-muted-foreground text-sm">
              Niveau {s.level} – {scaleLabel(taxonomy.skillScale[s.level])}
              {s.validatedBy && ` · gevalideerd door ${s.validatedBy}${s.validatedOn ? ` op ${formatDate(s.validatedOn)}` : ""}`}
            </div>
            {s.specializations.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {s.specializations.map((sp) => (
                  <Badge key={sp} variant="secondary">
                    {sp}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function DomainsCard({ profile, taxonomy }: { profile: DemoProfile; taxonomy: Taxonomy }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Domeinkennis</CardTitle>
        <CardDescription>Niveau 1–3</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {profile.domainKnowledge.length === 0 && <Empty>Nog geen domeinkennis.</Empty>}
        {profile.domainKnowledge.map((d) => (
          <div key={d.domainId} className="border-b pb-3 last:border-0 last:pb-0">
            <div className="font-medium">
              {d.domain.name}
              {d.note && <span className="text-muted-foreground font-normal"> · {d.note}</span>}
            </div>
            <div className="text-muted-foreground text-sm">
              Niveau {d.level} – {taxonomy.domainScale[d.level]}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function AssignmentsCard({ profile, taxonomy }: { profile: DemoProfile; taxonomy: Taxonomy }) {
  const skillName = new Map(taxonomy.skills.map((s) => [s.id, s.name]));
  const today = new Date().toISOString().slice(0, 10);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Inzetten</CardTitle>
        <CardDescription>Nieuwste eerst. Lopende inzetten tellen mee in de bezetting.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {profile.assignments.length === 0 && <Empty>Nog geen inzetten.</Empty>}
        {profile.assignments.map((a) => {
          const running = a.startDate <= today && (a.endDate === null || a.endDate >= today);
          const upcoming = a.startDate > today;
          return (
            <div key={a.id} className="grid gap-1.5 border-b pb-4 last:border-0 last:pb-0">
              <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
                <span>{formatPeriod(a.startDate, a.endDate)}</span>
                {running && <Badge variant="secondary">Loopt</Badge>}
                {upcoming && <Badge variant="outline">Gepland</Badge>}
                {a.hoursPerWeek != null && <span>· {formatHours(a.hoursPerWeek)}/week</span>}
                <span>· {a.engagementType}</span>
                {!a.onCv && <Badge variant="outline">Niet op CV</Badge>}
              </div>
              <div className="font-medium">
                {a.role} @ {a.project.client}
              </div>
              {!a.project.showClientName && <div className="text-muted-foreground text-xs">Op CV als: {a.project.anonymousDescription}</div>}
              <p className="text-sm">{a.activities}</p>
              {a.result && (
                <p className="text-sm">
                  <span className="text-muted-foreground">Resultaat: </span>
                  {a.result}
                </p>
              )}
              {a.skills.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {a.skills.map((s) => (
                    <Badge key={s.skillId} variant="secondary">
                      {skillName.get(s.skillId)}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function CompetenciesCard({ profile, taxonomy }: { profile: DemoProfile; taxonomy: Taxonomy }) {
  const scores = Object.fromEntries(profile.competencyScores.map((c) => [c.competencyId, c.score]));
  const latest = [...profile.competencyScores].sort((a, b) => (b.assessedOn ?? "").localeCompare(a.assessedOn ?? ""))[0];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Functiehuis-competenties</CardTitle>
        <CardDescription>
          Score 1–5, beoordeeld door de teamlead
          {latest?.assessedBy && ` · laatst door ${latest.assessedBy}`}
          {latest?.assessedOn && ` op ${formatDate(latest.assessedOn)}`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {taxonomy.competencies.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2">
              <dt>{c.name}</dt>
              <dd className="flex gap-0.5" aria-label={scores[c.id] ? `Score ${scores[c.id]}` : "Geen score"}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <span key={n} className={`size-2.5 rounded-full ${scores[c.id] >= n ? "bg-primary" : "bg-muted"}`} />
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

function EducationCard({ profile }: { profile: DemoProfile }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Opleidingen</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        {profile.education.length === 0 && <Empty>Nog geen opleidingen.</Empty>}
        {profile.education.map((e) => (
          <div key={e.id} className="text-sm">
            <div className="font-medium">{e.title}</div>
            <div className="text-muted-foreground">
              {e.institution}
              {(e.startDate || e.endDate) && ` · ${formatPeriod(e.startDate, e.endDate)}`}
            </div>
            {e.description && <p>{e.description}</p>}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function TrainingsCard({ profile }: { profile: DemoProfile }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Trainingen en cursussen</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2">
        {profile.trainings.length === 0 && <Empty>Nog geen trainingen.</Empty>}
        {profile.trainings.map((t) => (
          <div key={t.id} className="text-sm">
            <span className="text-muted-foreground tabular-nums">{t.year}</span> {t.title}
            {t.type && <span className="text-muted-foreground"> · {t.type}</span>}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function SoftwareCard({ profile }: { profile: DemoProfile }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Software skills</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-1">
        {profile.softwareSkills.length === 0 && <Empty>Nog geen software skills.</Empty>}
        {profile.softwareSkills.map((s) => (
          <div key={s.id} className="text-sm">
            {s.name}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
