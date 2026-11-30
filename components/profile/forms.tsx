"use client";

import { useState } from "react";
import { JOB_LEVELS, OTHER_DOMAIN_ID, TEAMS } from "@/db/constants";
import { scaleLabel } from "@/lib/format";
import type { TaxonomyOptions } from "@/lib/taxonomy-options";
import { CheckboxField, CheckboxGroup, SelectField, TextareaField, TextField, type Option } from "./fields";

// Field groups for the profile dialogs. Names match the Zod schemas in lib/validation.ts.

const toOptions = (values: readonly string[]): Option[] => values.map((v) => ({ value: v, label: v }));

function scaleOptions(scale: Record<string, string>): Option[] {
  return Object.entries(scale).map(([value, description]) => ({ value, label: `${value} – ${scaleLabel(description)}` }));
}

// ---------------------------------------------------------------------------

export type BasicsDefaults = {
  name?: string;
  jobLevel?: string;
  roleTitle?: string | null;
  primaryTeam?: string;
  otherTeams?: string[];
  intro?: string | null;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  birthDate?: string | null;
  availableHoursPerWeek?: number;
};

export function BasicsFields({ defaults = {} }: { defaults?: BasicsDefaults }) {
  const [introLength, setIntroLength] = useState(defaults.intro?.length ?? 0);
  return (
    <>
      <TextField name="name" label="Naam" required defaultValue={defaults.name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField name="jobLevel" label="Functieniveau" required options={toOptions(JOB_LEVELS)} defaultValue={defaults.jobLevel} placeholder="Kies…" />
        <TextField name="roleTitle" label="Rol / titel op CV" hint='Bijvoorbeeld "Business analist"' defaultValue={defaults.roleTitle} />
        <SelectField name="primaryTeam" label="Primair team" required options={toOptions(TEAMS)} defaultValue={defaults.primaryTeam} placeholder="Kies…" />
        <TextField
          name="availableHoursPerWeek"
          label="Beschikbaar (uren per week)"
          required
          type="number"
          step="0.5"
          min={0}
          max={60}
          hint="Contracturen minus vaste verplichtingen"
          defaultValue={defaults.availableHoursPerWeek}
        />
      </div>
      <CheckboxGroup name="otherTeams" label="Overige teams" options={toOptions(TEAMS)} defaultValues={defaults.otherTeams} />
      <TextareaField
        name="intro"
        label="Introductie"
        hint={`Korte introductie voor het CV, 2–3 zinnen. ${introLength}/600 tekens.`}
        maxLength={600}
        rows={4}
        defaultValue={defaults.intro}
        onValueChange={(v) => setIntroLength(v.length)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="email" label="E-mail" type="email" defaultValue={defaults.email} />
        <TextField name="phone" label="Telefoon" defaultValue={defaults.phone} />
        <TextField name="city" label="Woonplaats" defaultValue={defaults.city} />
        <TextField name="birthDate" label="Geboortedatum" type="date" defaultValue={defaults.birthDate} />
      </div>
      <p className="text-muted-foreground text-xs">Telefoon, woonplaats en geboortedatum staan standaard niet op een CV.</p>
    </>
  );
}

// ---------------------------------------------------------------------------

export function CompetencyFields({
  taxonomy,
  scores,
  assessedBy,
  assessedOn,
}: {
  taxonomy: TaxonomyOptions;
  scores: Record<string, number>;
  assessedBy?: string | null;
  assessedOn?: string | null;
}) {
  const options = scaleOptions(taxonomy.competencyScale);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="assessedBy" label="Beoordeeld door" defaultValue={assessedBy} />
        <TextField name="assessedOn" label="Datum beoordeling" type="date" defaultValue={assessedOn} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {taxonomy.competencies.map((c) => (
          <SelectField
            key={c.id}
            name={`scores.${c.id}`}
            label={c.name}
            options={options}
            placeholder="Geen score"
            defaultValue={scores[c.id] != null ? String(scores[c.id]) : ""}
          />
        ))}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------

export function SkillFields({
  taxonomy,
  defaults,
  excludeSkillIds = [],
}: {
  taxonomy: TaxonomyOptions;
  defaults?: { skillId: string; level: number; specializations: string[]; validatedBy: string | null; validatedOn: string | null };
  excludeSkillIds?: string[];
}) {
  const [skillId, setSkillId] = useState(defaults?.skillId ?? "");
  const skill = taxonomy.skills.find((s) => s.id === skillId);
  const available = taxonomy.skills.filter((s) => s.id === defaults?.skillId || !excludeSkillIds.includes(s.id));
  return (
    <>
      {defaults ? (
        <>
          <input type="hidden" name="skillId" value={defaults.skillId} />
          <p className="text-sm font-medium">{skill?.name}</p>
        </>
      ) : (
        <SelectField
          name="skillId"
          label="Vakvaardigheid"
          required
          options={available.map((s) => ({ value: s.id, label: s.name }))}
          placeholder="Kies…"
          onChange={setSkillId}
        />
      )}
      <SelectField
        name="level"
        label="Niveau"
        required
        options={scaleOptions(taxonomy.skillScale)}
        defaultValue={defaults ? String(defaults.level) : undefined}
        placeholder="Kies…"
      />
      {skill && (
        <CheckboxGroup
          key={skill.id}
          name="specializations"
          label="Specialisaties"
          options={toOptions(skill.specializations)}
          defaultValues={defaults?.specializations}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="validatedBy" label="Gevalideerd door" hint="Vaardigheden-coach" defaultValue={defaults?.validatedBy} />
        <TextField name="validatedOn" label="Datum validatie" type="date" defaultValue={defaults?.validatedOn} />
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------

export function DomainFields({
  taxonomy,
  defaults,
  excludeDomainIds = [],
}: {
  taxonomy: TaxonomyOptions;
  defaults?: { domainId: string; level: number; note: string | null };
  excludeDomainIds?: string[];
}) {
  const [domainId, setDomainId] = useState(defaults?.domainId ?? "");
  const available = taxonomy.domains.filter((d) => d.id === defaults?.domainId || !excludeDomainIds.includes(d.id));
  return (
    <>
      {defaults ? (
        <>
          <input type="hidden" name="domainId" value={defaults.domainId} />
          <p className="text-sm font-medium">{taxonomy.domains.find((d) => d.id === domainId)?.name}</p>
        </>
      ) : (
        <SelectField
          name="domainId"
          label="Domein"
          required
          options={available.map((d) => ({ value: d.id, label: d.name }))}
          placeholder="Kies…"
          onChange={setDomainId}
        />
      )}
      <SelectField
        name="level"
        label="Niveau"
        required
        options={scaleOptions(taxonomy.domainScale)}
        defaultValue={defaults ? String(defaults.level) : undefined}
        placeholder="Kies…"
      />
      {domainId === OTHER_DOMAIN_ID && (
        <TextField name="note" label="Toelichting" required hint="Naam van het nieuwe domein" defaultValue={defaults?.note} />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------

export type ProjectOption = { id: string; client: string; showClientName: boolean; anonymousDescription: string | null };

export type AssignmentDefaults = {
  projectId: string;
  role: string;
  startDate: string;
  endDate: string | null;
  hoursPerWeek: number | null;
  engagementType: string;
  activities: string;
  result: string | null;
  skillIds: string[];
  onCv: boolean;
};

export function AssignmentFields({
  taxonomy,
  projects,
  defaults,
}: {
  taxonomy: TaxonomyOptions;
  projects: ProjectOption[];
  defaults?: AssignmentDefaults;
}) {
  const [projectId, setProjectId] = useState(defaults?.projectId ?? "");
  const [showClientName, setShowClientName] = useState(false);
  const [projectDomain, setProjectDomain] = useState("");
  const projectOptions: Option[] = [
    ...projects.map((p) => ({
      value: p.id,
      label: p.showClientName ? p.client : `${p.client} (op CV: ${p.anonymousDescription})`,
    })),
    { value: "new", label: "+ Nieuw project" },
  ];

  return (
    <>
      <SelectField name="projectId" label="Project" required options={projectOptions} defaultValue={defaults?.projectId} placeholder="Kies…" onChange={setProjectId} />
      {projectId === "new" && (
        <div className="bg-muted/50 grid gap-4 rounded-lg border p-3">
          <TextField name="project.client" label="Klant" required hint="Echte naam, alleen intern" />
          <CheckboxField name="project.showClientName" label="Klantnaam mag op het CV" onCheckedChange={setShowClientName} />
          {!showClientName && (
            <TextField name="project.anonymousDescription" label="Anonieme omschrijving" required hint='Bijvoorbeeld "Grote Nederlandse bank"' />
          )}
          <SelectField
            name="project.domainId"
            label="Domein"
            options={taxonomy.domains.map((d) => ({ value: d.id, label: d.name }))}
            placeholder="Geen"
            onChange={setProjectDomain}
          />
          {projectDomain === OTHER_DOMAIN_ID && <TextField name="project.note" label="Toelichting domein" required />}
          <TextareaField name="project.description" label="Omschrijving project" rows={2} />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="role" label="Rol" required hint='Bijvoorbeeld "Projectleider"' defaultValue={defaults?.role} />
        <SelectField
          name="engagementType"
          label="Inzetvorm"
          required
          options={[
            { value: "uitvoerend", label: "Uitvoerend" },
            { value: "adviserend", label: "Adviserend" },
          ]}
          defaultValue={defaults?.engagementType}
          placeholder="Kies…"
        />
        <TextField name="startDate" label="Start" type="date" required defaultValue={defaults?.startDate} />
        <TextField name="endDate" label="Eind" type="date" hint="Leeg = heden" defaultValue={defaults?.endDate} />
        <TextField
          name="hoursPerWeek"
          label="Uren per week"
          type="number"
          step="0.5"
          min={0}
          max={60}
          hint="Telt mee in de bezetting zolang de inzet loopt"
          defaultValue={defaults?.hoursPerWeek}
        />
      </div>
      <TextareaField name="activities" label="Werkzaamheden" required defaultValue={defaults?.activities} />
      <TextareaField name="result" label="Resultaat" defaultValue={defaults?.result} />
      <CheckboxGroup
        name="skillIds"
        label="Ingezette vakvaardigheden"
        options={taxonomy.skills.map((s) => ({ value: s.id, label: s.name }))}
        defaultValues={defaults?.skillIds}
      />
      <CheckboxField name="onCv" label="Tonen op CV" defaultChecked={defaults?.onCv ?? true} />
    </>
  );
}

// ---------------------------------------------------------------------------

export function EducationFields({
  defaults,
}: {
  defaults?: { title: string; institution: string; startDate: string | null; endDate: string | null; description: string | null };
}) {
  return (
    <>
      <TextField name="title" label="Opleiding" required defaultValue={defaults?.title} />
      <TextField name="institution" label="Instelling" required defaultValue={defaults?.institution} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="startDate" label="Start" type="date" defaultValue={defaults?.startDate} />
        <TextField name="endDate" label="Eind" type="date" defaultValue={defaults?.endDate} />
      </div>
      <TextareaField name="description" label="Omschrijving" defaultValue={defaults?.description} />
    </>
  );
}

export function TrainingFields({ defaults }: { defaults?: { title: string; year: number; type: string | null } }) {
  return (
    <>
      <TextField name="title" label="Training of certificering" required defaultValue={defaults?.title} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="year" label="Jaar" type="number" required min={1950} max={2100} defaultValue={defaults?.year} />
        <SelectField
          name="type"
          label="Type"
          options={[
            { value: "certificering", label: "Certificering" },
            { value: "cursus", label: "Cursus" },
          ]}
          placeholder="Onbekend"
          defaultValue={defaults?.type}
        />
      </div>
    </>
  );
}

export function SoftwareSkillFields({ defaults }: { defaults?: { name: string } }) {
  return <TextField name="name" label="Software" required defaultValue={defaults?.name} />;
}
