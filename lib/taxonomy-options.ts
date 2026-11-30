import { taxonomy } from "@/db/taxonomy";

// Serializable taxonomy subset for client components (db/taxonomy reads from disk).
export function getTaxonomyOptions() {
  return {
    competencies: taxonomy.functiehuis.items.map(({ id, naam }) => ({ id, name: naam })),
    competencyScale: taxonomy.functiehuis.schaal,
    skills: taxonomy.vakvaardigheden.items.map(({ id, naam, specialisaties }) => ({
      id,
      name: naam,
      specializations: specialisaties,
    })),
    skillScale: taxonomy.vakvaardigheden.schaal,
    domains: taxonomy.domeinkennis.items.map(({ id, naam }) => ({ id, name: naam })),
    domainScale: taxonomy.domeinkennis.schaal,
  };
}

export type TaxonomyOptions = ReturnType<typeof getTaxonomyOptions>;
