// Server-side proxy for OpenStreetMap building outlines.
// Overpass rejects many direct browser requests (406 / no CORS headers), so the
// planner asks this route instead. Responses are cached at Vercel's edge per box.

import { NextResponse, type NextRequest } from "next/server";

export const maxDuration = 30;

const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];
const MAX_SPAN_DEG = 0.03; // about 3 km; enough for a zoomed-in neighborhood view
const USER_AGENT = "LotPlanner/0.1 (https://github.com/oliverbodden/app-foundation)";

type OverpassWay = { type: string; id: number; geometry?: { lat: number; lon: number }[] };

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const [s, w, n, e] = ["s", "w", "n", "e"].map((k) => Number(q.get(k)));
  const valid =
    [s, w, n, e].every(Number.isFinite) &&
    s < n &&
    w < e &&
    Math.abs(s) <= 90 &&
    Math.abs(n) <= 90 &&
    Math.abs(w) <= 180 &&
    Math.abs(e) <= 180;
  if (!valid) return NextResponse.json({ error: "Invalid bounding box" }, { status: 400 });
  if (n - s > MAX_SPAN_DEG || e - w > MAX_SPAN_DEG) {
    return NextResponse.json({ error: "Area too large; zoom in" }, { status: 400 });
  }

  const query = `[out:json][timeout:20];way["building"](${s},${w},${n},${e});out geom;`;
  let lastStatus = 502;

  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
          "User-Agent": USER_AGENT,
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(20_000),
        cache: "no-store",
      });
      if (!res.ok) {
        lastStatus = res.status;
        continue;
      }
      const json = (await res.json()) as { elements?: OverpassWay[] };
      const buildings = (json.elements ?? [])
        .filter((el) => el.type === "way" && el.geometry && el.geometry.length >= 4)
        .map((el) => ({
          id: el.id,
          // OSM repeats the first point to close the ring; drop it.
          outline: el.geometry!.slice(0, -1).map((g) => [round(g.lat), round(g.lon)]),
        }));
      return NextResponse.json(
        { buildings },
        { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } },
      );
    } catch {
      // try the next mirror
    }
  }
  return NextResponse.json({ error: "Outline service unavailable" }, { status: lastStatus >= 500 ? lastStatus : 502 });
}

const round = (n: number) => Math.round(n * 1e7) / 1e7;
