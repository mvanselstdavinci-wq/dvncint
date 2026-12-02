import { JOB_LEVEL_RANK, type SearchParams } from "@/lib/search-params";
import type { DemoData } from "./data";

// In-memory equivalent of searchEmployees (lib/search.ts). Same rules: every filter must match,
// team matches the primary and the other teams, sort on free hours or level, ties by name.
// tests/demo/search.test.ts checks that both give the same results.

export function searchProfiles(data: Pick<DemoData, "employees" | "profiles">, params: SearchParams) {
  const requested = params.vaardigheid.map((s) => s.skillId);

  const results = data.employees.flatMap((e) => {
    const profile = data.profiles[e.id];
    const levels = new Map(profile.skillLevels.map((s) => [s.skillId, s.level]));
    if (!params.vaardigheid.every(({ skillId, minLevel }) => (levels.get(skillId) ?? 0) >= minLevel)) return [];
    if (params.domein && !profile.domainKnowledge.some((d) => d.domainId === params.domein)) return [];
    if (params.team && e.primaryTeam !== params.team && !e.otherTeams.includes(params.team)) return [];
    if (params.niveau && e.jobLevel !== params.niveau) return [];
    if (params.vrij != null && e.freeHours < params.vrij) return [];

    const skills = profile.skillLevels
      .filter((s) => !requested.length || requested.includes(s.skillId))
      .map(({ skillId, level }) => ({ skillId, level }))
      .sort((a, b) => (requested.length ? requested.indexOf(a.skillId) - requested.indexOf(b.skillId) : b.level - a.level));
    const levelScore = requested.length ? skills.reduce((sum, s) => sum + s.level, 0) : JOB_LEVEL_RANK[e.jobLevel];
    return [
      {
        id: e.id,
        name: e.name,
        jobLevel: e.jobLevel,
        roleTitle: e.roleTitle,
        primaryTeam: e.primaryTeam,
        otherTeams: e.otherTeams,
        freeHours: e.freeHours,
        skills,
        levelScore,
      },
    ];
  });

  const direction = params.richting === "asc" ? 1 : -1;
  const key = params.sorteer === "niveau" ? "levelScore" : "freeHours";
  return results.sort((a, b) => (a[key] - b[key]) * direction || a.name.localeCompare(b.name, "nl"));
}
