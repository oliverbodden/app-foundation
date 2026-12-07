// Building outlines from OpenStreetMap, fetched through our own /api/buildings
// route (Overpass blocks many direct browser requests).

import { centroid, type LatLng } from "@app/shared";

export type Building = { ref: string; outline: LatLng[]; center: LatLng };
export type Bounds = { south: number; west: number; north: number; east: number };

// Snap boxes to a ~100 m grid so nearby views share the same cached response.
const SNAP = 0.001;
const down = (n: number) => Math.floor(n / SNAP) * SNAP;
const up = (n: number) => Math.ceil(n / SNAP) * SNAP;

export async function fetchBuildings(b: Bounds, signal?: AbortSignal): Promise<Building[]> {
  const params = new URLSearchParams({
    s: down(b.south).toFixed(3),
    w: down(b.west).toFixed(3),
    n: up(b.north).toFixed(3),
    e: up(b.east).toFixed(3),
  });
  const res = await fetch(`/api/buildings?${params}`, { signal });
  if (!res.ok) throw new Error(`Outlines unavailable (${res.status})`);
  const json = (await res.json()) as { buildings: { id: number; outline: [number, number][] }[] };
  return json.buildings.map((bld) => {
    const outline = bld.outline.map(([lat, lng]) => ({ lat, lng }));
    return { ref: `osm:way/${bld.id}`, outline, center: centroid(outline) };
  });
}

/** A small box around a point, about `meters` in each direction. */
export function boundsAround(p: LatLng, meters = 90): Bounds {
  const dLat = meters / 111_320;
  const dLng = meters / (111_320 * Math.cos((p.lat * Math.PI) / 180));
  return { south: p.lat - dLat, west: p.lng - dLng, north: p.lat + dLat, east: p.lng + dLng };
}
