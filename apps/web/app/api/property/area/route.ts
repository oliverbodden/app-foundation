// Building footprints and parcel lines inside a map view (zoomed-in only).

import { NextResponse, type NextRequest } from "next/server";
import { buildingsInBox, inCoverage, parcelsInBox } from "@/lib/server/county";

export const maxDuration = 30;
const MAX_SPAN_DEG = 0.012; // roughly 1.2 km; the planner only asks when zoomed in
const CACHE = { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" };

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const [s, w, n, e] = ["s", "w", "n", "e"].map((k) => Number(q.get(k)));
  if (![s, w, n, e].every(Number.isFinite) || s >= n || w >= e) {
    return NextResponse.json({ error: "Invalid bounding box" }, { status: 400 });
  }
  if (n - s > MAX_SPAN_DEG || e - w > MAX_SPAN_DEG) {
    return NextResponse.json({ error: "Area too large; zoom in" }, { status: 400 });
  }
  if (!inCoverage((s + n) / 2, (w + e) / 2)) {
    return NextResponse.json({ covered: false, buildings: [], parcels: [] }, { headers: CACHE });
  }
  try {
    const [buildings, parcels] = await Promise.all([buildingsInBox(s, w, n, e), parcelsInBox(s, w, n, e)]);
    return NextResponse.json({ covered: true, buildings, parcels }, { headers: CACHE });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
