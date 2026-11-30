import { ArrowLeftIcon, PencilIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/profile/delete-button";
import { ExportDialog } from "@/components/profile/export-dialog";
import { FormDialog } from "@/components/profile/form-dialog";
import {
  AssignmentFields,
  BasicsFields,
  CompetencyFields,
  DomainFields,
  EducationFields,
  SkillFields,
  SoftwareSkillFields,
  TrainingFields,
} from "@/components/profile/forms";
import { FreeHours } from "@/components/profile/free-hours";
import { PhotoForm } from "@/components/profile/photo-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/db/client";
import { formatDate, formatHours, formatPeriod, initials, scaleLabel } from "@/lib/format";
import { getProfile, listProjects, type Profile } from "@/lib/profile";
import { getTaxonomyOptions, type TaxonomyOptions } from "@/lib/taxonomy-options";
import {
  deleteAssignmentAction,
  deleteChildAction,
  deleteDomainKnowledgeAction,
  deleteEmployeeAction,
  deleteSkillLevelAction,
  removePhotoAction,
  saveAssignmentAction,
  saveChildAction,
  saveCompetencyScoresAction,
  saveDomainKnowledgeAction,
  saveSkillLevelAction,
  updateBasicsAction,
  uploadPhotoAction,
} from "../actions";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();
  const [profile, projects] = await Promise.all([getProfile(db, id), listProjects(db)]);
  if (!profile) notFound();
  const taxonomy = getTaxonomyOptions();

  return (
    <div className="grid gap-4">
      <Link href="/profielen" className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm">
        <ArrowLeftIcon className="size-4" /> Alle profielen
      </Link>
      <HeaderCard profile={profile} />
      <div className="grid gap-4 lg:grid-cols-2">
        <SkillsCard profile={profile} taxonomy={taxonomy} />
        <DomainsCard profile={profile} taxonomy={taxonomy} />
      </div>
      <AssignmentsCard profile={profile} taxonomy={taxonomy} projects={projects} />
      <CompetenciesCard profile={profile} taxonomy={taxonomy} />
      <div className="grid gap-4 lg:grid-cols-3">
        <EducationCard profile={profile} />
        <TrainingsCard profile={profile} />
        <SoftwareCard profile={profile} />
      </div>
    </div>
  );
}

function EditButton({ label = "Bewerken" }: { label?: string }) {
  return (
    <Button variant="ghost" size="icon-sm" aria-label={label}>
      <PencilIcon />
    </Button>
  );
}

