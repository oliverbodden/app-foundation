"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ITEM_PRESETS,
  areaSqFt,
  centroid,
  deleteProject,
  draftProject,
  edgeLengthsFt,
  findOpenSpot,
  itemCorners,
  layoutAngleDeg,
  listProjects,
  newItem,
  perimeterFt,
  presetFor,
  saveProject,
  setback,
  type LatLng,
  type PlannerItem,
  type Project,
} from "@app/shared";
import { loadGoogleMaps, onMapsAuthFailure, type MapsLibs } from "@/lib/googleMaps";
import { fetchArea, fetchPropertyAt, type Building, type Parcel, type PropertyAt } from "@/lib/buildings";
import { ensureSession, getSupabase } from "@/lib/supabase";
import styles from "./planner.module.css";

const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
const DEFAULT_VIEW = { center: { lat: 39.5, lng: -98.35 }, zoom: 4 }; // continental US
const VIEW_KEY = "lotPlanner:view";
const MIN_ZOOM_FOR_HOMES = 18;
// House outlines + lot lines come from county GIS (Manatee County, FL for now).
const OUTLINES_ENABLED = true;
const COVERAGE_NOTE = "Automatic house outlines and lot lines cover Manatee County, FL so far.";

const COLORS = {
  accent: "#e11d48",
  saved: "#22c55e",
  outline: "#ffffff",
  lot: "#facc15",
};

type SaveState = "local" | "unsaved" | "saving" | "saved" | "error" | "offline";
type HomesState = "zoom" | "loading" | "ready" | "uncovered" | "error";

const fmt = (n: number, digits = 0) =>
  n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });

const pathToLatLngs = (path: google.maps.MVCArray<google.maps.LatLng>): LatLng[] =>
  path.getArray().map((p) => ({ lat: p.lat(), lng: p.lng() }));

// Name + size labels drawn on the map over each item (created after Maps loads).
type ItemLabel = google.maps.OverlayView & { update(pos: LatLng, text: string, selected: boolean): void };
let LabelClass: (new (pos: LatLng, text: string) => ItemLabel) | null = null;
function makeLabel(pos: LatLng, text: string): ItemLabel {
  if (!LabelClass) {
    class Label extends google.maps.OverlayView {
      private div = document.createElement("div");
      constructor(
        private pos: LatLng,
        text: string,
      ) {
        super();
        this.div.className = styles.itemLabel;
        this.div.textContent = text;
      }
      onAdd() {
        this.getPanes()?.floatPane.appendChild(this.div);
      }
      draw() {
        const pt = this.getProjection()?.fromLatLngToDivPixel(new google.maps.LatLng(this.pos.lat, this.pos.lng));
        if (pt) {
          this.div.style.left = `${pt.x}px`;
          this.div.style.top = `${pt.y}px`;
        }
      }
      onRemove() {
        this.div.remove();
      }
      update(pos: LatLng, text: string, selected: boolean) {
        this.pos = pos;
        this.div.textContent = text;
        this.div.classList.toggle(styles.itemLabelSelected, selected);
        this.draw();
      }
    }
    LabelClass = Label;
  }
  return new LabelClass(pos, text);
}

function readView() {
  try {
    const raw = window.localStorage.getItem(VIEW_KEY);
    return raw ? (JSON.parse(raw) as typeof DEFAULT_VIEW) : null;
  } catch {
    return null;
  }
}
function writeView(v: typeof DEFAULT_VIEW) {
  try {
    window.localStorage.setItem(VIEW_KEY, JSON.stringify(v));
  } catch {
    /* storage unavailable; not important */
  }
}

