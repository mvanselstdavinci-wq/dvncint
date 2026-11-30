// Plain constants shared by the schema, server code and client components.

export const JOB_LEVELS = [
  "Junior Consultant",
  "Senior Consultant",
  "Managing Consultant",
  "Principal Consultant",
  "Director",
  "Extern",
] as const;

// Same spelling as domeinkennis.items[].teams in data/taxonomie.json.
export const TEAMS = ["ECH", "Hypotheken", "KNB Beheer", "KNB Projecten", "Discovery"] as const;

export const ENGAGEMENT_TYPES = ["uitvoerend", "adviserend"] as const;
export const TRAINING_TYPES = ["certificering", "cursus"] as const;
export const EXPORT_FORMATS = ["docx", "pdf", "pptx"] as const;

// Domain id that requires a free-text note (see "toelichting" in the taxonomy).
export const OTHER_DOMAIN_ID = "overig";

// Local embedded database used when DATABASE_URL is not set.
export const PGLITE_DIR = ".data/pglite";