function AddButton() {
  return (
    <Button variant="outline" size="sm">
      <PlusIcon /> Toevoegen
    </Button>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-muted-foreground text-sm">{children}</p>;
}

// ---------------------------------------------------------------------------

function HeaderCard({ profile }: { profile: Profile }) {
  const { availability } = profile;
  return (
    <Card>
      <CardContent className="grid gap-6 md:grid-cols-[auto_1fr_auto]">
        <div className="flex flex-col items-center gap-2">
          {profile.photoPath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.photoPath} alt={profile.name} className="size-28 rounded-full object-cover" />
          ) : (
            <div className="bg-muted text-muted-foreground flex size-28 items-center justify-center rounded-full text-3xl font-semibold">
              {initials(profile.name)}
            </div>
          )}
          <PhotoForm
            uploadAction={uploadPhotoAction.bind(null, profile.id)}
            removeAction={profile.photoPath ? removePhotoAction.bind(null, profile.id, profile.photoPath) : undefined}
          />
        </div>

        <div className="grid content-start gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{profile.name}</h1>
            <p className="text-muted-foreground">
              {profile.roleTitle ? `${profile.roleTitle} · ${profile.jobLevel}` : profile.jobLevel}
            </p>
          </div>
          <div className="flex flex-wrap gap-1">
            <Badge>{profile.primaryTeam}</Badge>
            {profile.otherTeams.map((t) => (
              <Badge key={t} variant="outline">
                {t}
              </Badge>
            ))}
          </div>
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
          <p className="text-muted-foreground text-xs">Laatst bijgewerkt: {formatDate(profile.updatedAt)}</p>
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
          <div className="flex flex-wrap gap-2">
            <ExportDialog
              employeeId={profile.id}
              assignments={profile.assignments.map((a) => ({
                id: a.id,
                label: `${a.role} @ ${a.project.showClientName ? a.project.client : a.project.anonymousDescription}`,
                period: formatPeriod(a.startDate, a.endDate),
                onCv: a.onCv,
              }))}
            />
            <FormDialog
              title="Gegevens bewerken"
              action={updateBasicsAction.bind(null, profile.id)}
              wide
              trigger={
                <Button variant="outline" size="sm">
                  <PencilIcon /> Gegevens bewerken
                </Button>
              }
            >
              <BasicsFields defaults={profile} />
            </FormDialog>
            <DeleteButton
              label="Verwijderen"
              title={`${profile.name} verwijderen?`}
              description="Alle gegevens van deze medewerker worden verwijderd, inclusief inzetten en scores. Dit kan niet ongedaan worden gemaakt."
              action={deleteEmployeeAction.bind(null, profile.id)}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------

function SkillsCard({ profile, taxonomy }: { profile: Profile; taxonomy: TaxonomyOptions }) {
  const save = saveSkillLevelAction.bind(null, profile.id);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Vakvaardigheden</CardTitle>
        <CardDescription>Niveau 1–4, gevalideerd door een vaardigheden-coach</CardDescription>
        <CardAction>
          <FormDialog title="Vakvaardigheid toevoegen" action={save} trigger={<AddButton />}>
            <SkillFields taxonomy={taxonomy} excludeSkillIds={profile.skillLevels.map((s) => s.skillId)} />
          </FormDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-3">
        {profile.skillLevels.length === 0 && <Empty>Nog geen vakvaardigheden.</Empty>}
        {profile.skillLevels.map((s) => (
          <div key={s.skillId} className="flex items-start justify-between gap-2 border-b pb-3 last:border-0 last:pb-0">
            <div className="grid gap-1">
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
            <div className="flex">
              <FormDialog title={`${s.skill.name} bewerken`} action={save} trigger={<EditButton />}>
                <SkillFields taxonomy={taxonomy} defaults={s} />
              </FormDialog>
              <DeleteButton
                title={`${s.skill.name} verwijderen?`}
                action={deleteSkillLevelAction.bind(null, profile.id, s.skillId)}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function DomainsCard({ profile, taxonomy }: { profile: Profile; taxonomy: TaxonomyOptions }) {
  const save = saveDomainKnowledgeAction.bind(null, profile.id);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Domeinkennis</CardTitle>
        <CardDescription>Niveau 1–3</CardDescription>
        <CardAction>
          <FormDialog title="Domein toevoegen" action={save} trigger={<AddButton />}>
            <DomainFields taxonomy={taxonomy} excludeDomainIds={profile.domainKnowledge.map((d) => d.domainId)} />
          </FormDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-3">
        {profile.domainKnowledge.length === 0 && <Empty>Nog geen domeinkennis.</Empty>}
        {profile.domainKnowledge.map((d) => (
          <div key={d.domainId} className="flex items-start justify-between gap-2 border-b pb-3 last:border-0 last:pb-0">
            <div>
              <div className="font-medium">
                {d.domain.name}
                {d.note && <span className="text-muted-foreground font-normal"> · {d.note}</span>}
              </div>
              <div className="text-muted-foreground text-sm">
                Niveau {d.level} – {taxonomy.domainScale[d.level]}
              </div>
            </div>
            <div className="flex">
              <FormDialog title={`${d.domain.name} bewerken`} action={save} trigger={<EditButton />}>
                <DomainFields taxonomy={taxonomy} defaults={d} />
              </FormDialog>
              <DeleteButton
                title={`${d.domain.name} verwijderen?`}
                action={deleteDomainKnowledgeAction.bind(null, profile.id, d.domainId)}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------

function AssignmentsCard({
  profile,
  taxonomy,
  projects,
}: {
  profile: Profile;
  taxonomy: TaxonomyOptions;
  projects: Awaited<ReturnType<typeof listProjects>>;
}) {
  const skillName = new Map(taxonomy.skills.map((s) => [s.id, s.name]));
  const today = new Date().toISOString().slice(0, 10);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Inzetten</CardTitle>
        <CardDescription>Nieuwste eerst. Lopende inzetten tellen mee in de bezetting.</CardDescription>
        <CardAction>
          <FormDialog
            title="Inzet toevoegen"
            action={saveAssignmentAction.bind(null, profile.id, null)}
            wide
            trigger={<AddButton />}
          >
            <AssignmentFields taxonomy={taxonomy} projects={projects} />
          </FormDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        {profile.assignments.length === 0 && <Empty>Nog geen inzetten.</Empty>}
        {profile.assignments.map((a) => {
          const running = a.startDate <= today && (a.endDate === null || a.endDate >= today);
          const upcoming = a.startDate > today;
          return (
            <div key={a.id} className="flex items-start justify-between gap-2 border-b pb-4 last:border-0 last:pb-0">
              <div className="grid gap-1.5">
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
                {!a.project.showClientName && (
                  <div className="text-muted-foreground text-xs">Op CV als: {a.project.anonymousDescription}</div>
                )}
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
              <div className="flex">
                <FormDialog
                  title="Inzet bewerken"
                  action={saveAssignmentAction.bind(null, profile.id, a.id)}
                  wide
                  trigger={<EditButton />}
                >
                  <AssignmentFields
                    taxonomy={taxonomy}
                    projects={projects}
                    defaults={{ ...a, skillIds: a.skills.map((s) => s.skillId) }}
                  />
                </FormDialog>
                <DeleteButton
                  title="Inzet verwijderen?"
                  description={`${a.role} @ ${a.project.client}`}
                  action={deleteAssignmentAction.bind(null, profile.id, a.id)}
                />
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------

function CompetenciesCard({ profile, taxonomy }: { profile: Profile; taxonomy: TaxonomyOptions }) {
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
        <CardAction>
          <FormDialog
            title="Competenties beoordelen"
            action={saveCompetencyScoresAction.bind(null, profile.id)}
            wide
            trigger={
              <Button variant="outline" size="sm">
                <PencilIcon /> Bewerken
              </Button>
            }
          >
            <CompetencyFields
              taxonomy={taxonomy}
              scores={scores}
              assessedBy={latest?.assessedBy}
              assessedOn={latest?.assessedOn}
            />
          </FormDialog>
        </CardAction>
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

// ---------------------------------------------------------------------------

function EducationCard({ profile }: { profile: Profile }) {
  const save = (rowId: string | null) => saveChildAction.bind(null, "education", profile.id, rowId);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Opleidingen</CardTitle>
        <CardAction>
          <FormDialog title="Opleiding toevoegen" action={save(null)} trigger={<AddButton />}>
            <EducationFields />
          </FormDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-3">
        {profile.education.length === 0 && <Empty>Nog geen opleidingen.</Empty>}
        {profile.education.map((e) => (
          <div key={e.id} className="flex items-start justify-between gap-2">
            <div className="text-sm">
              <div className="font-medium">{e.title}</div>
              <div className="text-muted-foreground">
                {e.institution}
                {(e.startDate || e.endDate) && ` · ${formatPeriod(e.startDate, e.endDate)}`}
              </div>
              {e.description && <p>{e.description}</p>}
            </div>
            <div className="flex">
              <FormDialog title="Opleiding bewerken" action={save(e.id)} trigger={<EditButton />}>
                <EducationFields defaults={e} />
              </FormDialog>
              <DeleteButton title={`${e.title} verwijderen?`} action={deleteChildAction.bind(null, "education", profile.id, e.id)} />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function TrainingsCard({ profile }: { profile: Profile }) {
  const save = (rowId: string | null) => saveChildAction.bind(null, "training", profile.id, rowId);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Trainingen en cursussen</CardTitle>
        <CardAction>
          <FormDialog title="Training toevoegen" action={save(null)} trigger={<AddButton />}>
            <TrainingFields />
          </FormDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-2">
        {profile.trainings.length === 0 && <Empty>Nog geen trainingen.</Empty>}
        {profile.trainings.map((t) => (
          <div key={t.id} className="flex items-center justify-between gap-2 text-sm">
            <div>
              <span className="text-muted-foreground tabular-nums">{t.year}</span> {t.title}
              {t.type && <span className="text-muted-foreground"> · {t.type}</span>}
            </div>
            <div className="flex">
              <FormDialog title="Training bewerken" action={save(t.id)} trigger={<EditButton />}>
                <TrainingFields defaults={t} />
              </FormDialog>
              <DeleteButton title={`${t.title} verwijderen?`} action={deleteChildAction.bind(null, "training", profile.id, t.id)} />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function SoftwareCard({ profile }: { profile: Profile }) {
  const save = (rowId: string | null) => saveChildAction.bind(null, "softwareSkill", profile.id, rowId);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Software skills</CardTitle>
        <CardAction>
          <FormDialog title="Software toevoegen" action={save(null)} trigger={<AddButton />}>
            <SoftwareSkillFields />
          </FormDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-1">
        {profile.softwareSkills.length === 0 && <Empty>Nog geen software skills.</Empty>}
        {profile.softwareSkills.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-2 text-sm">
            <span>{s.name}</span>
            <div className="flex">
              <FormDialog title="Software bewerken" action={save(s.id)} trigger={<EditButton />}>
                <SoftwareSkillFields defaults={s} />
              </FormDialog>
              <DeleteButton title={`${s.name} verwijderen?`} action={deleteChildAction.bind(null, "softwareSkill", profile.id, s.id)} />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
