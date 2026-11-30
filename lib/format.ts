// Display helpers for Dutch UI text.

const monthYear = new Intl.DateTimeFormat("nl-NL", { month: "short", year: "numeric" });
const fullDate = new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", year: "numeric" });
const hoursFormat = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 1 });

export function formatMonth(iso: string) {
  return monthYear.format(new Date(`${iso}T00:00:00`));
}

export function formatDate(value: string | Date) {
  return fullDate.format(typeof value === "string" ? new Date(`${value}T00:00:00`) : value);
}

export function formatPeriod(start: string | null, end: string | null) {
  if (!start) return end ? `tot ${formatMonth(end)}` : "";
  return `${formatMonth(start)} – ${end ? formatMonth(end) : "heden"}`;
}

export function formatHours(hours: number | null | undefined) {
  return hours == null ? "–" : `${hoursFormat.format(hours)} u`;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** "Senior: neemt de leiding ..." -> "Senior" */
export function scaleLabel(description: string | undefined) {
  return description?.split(":")[0] ?? "";
}
