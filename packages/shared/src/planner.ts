// Lot planner geometry, shared by web and (later) mobile.
// Everything here is plain math with no map SDK, so it runs anywhere.
// At the scale of a house lot, the earth is flat enough that a simple
// local projection (meters east/north of a reference point) is accurate
// to well under an inch.

export type LatLng = { lat: number; lng: number };
export type XY = { x: number; y: number }; // meters east (x) / north (y)

export const FT_PER_M = 3.28084;
export const SQFT_PER_SQM = FT_PER_M * FT_PER_M;
const M_PER_DEG_LAT = 111_320;

export const ftToM = (ft: number) => ft / FT_PER_M;
export const mToFt = (m: number) => m * FT_PER_M;

/** Project lat/lng to meters relative to an origin. */
export function toLocal(p: LatLng, origin: LatLng): XY {
  const mPerDegLng = M_PER_DEG_LAT * Math.cos((origin.lat * Math.PI) / 180);
  return {
    x: (p.lng - origin.lng) * mPerDegLng,
    y: (p.lat - origin.lat) * M_PER_DEG_LAT,
  };
}

/** Inverse of toLocal. */
export function fromLocal(p: XY, origin: LatLng): LatLng {
  const mPerDegLng = M_PER_DEG_LAT * Math.cos((origin.lat * Math.PI) / 180);
  return {
    lat: origin.lat + p.y / M_PER_DEG_LAT,
    lng: origin.lng + p.x / mPerDegLng,
  };
}

// ---------- Items ----------

export type PlannerItem = {
  id: string;
  type: string;
  label: string;
  center: LatLng;
  widthFt: number; // east-west size before rotation
  lengthFt: number; // north-south size before rotation
  rotationDeg: number; // clockwise from north
};

export type ItemPreset = {
  type: string;
  label: string;
  widthFt: number;
  lengthFt: number;
  color: string;
};

export const ITEM_PRESETS: ItemPreset[] = [
  { type: "shed", label: "Shed", widthFt: 10, lengthFt: 12, color: "#d97706" },
  { type: "pool", label: "Pool", widthFt: 16, lengthFt: 32, color: "#0ea5e9" },
  { type: "patio", label: "Patio", widthFt: 12, lengthFt: 16, color: "#a3a3a3" },
  { type: "pergola", label: "Pergola", widthFt: 12, lengthFt: 12, color: "#92400e" },
  { type: "garden", label: "Garden bed", widthFt: 4, lengthFt: 8, color: "#16a34a" },
  { type: "playset", label: "Play set", widthFt: 12, lengthFt: 20, color: "#e11d48" },
  { type: "firepit", label: "Fire pit area", widthFt: 10, lengthFt: 10, color: "#ea580c" },
  { type: "custom", label: "Custom", widthFt: 10, lengthFt: 10, color: "#8b5cf6" },
];

export function presetFor(type: string): ItemPreset {
  return ITEM_PRESETS.find((p) => p.type === type) ?? ITEM_PRESETS[ITEM_PRESETS.length - 1];
}

/** Corner points of an item, in lat/lng, clockwise starting top-left. */
export function itemCorners(item: PlannerItem): LatLng[] {
  const hw = ftToM(item.widthFt) / 2;
  const hl = ftToM(item.lengthFt) / 2;
  const a = (item.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const local: XY[] = [
    { x: -hw, y: hl },
    { x: hw, y: hl },
    { x: hw, y: -hl },
    { x: -hw, y: -hl },
  ].map(({ x, y }) => ({
    // clockwise rotation (compass bearing)
    x: x * cos + y * sin,
    y: -x * sin + y * cos,
  }));
  return local.map((p) => fromLocal(p, item.center));
}

/** Center of a set of points (used after a polygon is dragged). */
export function centroid(points: LatLng[]): LatLng {
  const n = points.length || 1;
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / n,
    lng: points.reduce((s, p) => s + p.lng, 0) / n,
  };
}

// ---------- Lot ----------

/** Area in square feet (shoelace formula on local coordinates). */
export function areaSqFt(poly: LatLng[]): number {
  if (poly.length < 3) return 0;
  const o = poly[0];
  const pts = poly.map((p) => toLocal(p, o));
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return (Math.abs(sum) / 2) * SQFT_PER_SQM;
}

/** Length of each edge in feet (closing edge included for 3+ points). */
export function edgeLengthsFt(poly: LatLng[]): number[] {
  if (poly.length < 2) return [];
  const o = poly[0];
  const pts = poly.map((p) => toLocal(p, o));
  const n = poly.length >= 3 ? pts.length : pts.length - 1;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    out.push(mToFt(Math.hypot(b.x - a.x, b.y - a.y)));
  }
  return out;
}

export function perimeterFt(poly: LatLng[]): number {
  return edgeLengthsFt(poly).reduce((s, l) => s + l, 0);
}

