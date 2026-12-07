import type { SupabaseClient } from "@supabase/supabase-js";
import type { LatLng, PlannerItem } from "./planner";

/** A saved home plan. `id` is null until it's first saved. */
export type Project = {
  id: string | null;
  name: string;
  address: string | null;
  center: LatLng;
  buildingRef: string | null;
  footprint: LatLng[];
  lot: LatLng[];
  items: PlannerItem[];
  notes: string;
  updatedAt?: string;
};

type Row = {
  id: string;
  name: string;
  address: string | null;
  center: LatLng;
  building_ref: string | null;
  footprint: LatLng[];
  lot: LatLng[];
  items: PlannerItem[];
  notes: string;
  updated_at: string;
};

const fromRow = (r: Row): Project => ({
  id: r.id,
  name: r.name,
  address: r.address,
  center: r.center,
  buildingRef: r.building_ref,
  footprint: r.footprint ?? [],
  lot: r.lot ?? [],
  items: r.items ?? [],
  notes: r.notes ?? "",
  updatedAt: r.updated_at,
});

const toRow = (p: Project) => ({
  name: p.name.trim() || "My home",
  address: p.address,
  center: p.center,
  building_ref: p.buildingRef,
  footprint: p.footprint,
  lot: p.lot,
  items: p.items,
  notes: p.notes,
});

export function draftProject(fields: Partial<Project> & { center: LatLng }): Project {
  return {
    id: null,
    name: "My home",
    address: null,
    buildingRef: null,
    footprint: [],
    lot: [],
    items: [],
    notes: "",
    ...fields,
  };
}

export async function listProjects(db: SupabaseClient): Promise<Project[]> {
  const { data, error } = await db.from("projects").select("*").order("updated_at", { ascending: false });
  if (error) throw error;
  return (data as Row[]).map(fromRow);
}

/** Insert (when id is null) or update a project. Returns the saved version. */
export async function saveProject(db: SupabaseClient, p: Project): Promise<Project> {
  const query = p.id
    ? db.from("projects").update(toRow(p)).eq("id", p.id).select().single()
    : db.from("projects").insert(toRow(p)).select().single();
  const { data, error } = await query;
  if (error) throw error;
  return fromRow(data as Row);
}

export async function deleteProject(db: SupabaseClient, id: string): Promise<void> {
  const { error } = await db.from("projects").delete().eq("id", id);
  if (error) throw error;
}
