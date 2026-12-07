// The property at a point: the county parcel (lot lines, address, acreage) and
// the building footprints on it. Empty result outside covered counties.

import { NextResponse, type NextRequest } from "next/server";
import { buildingsInBox, inCoverage, parcelAt } from "@/lib/server/county";

export const maxDuration = 30;
const CACHE = { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" };

export async function GET(req: NextRequest) {
  const lat = Number(req.nextUrl.searchParams.get("lat"));
  const lng = Number(req.nextUrl.searchParams.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json({ error: "Invalid point" }, { status: 400 });
  }
  if (!inCoverage(lat, lng)) {
    return NextResponse.json({ covered: false, parcel: null, buildings: [] }, { headers: CACHE });
  }
  try {
    const parcel = await parcelAt(lat, lng);
    if (!parcel) return NextResponse.json({ covered: true, parcel: null, buildings: [] }, { headers: CACHE });
    const lats = parcel.outline.map((p) => p[0]);
    const lngs = parcel.outline.map((p) => p[1]);
    const buildings = await buildingsInBox(Math.min(...lats), Math.min(...lngs), Math.max(...lats), Math.max(...lngs));
    return NextResponse.json({ covered: true, parcel, buildings }, { headers: CACHE });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
