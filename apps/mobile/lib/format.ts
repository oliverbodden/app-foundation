import { CATEGORY_LABEL, costLabel, driveMinutes, durationLabel, type Activity, type Family, type Filters } from "@app/shared";

export function whenLabel(iso: string | null): string {
  if (!iso) return "Sometime soon";
  const d = new Date(iso);
  const today = new Date();
  const days = Math.round(
    (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() -
      new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) /
      86_400_000
  );
  if (days < 0) return "Overdue: did you go?";
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: "long" });
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function kindLabel(a: Pick<Activity, "kind" | "category">): string {
  const k = a.kind === "root" ? "Root" : "Route";
  return a.category ? `${k} · ${CATEGORY_LABEL[a.category]}` : k;
}

/** "Free · 15 min away · 1–2 hrs" */
export function metaLine(a: Activity, family: Family | null): string {
  const parts = [costLabel(a.cost_level)];
  const drive = driveMinutes(family, a);
  if (drive != null) parts.push(`${drive} min away`);
  else if (a.kind === "root" && !a.place_name) parts.push("At home");
  parts.push(durationLabel(a.duration_min));
  return parts.join(" · ");
}

const TIME = { short: "1–2 hours", half: "Half day", day: "All day" };
const BUDGET = { free: "Free", low: "$", any: "Any budget" };
const ENERGY = { chill: "Chill", some: "Some energy", go: "Let's go" };
export function filtersLine(f: Filters, family: Family | null): string {
  const parts = [BUDGET[f.budget], TIME[f.time], ENERGY[f.energy]];
  if (family?.home_area) parts.push(`near ${family.home_area}`);
  return parts.join(" · ");
}
