// House outlines and lot lines from county GIS, via our /api/property routes.
// Coverage starts with Manatee County, FL; elsewhere these return empty results.

import { areaSqFt, centroid, containsPoint, type LatLng } from "@app/shared";

export type Building = { ref: string; outline: LatLng[]; center: LatLng };
export type Parcel = { id: string; address: string | null; acres: number | null; outline: LatLng[] };
export type Bounds = { south: number; west: number; north: number; east: number };

type Ring = [number, number][];
const toLatLngs = (r: Ring): LatLng[] => r.map(([lat, lng]) => ({ lat, lng }));
const toBuilding = (b: { id: string; outline: Ring }): Building => {
  const outline = toLatLngs(b.outline);
  return { ref: b.id, outline, center: centroid(outline) };
};
const toParcel = (p: { id: string; address: string | null; acres: number | null; outline: Ring }): Parcel => ({
  ...p,
  outline: toLatLngs(p.outline),
});

// Snap view boxes to a ~100 m grid so nearby views share cached responses.
const SNAP = 0.001;
const down = (n: number) => (Math.floor(n / SNAP) * SNAP).toFixed(3);
const up = (n: number) => (Math.ceil(n / SNAP) * SNAP).toFixed(3);

export async function fetchArea(b: Bounds, signal?: AbortSignal) {
  const params = new URLSearchParams({ s: down(b.south), w: down(b.west), n: up(b.north), e: up(b.east) });
  const res = await fetch(`/api/property/area?${params}`, { signal });
  if (!res.ok) throw new Error(`Outlines unavailable (${res.status})`);
  const json = await res.json();
  return {
    covered: Boolean(json.covered),
    buildings: (json.buildings ?? []).map(toBuilding) as Building[],
    parcels: (json.parcels ?? []).map(toParcel) as Parcel[],
  };
}

export type PropertyAt = { covered: boolean; parcel: Parcel | null; house: Building | null; buildings: Building[] };

/** The parcel at a point and the main house on it (largest building inside the lot). */
export async function fetchPropertyAt(p: LatLng): Promise<PropertyAt> {
  const params = new URLSearchParams({ lat: p.lat.toFixed(7), lng: p.lng.toFixed(7) });
  const res = await fetch(`/api/property/at?${params}`);
  if (!res.ok) throw new Error(`Property lookup failed (${res.status})`);
  const json = await res.json();
  const parcel = json.parcel ? toParcel(json.parcel) : null;
  const buildings = (json.buildings ?? []).map(toBuilding) as Building[];
  const onLot = parcel ? buildings.filter((b) => containsPoint(parcel.outline, b.center)) : [];
  const house = onLot.sort((a, b) => areaSqFt(b.outline) - areaSqFt(a.outline))[0] ?? null;
  return { covered: Boolean(json.covered), parcel, house, buildings };
}
