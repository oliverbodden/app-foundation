// Building outlines from OpenStreetMap, via the public Overpass API.
// Google Maps doesn't expose house outlines, but OSM has them for most US
// neighborhoods (often imported from Microsoft's building footprints).

import { centroid, type LatLng } from "@app/shared";

export type Building = { ref: string; outline: LatLng[]; center: LatLng };
export type Bounds = { south: number; west: number; north: number; east: number };

const ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];

type OverpassWay = { type: "way"; id: number; geometry?: { lat: number; lon: number }[] };

export async function fetchBuildings(b: Bounds, signal?: AbortSignal): Promise<Building[]> {
  const bbox = [b.south, b.west, b.north, b.east].map((n) => n.toFixed(6)).join(",");
  const query = `[out:json][timeout:20];way["building"](${bbox});out geom;`;
  let lastError: unknown;

  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        body: new URLSearchParams({ data: query }),
        signal,
      });
      if (!res.ok) throw new Error(`Overpass ${res.status}`);
      const json = (await res.json()) as { elements: OverpassWay[] };
      return json.elements
        .filter((el) => el.type === "way" && el.geometry && el.geometry.length >= 4)
        .map((el) => {
          const pts = el.geometry!.map((g) => ({ lat: g.lat, lng: g.lon }));
          // OSM closes rings by repeating the first point; drop the duplicate.
          const outline = pts.slice(0, pts.length - 1);
          return { ref: `osm:way/${el.id}`, outline, center: centroid(outline) };
        });
    } catch (e) {
      if (signal?.aborted) throw e;
      lastError = e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Couldn't load building outlines");
}

/** A small box around a point, about `meters` in each direction. */
export function boundsAround(p: LatLng, meters = 90): Bounds {
  const dLat = meters / 111_320;
  const dLng = meters / (111_320 * Math.cos((p.lat * Math.PI) / 180));
  return { south: p.lat - dLat, west: p.lng - dLng, north: p.lat + dLat, east: p.lng + dLng };
}
