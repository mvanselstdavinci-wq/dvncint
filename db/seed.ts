import type { Db } from "./client";
import * as schema from "./schema";
import { OTHER_DOMAIN_ID, taxonomy } from "./taxonomy";

// Deterministic, fully fictitious test data (SPEC F5). Running it twice gives the same rows.

type Team = (typeof schema.team.enumValues)[number];
type JobLevel = (typeof schema.jobLevel.enumValues)[number];

const REFERENCE_MONTH = "2026-12-01";

// mulberry32: small seeded PRNG.
function createRandom(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  const sample = <T>(list: readonly T[], count: number) => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, count);
  };
  const uuid = () => {
    const bytes = Array.from({ length: 16 }, () => int(0, 255));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  };
  return { next, int, pick, sample, uuid };
}

function addMonths(isoMonth: string, months: number) {
  const [y, m] = isoMonth.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`;
}

// ---------------------------------------------------------------------------
// Fixed fictitious source data
// ---------------------------------------------------------------------------

const PEOPLE: { name: string; level: JobLevel; team: Team; otherTeams?: Team[]; hours: number }[] = [
  { name: "Anouk Verbeek", level: "Junior Consultant", team: "ECH", hours: 36 },
  { name: "Bram de Wit", level: "Senior Consultant", team: "Hypotheken", hours: 40 },
  { name: "Charlotte Kuipers", level: "Managing Consultant", team: "KNB Beheer", otherTeams: ["KNB Projecten"], hours: 32 },
  { name: "Daan Hoekstra", level: "Principal Consultant", team: "KNB Projecten", hours: 36 },
  { name: "Eva Mulder", level: "Director", team: "Discovery", otherTeams: ["Hypotheken"], hours: 24 },
  { name: "Floris van Dam", level: "Senior Consultant", team: "ECH", hours: 40 },
  { name: "Gijs Brouwer", level: "Junior Consultant", team: "Hypotheken", hours: 40 },
  { name: "Hanna Visser", level: "Senior Consultant", team: "KNB Beheer", hours: 32 },
  { name: "Iris Postma", level: "Managing Consultant", team: "KNB Projecten", otherTeams: ["KNB Beheer"], hours: 36 },
  { name: "Jesse van Leeuwen", level: "Extern", team: "Discovery", hours: 16 },
  { name: "Kim Dekker", level: "Principal Consultant", team: "ECH", otherTeams: ["Discovery"], hours: 32 },
  { name: "Lars Jacobs", level: "Managing Consultant", team: "Hypotheken", hours: 36 },
  { name: "Mila Hendriks", level: "Junior Consultant", team: "KNB Beheer", hours: 40 },
  { name: "Niels Bosman", level: "Senior Consultant", team: "KNB Projecten", hours: 40 },
  { name: "Olivia Smeets", level: "Junior Consultant", team: "Discovery", hours: 32 },
  { name: "Pieter Vos", level: "Extern", team: "ECH", hours: 24 },
  { name: "Roos Timmermans", level: "Principal Consultant", team: "Hypotheken", otherTeams: ["Discovery"], hours: 32 },
  { name: "Sem Koster", level: "Director", team: "KNB Beheer", hours: 36 },
  { name: "Tessa Willems", level: "Senior Consultant", team: "KNB Projecten", hours: 36 },
  { name: "Victor Prins", level: "Managing Consultant", team: "Discovery", otherTeams: ["ECH"], hours: 40 },
];

const PROJECTS: { client: string; show: boolean; anonymous?: string; domain: string; domainNote?: string; description: string }[] = [
  { client: "Bank Noordkust", show: false, anonymous: "Grote Nederlandse bank", domain: "hypotheken", description: "Vernieuwing van het hypotheekaanvraagproces." },
  { client: "Hypotheekhuis Delta", show: true, domain: "hypotheken", description: "Aansluiting op een nieuwe berichtenstandaard voor hypotheken." },
  { client: "Woonkrediet Oost", show: false, anonymous: "Middelgrote hypotheekverstrekker", domain: "hypotheken", description: "Digitalisering van het acceptatieproces." },
  { client: "Sectorinitiatief Woonpas", show: true, domain: "hypotheken", description: "Opzet van een afsprakenstelsel voor gedeelde klantgegevens." },
  { client: "Notarisnetwerk Zuid", show: true, domain: "notariaat", description: "Beheer en doorontwikkeling van een notariële portaalomgeving." },
  { client: "Notariaatsplatform Linde", show: false, anonymous: "Landelijke beroepsorganisatie", domain: "notariaat", description: "Programma voor vernieuwing van centrale registers." },
  { client: "Stichting Aktewerk", show: true, domain: "notariaat", description: "Invoering van digitale akten in de keten." },
  { client: "Ketenstichting Berichtenverkeer", show: true, domain: "ech", description: "Productbeheer van een berichtenvoorziening tussen notarissen en financiers." },
  { client: "Financiersgroep West", show: false, anonymous: "Groep van financiers", domain: "ech", description: "Aansluiting van nieuwe ketenpartijen op de berichtenvoorziening." },
  { client: "Assurancebureau Kade", show: false, anonymous: "Assurance-dienstverlener", domain: "ech", description: "Voorbereiding op een assurance-onderzoek van de keten." },
  { client: "Vastgoeddata Coöperatie", show: true, domain: "vastgoed", description: "Ontwikkeling van een taxonomie voor woninggegevens." },
  { client: "Woningregister Plus", show: false, anonymous: "Vastgoedplatform", domain: "vastgoed", description: "Verkenning van datadeling tussen woningeigenaren en dienstverleners." },
  { client: "Energiecollectief Horizon", show: true, domain: OTHER_DOMAIN_ID, domainNote: "Energietransitie", description: "Verkenning van een afsprakenstelsel voor energiedata." },
  { client: "Gemeente Rivierstad", show: false, anonymous: "Middelgrote gemeente", domain: OTHER_DOMAIN_ID, domainNote: "Overheid", description: "Procesanalyse voor een nieuwe dienstverleningsketen." },
  { client: "Pensioenhuis Atlas", show: false, anonymous: "Pensioenuitvoerder", domain: OTHER_DOMAIN_ID, domainNote: "Pensioenen", description: "Impactanalyse van een wetswijziging op ketenprocessen." },
];

const ROLES: Record<string, string[]> = {
  "project-programmamanagement": ["Projectleider", "Programmamanager", "PMO-adviseur", "Kwartiermaker"],
  "business-analyse-productownership": ["Business analist", "Product owner", "Procesadviseur"],
  "functioneel-beheer-acceptatie": ["Functioneel beheerder", "Testcoördinator", "Releasemanager"],
  "data-ai-architectuur": ["Informatiearchitect", "Data-adviseur", "Architect"],
  innovatie: ["Innovatieadviseur", "Propositieontwikkelaar"],
  "afsprakenstelsels-ketensamenwerking": ["Adviseur ketensamenwerking", "Governance-adviseur"],
};

const ACTIVITIES = [
  "Opstellen en bewaken van de planning, rapportage aan de stuurgroep.",
  "Analyseren van de huidige processen en uitwerken van de gewenste situatie.",
  "Opstellen van requirements en afstemmen met leveranciers.",
  "Begeleiden van releases en coördineren van acceptatietesten.",
  "Uitwerken van governance en afspraken tussen ketenpartijen.",
  "Ontwerpen van het informatiemodel en de berichtafspraken.",
  "Verkennen en valideren van nieuwe proposities met klanten.",
];

const RESULTS = [
  "Project binnen planning opgeleverd.",
  "Nieuwe werkwijze in gebruik genomen door alle betrokken partijen.",
  "Doorlooptijd van het proces aanzienlijk verkort.",
  "Afsprakenstelsel vastgesteld door het bestuur.",
  null,
];

const EDUCATION = [
  { title: "Bedrijfskunde (MSc)", institution: "Universiteit van Westland" },
  { title: "Informatiekunde (BSc)", institution: "Hogeschool Rivierenland" },
  { title: "Notarieel recht (LLM)", institution: "Universiteit van Westland" },
  { title: "Bestuurskunde (MSc)", institution: "Universiteit Middenland" },
  { title: "Economie (BSc)", institution: "Universiteit Middenland" },
  { title: "Technische Bedrijfskunde (MSc)", institution: "Technische Universiteit Oost" },
];

const TRAININGS: { title: string; type: "certificering" | "cursus" }[] = [
  { title: "PRINCE2 Foundation", type: "certificering" },
  { title: "Professional Scrum Master I", type: "certificering" },
  { title: "ITIL 4 Foundation", type: "certificering" },
  { title: "TOGAF Foundation", type: "certificering" },
  { title: "Wft Hypothecair Krediet", type: "certificering" },
  { title: "BPMN-procesmodellering", type: "cursus" },
  { title: "Adviesvaardigheden", type: "cursus" },
  { title: "Design thinking", type: "cursus" },
];

const SOFTWARE = ["Jira", "Confluence", "Excel", "Power BI", "Visio", "Enterprise Architect", "MS Project", "Miro", "SQL", "TOPdesk"];
const CITIES = ["Utrecht", "Amersfoort", "Zwolle", "Den Haag", "Rotterdam", "Haarlem", "Arnhem", "Breda"];

const LEVEL_BASE: Record<JobLevel, number> = {
  "Junior Consultant": 1,
  "Senior Consultant": 2,
  "Managing Consultant": 3,
  "Principal Consultant": 3,
  Director: 4,
  Extern: 3,
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

// ---------------------------------------------------------------------------
// Build all rows in memory, then insert
// ---------------------------------------------------------------------------

export function buildSeedData() {
  const rnd = createRandom(20261130);
  const skills = taxonomy.vakvaardigheden.items;
  const domains = taxonomy.domeinkennis.items;

  const projects = PROJECTS.map((p) => ({
    id: rnd.uuid(),
    client: p.client,
    showClientName: p.show,
    anonymousDescription: p.anonymous ?? null,
    domainId: p.domain,
    domainNote: p.domainNote ?? null,
    description: p.description,
  }));

  const employees: (typeof schema.employee.$inferInsert)[] = [];
  const competencyScores: (typeof schema.competencyScore.$inferInsert)[] = [];
  const skillLevels: (typeof schema.skillLevel.$inferInsert)[] = [];
  const domainKnowledge: (typeof schema.domainKnowledge.$inferInsert)[] = [];
  const assignments: (typeof schema.assignment.$inferInsert)[] = [];
  const assignmentSkills: (typeof schema.assignmentSkill.$inferInsert)[] = [];
  const education: (typeof schema.education.$inferInsert)[] = [];
  const trainings: (typeof schema.training.$inferInsert)[] = [];
  const softwareSkills: (typeof schema.softwareSkill.$inferInsert)[] = [];

  PEOPLE.forEach((person, index) => {
    const id = rnd.uuid();
    const base = LEVEL_BASE[person.level];
    const [first, ...rest] = person.name.split(" ");
    const emailName = `${first}.${rest.join("")}`.toLowerCase();

    // Skills: 2–4, levels derived from job level.
    const ownSkills = rnd.sample(skills, rnd.int(2, 4)).map((skill) => ({
      skill,
      level: clamp(base + rnd.int(-1, 1), 1, 4),
    }));
    ownSkills.sort((a, b) => b.level - a.level);
    for (const { skill, level } of ownSkills) {
      const validated = rnd.next() < 0.5;
      skillLevels.push({
        employeeId: id,
        skillId: skill.id,
        level,
        specializations: rnd.sample(skill.specialisaties, rnd.int(0, 2)),
        validatedBy: validated ? "Vaardigheden-coach" : null,
        validatedOn: validated ? "2026-09-15" : null,
      });
    }

    // Domains: the team's own domain(s), sometimes one extra.
    const teamDomains = domains.filter((d) => d.teams.includes(person.team) && d.id !== OTHER_DOMAIN_ID);
    const chosenDomains = new Set(teamDomains.map((d) => d.id));
    if (rnd.next() < 0.4) chosenDomains.add(rnd.pick(domains).id);
    for (const domainId of chosenDomains) {
      domainKnowledge.push({
        employeeId: id,
        domainId,
        level: clamp(Math.ceil(base * 0.75) + rnd.int(0, 1), 1, 3),
        note: domainId === OTHER_DOMAIN_ID ? "Energietransitie" : null,
      });
    }

    // Functiehuis: all 19 competencies.
    for (const competency of taxonomy.functiehuis.items) {
      competencyScores.push({
        employeeId: id,
        competencyId: competency.id,
        score: clamp(base + 1 + rnd.int(-1, 1), 1, 5),
        assessedBy: `Teamlead ${person.team}`,
        assessedOn: "2026-06-15",
      });
    }

    // Assignments: 2–6, newest first. The newest one is usually still running.
    const count = rnd.int(2, 6);
    const teamProjects = projects.filter((p) => chosenDomains.has(p.domainId));
    let cursor = addMonths(REFERENCE_MONTH, -rnd.int(1, 10));
    for (let k = 0; k < count; k++) {
      const project = teamProjects.length && rnd.next() < 0.8 ? rnd.pick(teamProjects) : rnd.pick(projects);
      const duration = rnd.int(3, 18);
      let startDate: string;
      let endDate: string | null;
      let hoursPerWeek: number;
      if (k === 0) {
        startDate = cursor;
        const roll = rnd.next();
        endDate = roll < 0.5 ? null : roll < 0.8 ? addMonths(REFERENCE_MONTH, rnd.int(1, 6)) : addMonths(cursor, 1);
        hoursPerWeek = clamp(rnd.int(2, 8) * 4, 8, person.hours);
      } else {
        endDate = addMonths(cursor, -rnd.int(0, 2));
        startDate = addMonths(endDate, -duration);
        hoursPerWeek = rnd.int(4, 9) * 4;
      }
      cursor = startDate;

      const usedSkills = rnd.sample(ownSkills, rnd.int(1, 2));
      const assignmentId = rnd.uuid();
      assignments.push({
        id: assignmentId,
        employeeId: id,
        projectId: project.id,
        role: rnd.pick(ROLES[usedSkills[0].skill.id]),
        startDate,
        endDate,
        hoursPerWeek,
        engagementType: rnd.next() < 0.6 ? "uitvoerend" : "adviserend",
        activities: rnd.pick(ACTIVITIES),
        result: rnd.pick(RESULTS),
        onCv: rnd.next() < 0.9,
      });
      for (const { skill } of usedSkills) assignmentSkills.push({ assignmentId, skillId: skill.id });
    }

    // One employee gets an assignment that has not started yet.
    if (index === 3 && count < 6) {
      const assignmentId = rnd.uuid();
      assignments.push({
        id: assignmentId,
        employeeId: id,
        projectId: projects[6].id,
        role: "Kwartiermaker",
        startDate: addMonths(REFERENCE_MONTH, 1),
        endDate: null,
        hoursPerWeek: 8,
        engagementType: "adviserend",
        activities: "Voorbereiden van de projectstart en inrichten van de projectorganisatie.",
        result: null,
        onCv: true,
      });
      assignmentSkills.push({ assignmentId, skillId: ownSkills[0].skill.id });
    }

    const topSkills = ownSkills.slice(0, 2).map((s) => s.skill.naam.toLowerCase());
    employees.push({
      id,
      name: person.name,
      jobLevel: person.level,
      roleTitle: rnd.pick(ROLES[ownSkills[0].skill.id]),
      primaryTeam: person.team,
      otherTeams: person.otherTeams ?? [],
      intro: `${first} is ${person.level.toLowerCase()} in team ${person.team} en werkt vooral aan ${topSkills.join(" en ")}. ${first} brengt partijen in de keten bij elkaar en zorgt dat afspraken ook in de praktijk werken.`,
      photoPath: null,
      email: `${emailName}@voorbeeld.nl`,
      phone: `06 0000 ${String(index + 1).padStart(4, "0")}`,
      city: rnd.pick(CITIES),
      birthDate: `${rnd.int(1965, 2000)}-${String(rnd.int(1, 12)).padStart(2, "0")}-${String(rnd.int(1, 28)).padStart(2, "0")}`,
      availableHoursPerWeek: person.hours,
    });

    // Education, trainings and software.
    let eduEnd = rnd.int(2000, 2022);
    for (const edu of rnd.sample(EDUCATION, rnd.int(1, 2))) {
      education.push({
        id: rnd.uuid(),
        employeeId: id,
        title: edu.title,
        institution: edu.institution,
        startDate: `${eduEnd - rnd.int(2, 4)}-09-01`,
        endDate: `${eduEnd}-07-01`,
        description: null,
      });
      eduEnd -= rnd.int(3, 5);
    }
    for (const t of rnd.sample(TRAININGS, rnd.int(1, 4))) {
      trainings.push({ id: rnd.uuid(), employeeId: id, title: t.title, year: rnd.int(2015, 2026), type: t.type });
    }
    for (const name of rnd.sample(SOFTWARE, rnd.int(2, 5))) {
      softwareSkills.push({ id: rnd.uuid(), employeeId: id, name });
    }
  });

  return {
    projects,
    employees,
    competencyScores,
    skillLevels,
    domainKnowledge,
    assignments,
    assignmentSkills,
    education,
    trainings,
    softwareSkills,
  };
}

/** Replaces all employee and project data with the fixed test set. Taxonomy must be synced first. */
export async function seed(db: Db) {
  const data = buildSeedData();
  await db.transaction(async (tx) => {
    await tx.delete(schema.cvExport);
    await tx.delete(schema.employee); // cascades to all employee data
    await tx.delete(schema.project);

    await tx.insert(schema.project).values(data.projects);
    await tx.insert(schema.employee).values(data.employees);
    await tx.insert(schema.competencyScore).values(data.competencyScores);
    await tx.insert(schema.skillLevel).values(data.skillLevels);
    await tx.insert(schema.domainKnowledge).values(data.domainKnowledge);
    await tx.insert(schema.assignment).values(data.assignments);
    await tx.insert(schema.assignmentSkill).values(data.assignmentSkills);
    await tx.insert(schema.education).values(data.education);
    await tx.insert(schema.training).values(data.trainings);
    await tx.insert(schema.softwareSkill).values(data.softwareSkills);
  });
  return data;
}
