import type { Profile } from "@/lib/profile";
import type { TaxonomyOptions } from "@/lib/taxonomy-options";

// Data embedded in the demo HTML. Shared by scripts/build-demo.ts and the browser code.

/** Profile as JSON: the only timestamp (updatedAt) becomes an ISO string. */
export type DemoProfile = Omit<Profile, "updatedAt"> & { updatedAt: string };

export type DemoEmployee = Pick<Profile, "id" | "name" | "jobLevel" | "roleTitle" | "primaryTeam" | "otherTeams"> & {
  freeHours: number;
  availableHours: number;
};

export type DemoData = {
  generatedAt: string;
  taxonomy: TaxonomyOptions;
  /** Sorted by name, as listEmployees. */
  employees: DemoEmployee[];
  profiles: Record<string, DemoProfile>;
};

export const DATA_ELEMENT_ID = "demo-data";
export const TEMPLATE_ELEMENT_ID = "demo-word-template";
