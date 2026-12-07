"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ITEM_PRESETS,
  areaSqFt,
  centroid,
  edgeLengthsFt,
  itemCorners,
  newItem,
  perimeterFt,
  presetFor,
  setback,
  type LatLng,
  type PlannerItem,
} from "@app/shared";
import { loadGoogleMaps, onMapsAuthFailure, type MapsLibs } from "@/lib/googleMaps";
import styles from "./planner.module.css";

const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
const STORAGE_KEY = "lotPlanner:v1";
const DEFAULT_VIEW = { center: { lat: 39.5, lng: -98.35 }, zoom: 4 }; // continental US

type Saved = { lot: LatLng[]; items: PlannerItem[]; view?: { center: LatLng; zoom: number } };

function loadSaved(): Saved | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

function save(data: Saved) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage can be unavailable (private mode, embedded views). The plan still works for this visit.
  }
}

const fmt = (n: number, digits = 0) =>
  n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });

const pathToLatLngs = (path: google.maps.MVCArray<google.maps.LatLng>): LatLng[] =>
  path.getArray().map((p) => ({ lat: p.lat(), lng: p.lng() }));

export default function Planner() {
  const mapDiv = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const libsRef = useRef<MapsLibs | null>(null);
  const geocoderRef = useRef<google.maps.Geocoder | null>(null);
  const lotPolyRef = useRef<google.maps.Polygon | null>(null);
  const lotPathRef = useRef<google.maps.MVCArray<google.maps.LatLng> | null>(null);
  const itemPolysRef = useRef(new Map<string, google.maps.Polygon>());
  const tracingRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [tracing, setTracing] = useState(false);
  const [lot, setLot] = useState<LatLng[]>([]);
  const [items, setItems] = useState<PlannerItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Keep the latest view so we can save it alongside the plan.
  const viewRef = useRef(DEFAULT_VIEW);

  // ---------- Map setup ----------

  const watchLotPath = useCallback((path: google.maps.MVCArray<google.maps.LatLng>) => {
    const sync = () => setLot(pathToLatLngs(path));
    path.addListener("insert_at", sync);
    path.addListener("set_at", sync);
    path.addListener("remove_at", sync);
  }, []);

  useEffect(() => {
    if (!API_KEY) return;
    let cancelled = false;
    onMapsAuthFailure((msg) => !cancelled && setError(msg));

    loadGoogleMaps(API_KEY)
      .then((libs) => {
        if (cancelled || !mapDiv.current) return;
        libsRef.current = libs;
        const saved = loadSaved();
        const view = saved?.view ?? DEFAULT_VIEW;
        viewRef.current = view;

        const map = new libs.Map(mapDiv.current, {
          center: view.center,
          zoom: view.zoom,
          mapTypeId: "satellite",
          tilt: 0,
          heading: 0,
          rotateControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          mapTypeControl: false,
          clickableIcons: false,
          gestureHandling: "greedy",
        });
        mapRef.current = map;
        geocoderRef.current = new libs.Geocoder();

        // Give the outline an explicit (possibly empty) path so there's always
        // something to add corners to and listen on.
        const lotPath = new libs.MVCArray<google.maps.LatLng>(
          (saved?.lot ?? []).map((p) => new libs.LatLng(p.lat, p.lng)),
        );
        const lotPoly = new libs.Polygon({
          map,
          // A list holding one outline, so an empty outline isn't ambiguous.
          paths: new libs.MVCArray<google.maps.MVCArray<google.maps.LatLng>>([lotPath]),
          strokeColor: "#facc15",
          strokeWeight: 3,
          fillColor: "#facc15",
          fillOpacity: 0.08,
          editable: true,
          clickable: true,
          zIndex: 1,
        });
        lotPolyRef.current = lotPoly;
        lotPathRef.current = lotPath;
        watchLotPath(lotPath);

        map.addListener("click", (e: google.maps.MapMouseEvent) => {
          if (tracingRef.current && e.latLng) {
            lotPath.push(e.latLng);
          } else {
            setSelectedId(null);
          }
        });
        map.addListener("idle", () => {
          const c = map.getCenter();
          if (c) viewRef.current = { center: { lat: c.lat(), lng: c.lng() }, zoom: map.getZoom() ?? 20 };
        });

        if (saved) {
          setLot(saved.lot ?? []);
          setItems(saved.items ?? []);
        }
        setReady(true);
      })
      .catch((e: Error) => !cancelled && setError(e.message));

    return () => {
      cancelled = true;
    };
  }, [watchLotPath]);

  // ---------- Keep item polygons in sync with state ----------

  useEffect(() => {
    const map = mapRef.current;
    const libs = libsRef.current;
    if (!ready || !map || !libs) return;
    const polys = itemPolysRef.current;

    for (const item of items) {
      let poly = polys.get(item.id);
      if (!poly) {
        poly = new libs.Polygon({ map, draggable: true, zIndex: 2 });
        const id = item.id;
        const p = poly;
        poly.addListener("mousedown", () => setSelectedId(id));
        poly.addListener("click", () => setSelectedId(id));
        poly.addListener("dragend", () => {
          const center = centroid(pathToLatLngs(p.getPath()));
          setItems((prev) => prev.map((it) => (it.id === id ? { ...it, center } : it)));
        });
        polys.set(item.id, poly);
      }
      const color = presetFor(item.type).color;
      const selected = item.id === selectedId;
      poly.setOptions({
        paths: itemCorners(item),
        fillColor: color,
        fillOpacity: selected ? 0.6 : 0.45,
        strokeColor: selected ? "#ffffff" : color,
        strokeWeight: selected ? 3 : 1.5,
        clickable: !tracing,
      });
    }

    for (const [id, poly] of polys) {
      if (!items.some((it) => it.id === id)) {
        google.maps.event.clearInstanceListeners(poly);
        poly.setMap(null);
        polys.delete(id);
      }
    }
  }, [items, selectedId, ready, tracing]);

  // ---------- Save on every change ----------

  useEffect(() => {
    if (ready) save({ lot, items, view: viewRef.current });
  }, [lot, items, ready]);

  // ---------- Actions ----------

  async function onSearch(e: FormEvent) {
    e.preventDefault();
    const geocoder = geocoderRef.current;
    const map = mapRef.current;
    if (!geocoder || !map || !address.trim()) return;
    setError(null);
    try {
      const { results } = await geocoder.geocode({ address });
      const loc = results[0]?.geometry.location;
      if (!loc) throw new Error("Address not found");
      map.setCenter(loc);
      map.setZoom(20);
    } catch {
      setError("Couldn't find that address. Try adding the city and state.");
    }
  }

  function startTracing() {
    const poly = lotPolyRef.current;
    if (!poly) return;
    if (lot.length > 0 && !window.confirm("Start over and trace a new lot outline?")) return;
    lotPathRef.current?.clear();
    setLot([]);
    setSelectedId(null);
    tracingRef.current = true;
    setTracing(true);
    poly.setOptions({ clickable: false });
  }

  function finishTracing() {
    tracingRef.current = false;
    setTracing(false);
    lotPolyRef.current?.setOptions({ clickable: true });
  }

  function undoPoint() {
    const path = lotPathRef.current;
    if (path && path.getLength() > 0) path.pop();
  }

  function clearLot() {
    lotPathRef.current?.clear();
    setLot([]);
  }

  function addItem(type: string) {
    const c = mapRef.current?.getCenter();
    if (!c) return;
    const item = newItem(type, { lat: c.lat(), lng: c.lng() });
    setItems((prev) => [...prev, item]);
    setSelectedId(item.id);
  }

  function updateSelected(patch: Partial<PlannerItem>) {
    setItems((prev) => prev.map((it) => (it.id === selectedId ? { ...it, ...patch } : it)));
  }

  function duplicateSelected() {
    const src = items.find((it) => it.id === selectedId);
    if (!src) return;
    const copy: PlannerItem = {
      ...src,
      id: newItem(src.type, src.center).id,
      center: { lat: src.center.lat - 0.00003, lng: src.center.lng + 0.00003 }, // nudge ~10 ft
    };
    setItems((prev) => [...prev, copy]);
    setSelectedId(copy.id);
  }

  function deleteSelected() {
    setItems((prev) => prev.filter((it) => it.id !== selectedId));
    setSelectedId(null);
  }

  // ---------- Render ----------

  const selected = items.find((it) => it.id === selectedId) ?? null;
  const area = areaSqFt(lot);
  const edges = edgeLengthsFt(lot);
  const sb = selected ? setback(selected, lot) : null;

  if (!API_KEY) {
    return (
      <div className={styles.notice}>
        <h1>Lot Planner</h1>
        <p>
          Google Maps isn&apos;t configured yet. Set <code>NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> in{" "}
          <code>apps/web/.env.local</code> (or in Vercel&apos;s environment variables) and reload.
        </p>
      </div>
    );
  }

  return (
    <div className={styles.shell}>
      <div className={styles.mapWrap}>
        <div ref={mapDiv} className={styles.map} />
        {tracing && (
          <div className={styles.banner}>
            Tap each corner of your lot. Drag the dots to adjust.
            <span className={styles.bannerActions}>
              <button type="button" onClick={undoPoint} className={styles.secondary}>
                Undo
              </button>
              <button type="button" onClick={finishTracing}>
                Done
              </button>
            </span>
          </div>
        )}
        {!ready && (
          <div className={styles.loading}>{error ? <p className={styles.mapError}>{error}</p> : "Loading map…"}</div>
        )}
      </div>

      <aside className={styles.panel}>
        <h1 className={styles.title}>Lot Planner</h1>

        <form onSubmit={onSearch} className={styles.search}>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Search an address"
            aria-label="Address"
          />
          <button type="submit">Go</button>
        </form>
        {error && <p className={styles.error}>{error}</p>}

        <section className={styles.section}>
          <h2>Lot</h2>
          {lot.length >= 3 ? (
            <>
              <p className={styles.stat}>
                <strong>{fmt(area)}</strong> sq ft · {fmt(area / 43_560, 2)} acres
              </p>
              <p className={styles.muted}>
                Perimeter {fmt(perimeterFt(lot))} ft · sides {edges.map((l) => fmt(l)).join(" / ")} ft
              </p>
            </>
          ) : (
            <p className={styles.muted}>Outline your property to see its size and setbacks.</p>
          )}
          <div className={styles.row}>
            {!tracing && (
              <button type="button" onClick={startTracing} disabled={!ready}>
                {lot.length ? "Retrace lot" : "Trace lot"}
              </button>
            )}
            {lot.length > 0 && !tracing && (
              <button type="button" onClick={clearLot} className={styles.secondary}>
                Clear
              </button>
            )}
          </div>
        </section>

        <section className={styles.section}>
          <h2>Add to the map</h2>
          <div className={styles.chips}>
            {ITEM_PRESETS.map((p) => (
              <button
                key={p.type}
                type="button"
                className={styles.chip}
                style={{ borderColor: p.color }}
                onClick={() => addItem(p.type)}
                disabled={!ready || tracing}
              >
                <span className={styles.swatch} style={{ background: p.color }} />
                {p.label}
                <span className={styles.muted}>
                  {p.widthFt}×{p.lengthFt}
                </span>
              </button>
            ))}
          </div>
          <p className={styles.muted}>Items appear in the middle of the map. Drag them into place.</p>
        </section>

        {selected && (
          <section className={styles.section}>
            <h2>Selected</h2>
            <label className={styles.field}>
              Name
              <input value={selected.label} onChange={(e) => updateSelected({ label: e.target.value })} />
            </label>
            <div className={styles.row}>
              <label className={styles.field}>
                Width (ft)
                <input
                  type="number"
                  min={1}
                  step={0.5}
                  value={selected.widthFt}
                  onChange={(e) => updateSelected({ widthFt: Math.max(1, Number(e.target.value) || 1) })}
                />
              </label>
              <label className={styles.field}>
                Length (ft)
                <input
                  type="number"
                  min={1}
                  step={0.5}
                  value={selected.lengthFt}
                  onChange={(e) => updateSelected({ lengthFt: Math.max(1, Number(e.target.value) || 1) })}
                />
              </label>
            </div>
            <label className={styles.field}>
              Rotation: {selected.rotationDeg}°
              <input
                type="range"
                min={0}
                max={359}
                value={selected.rotationDeg}
                onChange={(e) => updateSelected({ rotationDeg: Number(e.target.value) })}
              />
            </label>
            <p className={styles.stat}>
              {fmt(selected.widthFt * selected.lengthFt)} sq ft
              {sb && (
                <>
                  {" · "}
                  {sb.inside ? (
                    <>{fmt(sb.nearestFt, 1)} ft from the nearest lot line</>
                  ) : (
                    <span className={styles.error}>extends past the lot line</span>
                  )}
                </>
              )}
            </p>
            <div className={styles.row}>
              <button type="button" onClick={duplicateSelected} className={styles.secondary}>
                Duplicate
              </button>
              <button type="button" onClick={deleteSelected} className={styles.danger}>
                Remove
              </button>
            </div>
          </section>
        )}

        {items.length > 0 && (
          <section className={styles.section}>
            <h2>On the map ({items.length})</h2>
            <ul className={styles.list}>
              {items.map((it) => (
                <li
                  key={it.id}
                  className={it.id === selectedId ? styles.activeItem : undefined}
                  onClick={() => {
                    setSelectedId(it.id);
                    mapRef.current?.panTo(it.center);
                  }}
                >
                  <span className={styles.swatch} style={{ background: presetFor(it.type).color }} />
                  {it.label}
                  <span className={styles.muted}>
                    {it.widthFt}×{it.lengthFt} ft
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className={styles.footnote}>
          Satellite images can be off by a few feet, and lot lines here are your own tracing. Check official
          property lines and setback rules before you build.
        </p>
      </aside>
    </div>
  );
}
