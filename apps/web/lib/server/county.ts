// County GIS lookups (server only). Starts with Manatee County, FL open data:
// official parcels (lot lines) and building footprints. Other counties can be
// added to SOURCES later.


export type Ring = [number, number][]; // [lat, lng] pairs, not closed
export type CountyParcel = { id: string; address: string | null; acres: number | null; outline: Ring };
export type CountyBuilding = { id: string; outline: Ring };

const MANATEE = "https://www.mymanatee.org/gisits/rest/services/opendata/General/FeatureServer";
const SOURCES = {
  parcels: `${MANATEE}/0/query`,
  buildings: `${MANATEE}/2/query`,
};

type Geometry =
  | { type: "Polygon"; coordinates: number[][][] }
  | { type: "MultiPolygon"; coordinates: number[][][][] };
type Feature = { id?: number | string; properties?: Record<string, unknown>; geometry: Geometry | null };

async function query(url: string, params: Record<string, string>): Promise<Feature[]> {
  const body = new URLSearchParams({
    inSR: "4326",
    outSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    returnGeometry: "true",
    f: "geojson",
    ...params,
  });
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/geo+json, application/json" },
    body,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`County GIS ${res.status}`);
  const json = (await res.json()) as { features?: Feature[]; error?: { message?: string } };
  if (json.error) throw new Error(`County GIS: ${json.error.message ?? "error"}`);
  return json.features ?? [];
}

/** Largest outer ring of a polygon, as [lat, lng] pairs without the closing point. */
function outerRing(g: Geometry | null): Ring | null {
  if (!g) return null;
  const rings = g.type === "Polygon" ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]);
  let best: number[][] | null = null;
  let bestArea = -1;
  for (const r of rings) {
    if (!r || r.length < 4) continue;
    let a = 0;
    for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1];
    if (Math.abs(a) > bestArea) {
      bestArea = Math.abs(a);
      best = r;
    }
  }
  if (!best) return null;
  const pts = best.map(([lng, lat]) => [round(lat), round(lng)] as [number, number]);
  const [f, l] = [pts[0], pts[pts.length - 1]];
  return f[0] === l[0] && f[1] === l[1] ? pts.slice(0, -1) : pts;
}

const round = (n: number) => Math.round(n * 1e7) / 1e7;

const titleCase = (s: string) =>
  s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Fl)\b/g, "FL");

function toParcel(f: Feature): CountyParcel | null {
  const outline = outerRing(f.geometry);
  if (!outline) return null;
  const p = f.properties ?? {};
  const addr = typeof p.PRIMARY_ADDRESS === "string" && p.PRIMARY_ADDRESS.trim() ? titleCase(p.PRIMARY_ADDRESS.trim()) : null;
  const acres = Number(p.ACRES);
  return { id: String(p.PARCEL_ID ?? f.id ?? ""), address: addr, acres: Number.isFinite(acres) ? acres : null, outline };
}

function toBuilding(f: Feature): CountyBuilding | null {
  const outline = outerRing(f.geometry);
  if (!outline) return null;
  const id = f.id ?? f.properties?.OBJECTID ?? f.properties?.objectid;
  return { id: `manatee:bldg/${id}`, outline };
}

export async function parcelAt(lat: number, lng: number): Promise<CountyParcel | null> {
  const feats = await query(SOURCES.parcels, {
    geometry: `${lng},${lat}`,
    geometryType: "esriGeometryPoint",
    outFields: "PARCEL_ID,PRIMARY_ADDRESS,ACRES",
  });
  for (const f of feats) {
    const p = toParcel(f);
    if (p) return p;
  }
  return null;
}

export async function buildingsInBox(s: number, w: number, n: number, e: number): Promise<CountyBuilding[]> {
  const feats = await query(SOURCES.buildings, {
    geometry: `${w},${s},${e},${n}`,
    geometryType: "esriGeometryEnvelope",
    outFields: "OBJECTID",
    resultRecordCount: "1500",
  });
  return feats.map(toBuilding).filter((b): b is CountyBuilding => b !== null);
}

export async function parcelsInBox(s: number, w: number, n: number, e: number): Promise<CountyParcel[]> {
  const feats = await query(SOURCES.parcels, {
    geometry: `${w},${s},${e},${n}`,
    geometryType: "esriGeometryEnvelope",
    outFields: "PARCEL_ID,PRIMARY_ADDRESS,ACRES",
    resultRecordCount: "1500",
  });
  return feats.map(toParcel).filter((p): p is CountyParcel => p !== null);
}

/** True when a point is roughly within Manatee County's extent (fast pre-check). */
export function inCoverage(lat: number, lng: number): boolean {
  return lat > 27.2 && lat < 27.7 && lng > -82.9 && lng < -81.9;
}