export default function Planner() {
  // ---------- Refs to map objects ----------
  const mapDiv = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const libsRef = useRef<MapsLibs | null>(null);
  const geocoderRef = useRef<google.maps.Geocoder | null>(null);
  const lotPathRef = useRef<google.maps.MVCArray<google.maps.LatLng> | null>(null);
  const lotPolyRef = useRef<google.maps.Polygon | null>(null);
  const footprintPolyRef = useRef<google.maps.Polygon | null>(null);
  const itemPolysRef = useRef(new Map<string, google.maps.Polygon>());
  const itemLabelsRef = useRef(new Map<string, ItemLabel>());
  const buildingPolysRef = useRef(new Map<string, google.maps.Polygon>());
  const buildingsRef = useRef(new Map<string, Building>());
  const parcelsRef = useRef(new Map<string, Parcel>());
  const parcelPolysRef = useRef(new Map<string, google.maps.Polygon>());
  const fetchAbortRef = useRef<AbortController | null>(null);
  const tracingRef = useRef(false);
  const syncingLotRef = useRef(false); // true while we load a lot into the map ourselves
  const maskRef = useRef<google.maps.Polygon | null>(null); // dims everything outside the open lot
  const prevViewRef = useRef<{ center: LatLng; zoom: number } | null>(null); // where "Back" returns to

  // ---------- State ----------
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [view, setView] = useState({ ...DEFAULT_VIEW });
  const [homesState, setHomesState] = useState<HomesState>("zoom");
  const [buildingsVersion, setBuildingsVersion] = useState(0);
  const [hoverRef, setHoverRef] = useState<string | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [active, setActive] = useState<Project | null>(null);
  const [activeVersion, setActiveVersion] = useState(0); // bumps when a different home is opened
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("offline");
  const [dbReady, setDbReady] = useState(false);
  const [dbMessage, setDbMessage] = useState<string | null>(null);

  const [tracing, setTracing] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false); // homes list on small screens
  const [panelOpen, setPanelOpen] = useState(true); // home panel expanded vs. just its title bar
  const panelOpenRef = useRef(panelOpen);
  panelOpenRef.current = panelOpen;
  const maxZoomCache = useRef(new Map<string, number>());

  const activeRef = useRef(active);
  activeRef.current = active;
  const projectsRef = useRef(projects);
  projectsRef.current = projects;

  // ---------- Editing helpers ----------

  const edit = useCallback((patch: Partial<Project>) => {
    setActive((a) => (a ? { ...a, ...patch } : a));
    setDirty(true);
  }, []);

  const editItems = useCallback((fn: (items: PlannerItem[]) => PlannerItem[]) => {
    setActive((a) => (a ? { ...a, items: fn(a.items) } : a));
    setDirty(true);
  }, []);

  // ---------- Database: guest session + load saved homes ----------

  useEffect(() => {
    const db = getSupabase();
    if (!db) {
      setDbMessage("Saving is off: Supabase isn't configured for this site.");
      return;
    }
    let cancelled = false;
    ensureSession(db)
      .then(() => listProjects(db))
      .then((list) => {
        if (cancelled) return;
        setProjects(list);
        setDbReady(true);
        setSaveState("saved");
      })
      .catch((e: Error) => !cancelled && setDbMessage(e.message));
    return () => {
      cancelled = true;
    };
  }, []);

  // ---------- Building outlines ----------

  const addBuildings = useCallback((list: Building[], parcels: Parcel[] = []) => {
    let added = 0;
    for (const b of list) {
      if (!buildingsRef.current.has(b.ref)) {
        buildingsRef.current.set(b.ref, b);
        added++;
      }
    }
    for (const p of parcels) {
      if (p.id && !parcelsRef.current.has(p.id)) {
        parcelsRef.current.set(p.id, p);
        added++;
      }
    }
    if (added) setBuildingsVersion((v) => v + 1);
  }, []);

  const loadBuildingsInView = useCallback(() => {
    if (!OUTLINES_ENABLED) return;
    const map = mapRef.current;
    const bounds = map?.getBounds();
    if (!map || !bounds || (map.getZoom() ?? 0) < MIN_ZOOM_FOR_HOMES) {
      setHomesState("zoom");
      return;
    }
    fetchAbortRef.current?.abort();
    const ctrl = new AbortController();
    fetchAbortRef.current = ctrl;
    const ne = bounds.getNorthEast();
    const sw = bounds.getSouthWest();
    setHomesState("loading");
    fetchArea({ south: sw.lat(), west: sw.lng(), north: ne.lat(), east: ne.lng() }, ctrl.signal)
      .then((r) => {
        addBuildings(r.buildings, r.parcels);
        setHomesState(r.covered ? "ready" : "uncovered");
      })
      .catch(() => !ctrl.signal.aborted && setHomesState("error"));
  }, [addBuildings]);

  // ---------- Opening homes ----------

  const openProject = useCallback((p: Project) => {
    // Remember the browsing view the first time a home is opened, for "Back".
    const map = mapRef.current;
    if (!activeRef.current && map && !prevViewRef.current) {
      const c = map.getCenter();
      if (c) prevViewRef.current = { center: { lat: c.lat(), lng: c.lng() }, zoom: map.getZoom() ?? 18 };
    }
    setActive(p);
    setActiveVersion((v) => v + 1);
    setDirty(p.id === null);
    setSaveState(p.id === null ? "unsaved" : "saved");
    setSelectedItemId(null);
    setDrawerOpen(false);
    setNotice(null);
  }, []);

  /** Zoom the map so the home's lot, house and items fill the space next to the panel. */
  const fitToHome = useCallback((p: Project) => {
    const map = mapRef.current;
    if (!map) return;
    const pts = [...p.lot, ...p.footprint, ...p.items.map((i) => i.center)];
    const mobile = window.matchMedia("(max-width: 860px)").matches;
    const open = panelOpenRef.current;
    const h = mapDiv.current?.getBoundingClientRect().height ?? 600;
    // Leave just enough room for the floating buttons and the panel.
    const padding = mobile
      ? { top: 60, left: 12, right: 12, bottom: open ? Math.round(h * 0.62) : 76 }
      : { top: 64, left: 24, right: open ? 384 : 24, bottom: open ? 24 : 80 };

    // Deepest zoom with satellite photos at this spot (cached per area).
    const key = `${p.center.lat.toFixed(3)},${p.center.lng.toFixed(3)}`;
    const capZoom = () => {
      const max = maxZoomCache.current.get(key) ?? 21;
      if ((map.getZoom() ?? 0) > max) map.setZoom(max);
    };
    if (!maxZoomCache.current.has(key)) {
      new google.maps.MaxZoomService()
        .getMaxZoomAtLatLng(p.center)
        .then((r) => {
          maxZoomCache.current.set(key, r.zoom);
          capZoom();
        })
        .catch(() => maxZoomCache.current.set(key, 21));
    }

    if (pts.length >= 2) {
      const bounds = new google.maps.LatLngBounds();
      pts.forEach((pt) => bounds.extend(pt));
      map.fitBounds(bounds, padding);
      google.maps.event.addListenerOnce(map, "idle", capZoom);
    } else {
      map.setZoom(20);
      map.panTo(p.center);
    }
  }, []);

  const reverseGeocode = useCallback(async (p: LatLng): Promise<string | null> => {
    try {
      const { results } = (await geocoderRef.current?.geocode({ location: p })) ?? { results: [] };
      const street = results.find((r) => r.types.includes("street_address") || r.types.includes("premise"));
      return (street ?? results[0])?.formatted_address ?? null;
    } catch {
      return null;
    }
  }, []);

  const openBuilding = useCallback(
    async (b: Building, knownAddress?: string | null, knownParcel?: Parcel | null) => {
      const existing = projectsRef.current.find((p) => p.buildingRef === b.ref);
      if (existing) return openProject(existing);
      let parcel = knownParcel ?? null;
      if (knownParcel === undefined) {
        try {
          parcel = (await fetchPropertyAt(b.center)).parcel;
        } catch {
          parcel = null; // lot lines unavailable; the user can trace them
        }
      }
      const address = parcel?.address ?? knownAddress ?? null;
      const draft = draftProject({
        center: b.center,
        buildingRef: b.ref,
        footprint: b.outline,
        lot: parcel?.outline ?? [],
        address,
        name: address?.split(",")[0] ?? "My home",
      });
      openProject(draft);
      if (!address) {
        const addr = await reverseGeocode(b.center);
        if (addr) {
          setActive((a) =>
            a && a.id === null && a.buildingRef === b.ref
              ? { ...a, address: addr, name: a.name === "My home" ? addr.split(",")[0] : a.name }
              : a,
          );
        }
      }
    },
    [openProject, reverseGeocode],
  );

  // ---------- Map setup ----------

  useEffect(() => {
    if (!API_KEY) return;
    let cancelled = false;
    onMapsAuthFailure((msg) => !cancelled && setMapError(msg));

    loadGoogleMaps(API_KEY)
      .then((libs) => {
        if (cancelled || !mapDiv.current) return;
        libsRef.current = libs;
        const start = readView() ?? DEFAULT_VIEW;
        setView(start);

        const map = new libs.Map(mapDiv.current, {
          center: start.center,
          zoom: start.zoom,
          mapTypeId: "satellite",
          tilt: 0,
          heading: 0,
          rotateControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          mapTypeControl: false,
          clickableIcons: false,
          gestureHandling: "greedy",
          isFractionalZoomEnabled: true, // lets "fit the lot" land between whole zoom steps
          zoomControlOptions: { position: google.maps.ControlPosition.RIGHT_BOTTOM },
        });
        mapRef.current = map;
        geocoderRef.current = new libs.Geocoder();

        // Lot outline: an explicit (possibly empty) path we add corners to.
        const lotPath = new libs.MVCArray<google.maps.LatLng>([]);
        lotPathRef.current = lotPath;
        lotPolyRef.current = new libs.Polygon({
          map,
          paths: new libs.MVCArray<google.maps.MVCArray<google.maps.LatLng>>([lotPath]),
          strokeColor: COLORS.lot,
          strokeWeight: 3,
          fillColor: COLORS.lot,
          fillOpacity: 0.08,
          editable: true,
          clickable: true,
          zIndex: 4,
        });
        const syncLot = () => {
          if (syncingLotRef.current) return;
          const lot = pathToLatLngs(lotPath);
          setActive((a) => (a ? { ...a, lot } : a));
          setDirty(true);
        };
        lotPath.addListener("insert_at", syncLot);
        lotPath.addListener("set_at", syncLot);
        lotPath.addListener("remove_at", syncLot);

        // Highlighted outline of the open home.
        footprintPolyRef.current = new libs.Polygon({
          map,
          strokeColor: COLORS.accent,
          strokeWeight: 3,
          fillColor: COLORS.accent,
          fillOpacity: 0.18,
          clickable: false,
          zIndex: 3,
        });

        // Spotlight: a dark veil with a hole where the open lot is.
        maskRef.current = new libs.Polygon({
          strokeOpacity: 0,
          fillColor: "#111827",
          fillOpacity: 0.5,
          clickable: false,
          zIndex: 2,
        });

        map.addListener("click", (e: google.maps.MapMouseEvent) => {
          if (tracingRef.current && e.latLng) lotPath.push(e.latLng);
          else setSelectedItemId(null);
        });

        let idleTimer: number | undefined;
        map.addListener("idle", () => {
          const c = map.getCenter();
          const v = { center: { lat: c?.lat() ?? 0, lng: c?.lng() ?? 0 }, zoom: map.getZoom() ?? 0 };
          setView(v);
          writeView(v);
          window.clearTimeout(idleTimer);
          idleTimer = window.setTimeout(loadBuildingsInView, 400);
        });

        setReady(true);
      })
      .catch((e: Error) => !cancelled && setMapError(e.message));

    return () => {
      cancelled = true;
      fetchAbortRef.current?.abort();
    };
  }, [loadBuildingsInView]);

  // ---------- Draw building outlines ----------

  useEffect(() => {
    const map = mapRef.current;
    const libs = libsRef.current;
    if (!ready || !map || !libs) return;
    const polys = buildingPolysRef.current;
    const savedRefs = new Set(projects.map((p) => p.buildingRef).filter(Boolean));

    for (const [ref, b] of buildingsRef.current) {
      let poly = polys.get(ref);
      if (!poly) {
        poly = new libs.Polygon({ map, paths: b.outline, zIndex: 1 });
        poly.addListener("click", () => {
          const building = buildingsRef.current.get(ref);
          if (building && !tracingRef.current) void openBuilding(building);
        });
        poly.addListener("mouseover", () => setHoverRef(ref));
        poly.addListener("mouseout", () => setHoverRef((h) => (h === ref ? null : h)));
        polys.set(ref, poly);
      }
      const isActive = active?.buildingRef === ref;
      const isSaved = savedRefs.has(ref);
      const isHover = hoverRef === ref;
      poly.setOptions({
        strokeColor: isActive ? COLORS.accent : isSaved ? COLORS.saved : COLORS.outline,
        strokeOpacity: isActive || isSaved || isHover ? 1 : 0.55,
        strokeWeight: isActive ? 0 : isSaved || isHover ? 2.5 : 1,
        fillColor: isSaved ? COLORS.saved : COLORS.outline,
        fillOpacity: isHover && !isActive ? 0.22 : isSaved ? 0.12 : 0.03,
        clickable: !tracing,
      });
    }
    // Lot lines of nearby parcels, faint and not clickable.
    for (const [id, parcel] of parcelsRef.current) {
      if (parcelPolysRef.current.has(id)) continue;
      parcelPolysRef.current.set(
        id,
        new libs.Polygon({
          map,
          paths: parcel.outline,
          strokeColor: "#ffffff",
          strokeOpacity: 0.35,
          strokeWeight: 1,
          fillOpacity: 0,
          clickable: false,
          zIndex: 0,
        }),
      );
    }
  }, [buildingsVersion, ready, projects, active?.buildingRef, hoverRef, tracing, openBuilding]);

  // ---------- Load the open home's lot + footprint into the map ----------

  useEffect(() => {
    const lotPath = lotPathRef.current;
    const libs = libsRef.current;
    if (!ready || !lotPath || !libs) return;
    const a = activeRef.current;
    syncingLotRef.current = true;
    lotPath.clear();
    for (const p of a?.lot ?? []) lotPath.push(new libs.LatLng(p.lat, p.lng));
    syncingLotRef.current = false;
    footprintPolyRef.current?.setPaths(a?.footprint ?? []);
    tracingRef.current = false;
    setTracing(false);
    if (a) {
      // Wait for the sidebar to slide away so the map has its final size.
      const t = window.setTimeout(() => fitToHome(a), 260);
      return () => window.clearTimeout(t);
    }
  }, [activeVersion, ready, fitToHome]);

  // Re-fit when the panel is expanded or collapsed.
  useEffect(() => {
    const a = activeRef.current;
    if (!ready || !a) return;
    const t = window.setTimeout(() => fitToHome(a), 60);
    return () => window.clearTimeout(t);
  }, [panelOpen, ready, fitToHome]);

  // ---------- Spotlight the open lot ----------

  useEffect(() => {
    const mask = maskRef.current;
    const map = mapRef.current;
    if (!ready || !mask || !map) return;
    const lot = active?.lot ?? [];
    if (!active || tracing || lot.length < 3) {
      mask.setMap(null);
      return;
    }
    const lats = lot.map((p) => p.lat);
    const lngs = lot.map((p) => p.lng);
    const pad = 0.05;
    const [n, s2, e, w] = [Math.max(...lats) + pad, Math.min(...lats) - pad, Math.max(...lngs) + pad, Math.min(...lngs) - pad];
    const outer = [
      { lat: n, lng: w },
      { lat: n, lng: e },
      { lat: s2, lng: e },
      { lat: s2, lng: w },
    ]; // clockwise
    // The hole must wind the other way (counter-clockwise).
    let signed = 0;
    for (let i = 0; i < lot.length; i++) {
      const a = lot[i];
      const b = lot[(i + 1) % lot.length];
      signed += a.lng * b.lat - b.lng * a.lat;
    }
    const hole = signed < 0 ? [...lot].reverse() : lot;
    mask.setPaths([outer, hole]);
    mask.setMap(map);
  }, [active, tracing, ready]);

  // ---------- Draw items for the open home ----------

  useEffect(() => {
    const map = mapRef.current;
    const libs = libsRef.current;
    if (!ready || !map || !libs) return;
    const polys = itemPolysRef.current;
    const items = active?.items ?? [];

    for (const item of items) {
      let poly = polys.get(item.id);
      if (!poly) {
        poly = new libs.Polygon({ map, draggable: true, zIndex: 5 });
        const id = item.id;
        const p = poly;
        poly.addListener("mousedown", () => setSelectedItemId(id));
        poly.addListener("drag", () => {
          const label = itemLabelsRef.current.get(id);
          const it = activeRef.current?.items.find((x) => x.id === id);
          if (label && it) label.update(centroid(pathToLatLngs(p.getPath())), `${it.label} · ${it.widthFt}×${it.lengthFt}`, true);
        });
        poly.addListener("dragend", () => {
          const center = centroid(pathToLatLngs(p.getPath()));
          editItems((prev) => prev.map((it) => (it.id === id ? { ...it, center } : it)));
        });
        polys.set(item.id, poly);
      }
      const color = presetFor(item.type).color;
      const selected = item.id === selectedItemId;
      poly.setOptions({
        paths: itemCorners(item),
        fillColor: color,
        fillOpacity: selected ? 0.7 : 0.5,
        strokeColor: selected ? "#ffffff" : color,
        strokeWeight: selected ? 3 : 1.5,
        clickable: !tracing,
      });
      let label = itemLabelsRef.current.get(item.id);
      if (!label) {
        label = makeLabel(item.center, "");
        label.setMap(map);
        itemLabelsRef.current.set(item.id, label);
      }
      label.update(item.center, `${item.label} · ${item.widthFt}×${item.lengthFt}`, selected);
    }
    for (const [id, poly] of polys) {
      if (!items.some((it) => it.id === id)) {
        google.maps.event.clearInstanceListeners(poly);
        poly.setMap(null);
        polys.delete(id);
        itemLabelsRef.current.get(id)?.setMap(null);
        itemLabelsRef.current.delete(id);
      }
    }
  }, [active?.items, selectedItemId, ready, tracing, editItems]);

  // ---------- Autosave homes that already exist ----------

  const persist = useCallback(async (p: Project) => {
    const db = getSupabase();
    if (!db || !dbReady) return;
    setSaveState("saving");
    try {
      const saved = await saveProject(db, p);
      setActive((a) => (a && (a.id === saved.id || a.id === null) ? { ...a, id: saved.id, updatedAt: saved.updatedAt } : a));
      setProjects((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)]);
      setDirty(false);
      setSaveState("saved");
    } catch (e) {
      setSaveState("error");
      setNotice(`Couldn't save: ${(e as Error).message}`);
    }
  }, [dbReady]);

  useEffect(() => {
    if (!active?.id || !dirty || !dbReady) return;
    setSaveState("unsaved");
    const t = window.setTimeout(() => void persist(active), 1200);
    return () => window.clearTimeout(t);
  }, [active, dirty, dbReady, persist]);

  // ---------- Actions ----------

  async function onSearch(e: FormEvent) {
    e.preventDefault();
    const geocoder = geocoderRef.current;
    const map = mapRef.current;
    if (!geocoder || !map || !address.trim()) return;
    setNotice(null);
    let loc: LatLng;
    let formatted: string;
    try {
      const { results } = await geocoder.geocode({ address });
      const r = results[0];
      if (!r) throw new Error("not found");
      loc = { lat: r.geometry.location.lat(), lng: r.geometry.location.lng() };
      formatted = r.formatted_address;
    } catch {
      setNotice("Couldn't find that address. Try adding the city and state.");
      return;
    }
    map.setCenter(loc);
    map.setZoom(20);

    // Auto-select the house and lot at that address.
    let prop: PropertyAt | null = null;
    let lookupFailed = false;
    try {
      prop = await fetchPropertyAt(loc);
    } catch {
      lookupFailed = true;
    }
    if (prop?.house) {
      addBuildings([prop.house]);
      void openBuilding(prop.house, formatted, prop.parcel);
    } else if (prop?.parcel) {
      const address = prop.parcel.address ?? formatted;
      openProject(draftProject({ center: loc, address, name: address.split(",")[0], lot: prop.parcel.outline }));
      setNotice("Found your lot lines, but no house outline is mapped on this lot yet.");
    } else {
      openProject(draftProject({ center: loc, address: formatted, name: formatted.split(",")[0] }));
      setNotice(
        lookupFailed
          ? "Property records couldn't be loaded right now. You can still trace the lot and add items."
          : prop && !prop.covered
            ? `${COVERAGE_NOTE} You can still trace the lot and add items here.`
            : "No property record matched this spot. You can still trace the lot and add items.",
      );
    }
  }

  function startHereDraft() {
    const c = mapRef.current?.getCenter();
    if (!c) return;
    openProject(draftProject({ center: { lat: c.lat(), lng: c.lng() } }));
  }

  function startTracing() {
    if (!active) return;
    if (active.lot.length > 0 && !window.confirm("Start over and trace a new lot outline?")) return;
    lotPathRef.current?.clear();
    setSelectedItemId(null);
    tracingRef.current = true;
    setTracing(true);
    lotPolyRef.current?.setOptions({ clickable: false });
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
  }

  function addItem(type: string) {
    if (!active) return;
    const c = mapRef.current?.getCenter();
    const mapCenter = c ? { lat: c.lat(), lng: c.lng() } : active.center;
    // Line it up with the house (or lot), then find open room in the yard.
    const angle = layoutAngleDeg(active.footprint.length >= 3 ? active.footprint : active.lot);
    const item = { ...newItem(type, mapCenter), rotationDeg: angle };
    const obstacles = [active.footprint, ...active.items.map(itemCorners)];
    let spot = findOpenSpot(item, active.lot, obstacles);
    if (!spot) {
      // Try it turned 90° before giving up.
      const turned = { ...item, rotationDeg: (angle + 90) % 360 };
      spot = findOpenSpot(turned, active.lot, obstacles);
      if (spot) item.rotationDeg = turned.rotationDeg;
    }
    if (spot) item.center = spot;
    else if (active.lot.length >= 3) setNotice(`No open space fits a ${item.widthFt}×${item.lengthFt} ft ${item.label.toLowerCase()} on this lot; it's placed in the middle so you can adjust it.`);
    editItems((prev) => [...prev, item]);
    setSelectedItemId(item.id);
  }

  function updateSelected(patch: Partial<PlannerItem>) {
    editItems((prev) => prev.map((it) => (it.id === selectedItemId ? { ...it, ...patch } : it)));
  }

  const layoutAngle = active ? layoutAngleDeg(active.footprint.length >= 3 ? active.footprint : active.lot) : 0;

  /** Snap a rotation to the house's angle (any of its four directions) when within 4°. */
  function snapToLayout(deg: number): number {
    for (let k = 0; k < 4; k++) {
      const target = (layoutAngle + k * 90) % 360;
      const diff = Math.abs(((deg - target + 540) % 360) - 180);
      if (diff <= 4) return target;
    }
    return deg;
  }

  function alignSelected() {
    const it = active?.items.find((x) => x.id === selectedItemId);
    if (!it) return;
    // Keep its current quarter-turn, just square it up with the house.
    const quarter = Math.round(((it.rotationDeg - layoutAngle + 360) % 360) / 90) % 4;
    updateSelected({ rotationDeg: (layoutAngle + quarter * 90) % 360 });
  }

  function moveSelectedToOpenSpot() {
    if (!active) return;
    const it = active.items.find((x) => x.id === selectedItemId);
    if (!it) return;
    const obstacles = [active.footprint, ...active.items.filter((x) => x.id !== it.id).map(itemCorners)];
    const spot = findOpenSpot(it, active.lot, obstacles);
    if (spot) updateSelected({ center: spot });
    else setNotice(`No open space fits this ${it.label.toLowerCase()} at its current size and angle.`);
  }

  function duplicateSelected() {
    const src = active?.items.find((it) => it.id === selectedItemId);
    if (!src) return;
    const copy: PlannerItem = {
      ...src,
      id: newItem(src.type, src.center).id,
      center: { lat: src.center.lat - 0.00003, lng: src.center.lng + 0.00003 },
    };
    editItems((prev) => [...prev, copy]);
    setSelectedItemId(copy.id);
  }

  function removeSelected() {
    editItems((prev) => prev.filter((it) => it.id !== selectedItemId));
    setSelectedItemId(null);
  }

  async function saveNow() {
    if (active) await persist(active);
  }

  async function deleteActive() {
    if (!active) return;
    if (!window.confirm(`Delete "${active.name}"? This can't be undone.`)) return;
    const db = getSupabase();
    if (active.id && db) {
      try {
        await deleteProject(db, active.id);
      } catch (e) {
        setNotice(`Couldn't delete: ${(e as Error).message}`);
        return;
      }
      setProjects((prev) => prev.filter((p) => p.id !== active.id));
    }
    closeActive();
  }

  function closeActive() {
    setActive(null);
    setActiveVersion((v) => v + 1);
    setDirty(false);
    setSelectedItemId(null);
    setSaveState(dbReady ? "saved" : "offline");
    // Back to where the user was browsing, once the sidebar has slid back in.
    const prev = prevViewRef.current;
    prevViewRef.current = null;
    const map = mapRef.current;
    if (prev && map) {
      window.setTimeout(() => {
        map.setZoom(prev.zoom);
        map.panTo(prev.center);
      }, 260);
    }
  }

  // ---------- Derived values ----------

  const selectedItem = active?.items.find((it) => it.id === selectedItemId) ?? null;
  const lotArea = areaSqFt(active?.lot ?? []);
  const homeArea = areaSqFt(active?.footprint ?? []);
  const itemsArea = (active?.items ?? []).reduce((s, it) => s + it.widthFt * it.lengthFt, 0);
  const sb = selectedItem && active ? setback(selectedItem, active.lot) : null;

  const homesLabel = !OUTLINES_ENABLED
    ? "Search an address to start a plan"
    : homesState === "zoom"
      ? "Zoom in to find homes"
      : homesState === "loading"
        ? "Finding homes…"
        : homesState === "error"
          ? "Home outlines unavailable right now"
          : homesState === "uncovered"
            ? COVERAGE_NOTE
            : "Tap a home to open it";

  const saveLabel: Record<SaveState, string> = {
    local: "Not saved",
    unsaved: active?.id ? "Saving soon…" : "Not saved yet",
    saving: "Saving…",
    saved: active?.id ? "All changes saved" : "Ready",
    error: "Save failed",
    offline: "Saving off",
  };

  if (!API_KEY) {
    return (
      <div className={styles.setup}>
        <h1>Lot Planner</h1>
        <p>
          Google Maps isn&apos;t configured yet. Set <code>NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> and reload.
        </p>
      </div>
    );
  }

  // ---------- Render ----------

  return (
    <div className={`${styles.app} ${active ? styles.focus : ""}`}>
      {/* Top navigation */}
      <header className={styles.topbar}>
        <a href="/planner" className={styles.brand}>
          <span className={styles.logo} aria-hidden>
            <svg viewBox="0 0 24 24" width="18" height="18">
              <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" fill="currentColor" />
            </svg>
          </span>
          Lot Planner
        </a>
        <nav className={styles.nav}>
          <button type="button" className={styles.navLinkActive} onClick={() => active && closeActive()}>
            Map
          </button>
          <button
            type="button"
            className={styles.navLink}
            onClick={() => (active ? closeActive() : setDrawerOpen((o) => !o))}
          >
            My homes{projects.length ? ` (${projects.length})` : ""}
          </button>
        </nav>
        <div className={styles.topRight}>
          <span className={`${styles.pill} ${styles[`pill_${saveState}`] ?? ""}`}>{saveLabel[saveState]}</span>
          <span className={styles.avatar} title="You're using a guest account on this browser">
            Guest
          </span>
        </div>
      </header>

      <div className={styles.body}>
        {/* Left: search + saved homes */}
        <aside className={`${styles.sidebar} ${drawerOpen ? styles.sidebarOpen : ""}`}>
          <form onSubmit={onSearch} className={styles.search}>
            <svg viewBox="0 0 24 24" width="16" height="16" className={styles.searchIcon} aria-hidden>
              <path
                d="M10.5 3a7.5 7.5 0 0 1 5.9 12.1l4.2 4.2-1.4 1.4-4.2-4.2A7.5 7.5 0 1 1 10.5 3zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z"
                fill="currentColor"
              />
            </svg>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Search an address"
              aria-label="Address"
              name="address"
              autoComplete="street-address"
              disabled={!ready}
            />
            <button type="submit" className={styles.primary} disabled={!ready}>
              Go
            </button>
          </form>
          {notice && <p className={styles.notice}>{notice}</p>}

          <div className={styles.sideSection}>
            <div className={styles.sideHeader}>
              <h2>My homes</h2>
              <button type="button" className={styles.linkButton} onClick={startHereDraft} disabled={!ready}>
                + Start here
              </button>
            </div>
            {dbMessage && <p className={styles.warn}>{dbMessage}</p>}
            {projects.length === 0 ? (
              <p className={styles.empty}>
                Search an address or tap a home on the map. Saved homes show up here.
              </p>
            ) : (
              <ul className={styles.homeList}>
                {projects.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className={`${styles.homeRow} ${active?.id === p.id ? styles.homeRowActive : ""}`}
                      onClick={() => openProject(p)}
                    >
                      <span className={styles.homeIcon} aria-hidden>
                        ⌂
                      </span>
                      <span className={styles.homeText}>
                        <strong>{p.name}</strong>
                        <span>{p.address ?? "No address"}</span>
                      </span>
                      <span className={styles.homeMeta}>{p.items.length} items</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className={styles.legend}>
            <span>
              <i style={{ borderColor: "#9ca3af" }} /> Home
            </span>
            <span>
              <i style={{ borderColor: COLORS.saved, background: "rgba(34,197,94,.25)" }} /> Saved
            </span>
            <span>
              <i style={{ borderColor: COLORS.accent, background: "rgba(225,29,72,.25)" }} /> Open
            </span>
            <span>
              <i style={{ borderColor: COLORS.lot }} /> Lot
            </span>
          </div>
        </aside>

        {/* Center: framed map */}
        <main className={styles.stage}>
          <div className={styles.mapFrame}>
            <div ref={mapDiv} className={styles.map} />

            {!ready && (
              <div className={styles.mapOverlay}>
                {mapError ? <p className={styles.mapError}>{mapError}</p> : <span className={styles.spinner} />}
              </div>
            )}
            {ready && mapError && <div className={styles.mapToast}>{mapError}</div>}

            {active && !tracing && (
              <button type="button" className={styles.backButton} onClick={closeActive}>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
                  <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                All homes
              </button>
            )}
            {active && !tracing && (
              <button
                type="button"
                className={styles.recenterButton}
                onClick={() => fitToHome(active)}
                aria-label="Re-center on this home"
                title="Re-center"
              >
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
                  <circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" strokeWidth="2" />
                  <path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            )}

            {ready && !active && (
              <div className={styles.hint}>
                <span className={styles.hintDot} />
                {homesLabel}
              </div>
            )}

            {tracing && (
              <div className={styles.traceBar}>
                <span>Tap each corner of the lot. Drag the dots to adjust.</span>
                <span className={styles.traceActions}>
                  <button type="button" onClick={undoPoint} className={styles.ghostDark}>
                    Undo
                  </button>
                  <button type="button" onClick={finishTracing} className={styles.primary}>
                    Done
                  </button>
                </span>
              </div>
            )}

            {/* Right: the open home */}
            {active && (
              <section
                className={`${styles.inspector} ${panelOpen ? "" : styles.inspectorCollapsed}`}
                aria-label="Home details"
              >
                <div className={styles.inspectorHead}>
                  <div className={styles.inspectorTitle}>
                    <input
                      className={styles.titleInput}
                      value={active.name}
                      onChange={(e) => edit({ name: e.target.value })}
                      aria-label="Home name"
                    />
                    <span className={styles.subtle}>{active.address ?? "Address unknown"}</span>
                  </div>
                  <button
                    type="button"
                    className={styles.iconButton}
                    onClick={() => setPanelOpen((o) => !o)}
                    aria-label={panelOpen ? "Collapse panel" : "Expand panel"}
                    aria-expanded={panelOpen}
                    title={panelOpen ? "Collapse" : "Expand"}
                  >
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
                      <path
                        d={panelOpen ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                  <button type="button" className={styles.iconButton} onClick={closeActive} aria-label="Close">
                    ×
                  </button>
                </div>

                <div className={styles.statGrid}>
                  <div className={styles.stat}>
                    <span>House</span>
                    <strong>{homeArea ? `${fmt(homeArea)} ft²` : "—"}</strong>
                  </div>
                  <div className={styles.stat}>
                    <span>Lot</span>
                    <strong>{lotArea ? `${fmt(lotArea)} ft²` : "—"}</strong>
                  </div>
                  <div className={styles.stat}>
                    <span>Planned</span>
                    <strong>{itemsArea ? `${fmt(itemsArea)} ft²` : "—"}</strong>
                  </div>
                </div>

                <div className={styles.inspectorBody}>
                  {notice && (
                    <p className={styles.notice} role="status">
                      {notice}
                    </p>
                  )}
                  <div className={styles.block}>
                    <div className={styles.blockHead}>
                      <h3>Lot</h3>
                      <span className={styles.blockActions}>
                        {!tracing && (
                          <button type="button" className={styles.ghost} onClick={startTracing}>
                            {active.lot.length ? "Retrace" : "Trace lot"}
                          </button>
                        )}
                        {active.lot.length > 0 && !tracing && (
                          <button type="button" className={styles.ghost} onClick={clearLot}>
                            Clear
                          </button>
                        )}
                      </span>
                    </div>
                    {active.lot.length >= 3 ? (
                      <p className={styles.subtle}>
                        {fmt(lotArea / 43_560, 2)} acres · perimeter {fmt(perimeterFt(active.lot))} ft · sides{" "}
                        {edgeLengthsFt(active.lot)
                          .map((l) => fmt(l))
                          .join(" / ")}{" "}
                        ft
                      </p>
                    ) : (
                      <p className={styles.subtle}>Trace the property line to see lot size and setbacks.</p>
                    )}
                  </div>

                  <div className={styles.block}>
                    <h3>Add to the plan</h3>
                    <div className={styles.chips}>
                      {ITEM_PRESETS.map((p) => (
                        <button
                          key={p.type}
                          type="button"
                          className={styles.chip}
                          onClick={() => addItem(p.type)}
                          disabled={tracing}
                        >
                          <span className={styles.swatch} style={{ background: p.color }} />
                          <span>{p.label}</span>
                          <span className={styles.chipSize}>
                            {p.widthFt}×{p.lengthFt}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {selectedItem && (
                    <div className={`${styles.block} ${styles.editor}`}>
                      <div className={styles.blockHead}>
                        <h3>
                          <span className={styles.swatch} style={{ background: presetFor(selectedItem.type).color }} />{" "}
                          Edit item
                        </h3>
                        <span className={styles.blockActions}>
                          <button type="button" className={styles.ghost} onClick={duplicateSelected}>
                            Duplicate
                          </button>
                          <button type="button" className={styles.ghostDanger} onClick={removeSelected}>
                            Remove
                          </button>
                        </span>
                      </div>
                      <label className={styles.field}>
                        <span>Name</span>
                        <input value={selectedItem.label} onChange={(e) => updateSelected({ label: e.target.value })} />
                      </label>
                      <div className={styles.fieldRow}>
                        <label className={styles.field}>
                          <span>Width (ft)</span>
                          <input
                            type="number"
                            min={1}
                            step={0.5}
                            value={selectedItem.widthFt}
                            onChange={(e) => updateSelected({ widthFt: Math.max(1, Number(e.target.value) || 1) })}
                          />
                        </label>
                        <label className={styles.field}>
                          <span>Length (ft)</span>
                          <input
                            type="number"
                            min={1}
                            step={0.5}
                            value={selectedItem.lengthFt}
                            onChange={(e) => updateSelected({ lengthFt: Math.max(1, Number(e.target.value) || 1) })}
                          />
                        </label>
                      </div>
                      <label className={styles.field}>
                        <span>Rotation · {selectedItem.rotationDeg}°</span>
                        <input
                          type="range"
                          min={0}
                          max={359}
                          value={selectedItem.rotationDeg}
                          onChange={(e) => updateSelected({ rotationDeg: snapToLayout(Number(e.target.value)) })}
                        />
                      </label>
                      <div className={styles.quickRow}>
                        <button
                          type="button"
                          className={styles.ghost}
                          onClick={() => updateSelected({ rotationDeg: (selectedItem.rotationDeg + 90) % 360 })}
                        >
                          Rotate 90°
                        </button>
                        <button type="button" className={styles.ghost} onClick={alignSelected}>
                          Align to house
                        </button>
                        <button type="button" className={styles.ghost} onClick={moveSelectedToOpenSpot} disabled={active.lot.length < 3}>
                          Find open spot
                        </button>
                      </div>
                      <p className={styles.subtle}>
                        {fmt(selectedItem.widthFt * selectedItem.lengthFt)} ft²
                        {sb &&
                          (sb.inside ? (
                            <> · {fmt(sb.nearestFt, 1)} ft from the nearest lot line</>
                          ) : (
                            <span className={styles.danger}> · extends past the lot line</span>
                          ))}
                      </p>
                    </div>
                  )}

                  {active.items.length > 0 && (
                    <div className={styles.block}>
                      <h3>In this plan ({active.items.length})</h3>
                      <ul className={styles.itemList}>
                        {active.items.map((it) => (
                          <li key={it.id}>
                            <button
                              type="button"
                              className={`${styles.itemRow} ${it.id === selectedItemId ? styles.itemRowActive : ""}`}
                              onClick={() => {
                                setSelectedItemId(it.id);
                                mapRef.current?.panTo(it.center);
                              }}
                            >
                              <span className={styles.swatch} style={{ background: presetFor(it.type).color }} />
                              <span>{it.label}</span>
                              <span className={styles.chipSize}>
                                {it.widthFt}×{it.lengthFt} ft
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className={styles.block}>
                    <h3>Notes</h3>
                    <textarea
                      className={styles.notes}
                      value={active.notes}
                      onChange={(e) => edit({ notes: e.target.value })}
                      placeholder="Ideas, quotes, HOA rules…"
                      rows={3}
                    />
                  </div>
                </div>

                <div className={styles.inspectorFoot}>
                  {active.id ? (
                    <span className={styles.subtle}>{saveLabel[saveState]}</span>
                  ) : (
                    <button
                      type="button"
                      className={styles.primary}
                      onClick={saveNow}
                      disabled={!dbReady || saveState === "saving"}
                      title={dbReady ? "" : dbMessage ?? ""}
                    >
                      {saveState === "saving" ? "Saving…" : "Save home"}
                    </button>
                  )}
                  <button type="button" className={styles.ghostDanger} onClick={deleteActive}>
                    {active.id ? "Delete" : "Discard"}
                  </button>
                </div>
              </section>
            )}
          </div>
        </main>
      </div>

      {/* Bottom status bar */}
      <footer className={styles.statusbar}>
        <span>
          {view.center.lat.toFixed(5)}, {view.center.lng.toFixed(5)} · zoom {view.zoom}
        </span>
        <span className={styles.statusMid}>
          {homesState === "ready" ? `${fmt(buildingsRef.current.size)} homes outlined nearby` : homesLabel}
        </span>
        <span className={styles.attrib}>Imagery © Google · Outlines © OpenStreetMap contributors</span>
      </footer>
    </div>
  );
}