function pointSegmentDist(p: XY, a: XY, b: XY): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function pointInPolygon(p: XY, poly: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export type Setback = {
  /** Closest distance from the item's outline to a lot line, in feet. */
  nearestFt: number;
  /** True when every corner of the item is inside the lot. */
  inside: boolean;
};

/**
 * How close an item comes to the lot lines. Checks the item's corners against
 * the lot edges, and the lot's corners against the item's edges, which covers
 * every case for straight-edged shapes.
 */
export function setback(item: PlannerItem, lot: LatLng[]): Setback | null {
  if (lot.length < 3) return null;
  const o = lot[0];
  const L = lot.map((p) => toLocal(p, o));
  const C = itemCorners(item).map((p) => toLocal(p, o));
  const inside = C.every((c) => pointInPolygon(c, L));
  let best = Infinity;
  for (const c of C) {
    for (let i = 0; i < L.length; i++) best = Math.min(best, pointSegmentDist(c, L[i], L[(i + 1) % L.length]));
  }
  for (const l of L) {
    for (let i = 0; i < C.length; i++) best = Math.min(best, pointSegmentDist(l, C[i], C[(i + 1) % C.length]));
  }
  return { nearestFt: mToFt(best), inside };
}

/** True when the point is inside the polygon. */
export function containsPoint(poly: LatLng[], p: LatLng): boolean {
  if (poly.length < 3) return false;
  const o = poly[0];
  return pointInPolygon(toLocal(p, o), poly.map((q) => toLocal(q, o)));
}

/** Distance in feet from a point to a polygon's outline (0 when inside). */
export function distanceToPolygonFt(poly: LatLng[], p: LatLng): number {
  if (poly.length === 0) return Infinity;
  if (containsPoint(poly, p)) return 0;
  const o = p;
  const pts = poly.map((q) => toLocal(q, o));
  const origin = { x: 0, y: 0 };
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    best = Math.min(best, pointSegmentDist(origin, pts[i], pts[(i + 1) % pts.length]));
  }
  return mToFt(best);
}

// ---------- Fitting items to the property ----------

const norm360 = (d: number) => ((d % 360) + 360) % 360;

/**
 * The direction the property "faces": bearing (0–89°, clockwise from north) of
 * its longest edge, folded into one quadrant. Items rotated by this line up
 * with the house and lot lines.
 */
export function layoutAngleDeg(poly: LatLng[]): number {
  if (poly.length < 2) return 0;
  const o = poly[0];
  const pts = poly.map((p) => toLocal(p, o));
  let best = 0;
  let angle = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > best) {
      best = len;
      angle = (Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI; // clockwise from north
    }
  }
  return Math.round(norm360(angle) % 90);
}

function segmentsCross(a: XY, b: XY, c: XY, d: XY): boolean {
  const cross = (p: XY, q: XY, r: XY) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function polysOverlap(a: XY[], b: XY[]): boolean {
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      if (segmentsCross(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) return true;
    }
  }
  return pointInPolygon(a[0], b) || pointInPolygon(b[0], a);
}

/**
 * Best open spot for an item: fully inside the lot, clear of the house and
 * other items, preferring the roomiest part of the yard. Returns null when
 * nothing fits.
 */
export function findOpenSpot(
  item: PlannerItem,
  lot: LatLng[],
  obstacles: LatLng[][],
  stepFt = 3,
): LatLng | null {
  if (lot.length < 3) return null;
  const o = lot[0];
  const L = lot.map((p) => toLocal(p, o));
  const obs = obstacles.filter((ob) => ob.length >= 3).map((ob) => ob.map((p) => toLocal(p, o)));
  const xs = L.map((p) => p.x);
  const ys = L.map((p) => p.y);
  const step = ftToM(stepFt);
  const margin = ftToM(1.5); // keep a little gap from lot lines and other things

  const edgesOf = (poly: XY[]) => poly.map((p, i) => [p, poly[(i + 1) % poly.length]] as const);
  const lotEdges = edgesOf(L);
  const obsEdges = obs.flatMap(edgesOf);

  let best: { c: XY; score: number } | null = null;
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += step) {
    for (let y = Math.min(...ys); y <= Math.max(...ys); y += step) {
      const center = fromLocal({ x, y }, o);
      const C = itemCorners({ ...item, center }).map((p) => toLocal(p, o));
      if (!C.every((c) => pointInPolygon(c, L))) continue;
      if (obs.some((ob) => polysOverlap(C, ob))) continue;
      // Clearance: how far the item sits from lot lines and obstacles.
      let clear = Infinity;
      for (const c of C) {
        for (const [a, b] of lotEdges) clear = Math.min(clear, pointSegmentDist(c, a, b));
        for (const [a, b] of obsEdges) clear = Math.min(clear, pointSegmentDist(c, a, b));
      }
      if (clear < margin) continue;
      const score = Math.min(clear, ftToM(12)); // past ~12 ft, extra room doesn't matter
      if (!best || score > best.score + 1e-6) best = { c: { x, y }, score };
    }
  }
  return best ? fromLocal(best.c, o) : null;
}

export function newItem(type: string, center: LatLng): PlannerItem {
  const p = presetFor(type);
  return {
    id: `${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    label: p.label,
    center,
    widthFt: p.widthFt,
    lengthFt: p.lengthFt,
    rotationDeg: 0,
  };
}
