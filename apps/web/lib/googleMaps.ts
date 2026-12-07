// Loads the Google Maps JavaScript API once, on demand, in the browser,
// and makes sure the pieces the planner needs (map, polygons, geocoder) are ready.

type GoogleWindow = Window & {
  google?: typeof google;
  __initGoogleMaps?: () => void;
  gm_authFailure?: () => void;
};

export type MapsLibs = {
  Map: typeof google.maps.Map;
  Polygon: typeof google.maps.Polygon;
  Geocoder: typeof google.maps.Geocoder;
  MVCArray: typeof google.maps.MVCArray;
  LatLng: typeof google.maps.LatLng;
};

const TIMEOUT_MS = 20_000;
let loading: Promise<MapsLibs> | null = null;
let authFailureHandler: ((msg: string) => void) | null = null;

/** Register a handler for Google rejecting the key (it can happen after the map starts). */
export function onMapsAuthFailure(handler: (msg: string) => void) {
  authFailureHandler = handler;
}

const AUTH_MESSAGE =
  "Google rejected the Maps API key. In Google Cloud, check that billing is attached, the Maps JavaScript API " +
  "and Geocoding API are enabled, and the key allows this website (https://*.vercel.app/*).";

async function importLibs(g: typeof google): Promise<MapsLibs> {
  const core = (await g.maps.importLibrary("core")) as google.maps.CoreLibrary;
  const maps = (await g.maps.importLibrary("maps")) as google.maps.MapsLibrary;
  const geocoding = (await g.maps.importLibrary("geocoding")) as google.maps.GeocodingLibrary;
  return {
    Map: maps.Map,
    Polygon: maps.Polygon,
    Geocoder: geocoding.Geocoder,
    MVCArray: core.MVCArray,
    LatLng: core.LatLng,
  };
}

export function loadGoogleMaps(apiKey: string): Promise<MapsLibs> {
  if (typeof window === "undefined") return Promise.reject(new Error("Browser only"));
  if (loading) return loading;
  const w = window as GoogleWindow;

  loading = new Promise<MapsLibs>((resolve, reject) => {
    let settled = false;
    const fail = (msg: string) => {
      if (settled) return;
      settled = true;
      loading = null;
      reject(new Error(msg));
    };
    const timer = window.setTimeout(
      () => fail("Google Maps took too long to load. Check your connection and the API key settings, then reload."),
      TIMEOUT_MS,
    );

    // Google calls this global when the key is invalid or not allowed for this site.
    w.gm_authFailure = () => {
      window.clearTimeout(timer);
      fail(AUTH_MESSAGE);
      authFailureHandler?.(AUTH_MESSAGE);
    };

    const start = () => {
      if (!w.google?.maps?.importLibrary) {
        window.clearTimeout(timer);
        return fail("Google Maps loaded but isn't usable. Reload the page to try again.");
      }
      importLibs(w.google)
        .then((libs) => {
          window.clearTimeout(timer);
          if (!settled) {
            settled = true;
            resolve(libs);
          }
        })
        .catch((e: unknown) => {
          window.clearTimeout(timer);
          fail(`Google Maps failed to start: ${e instanceof Error ? e.message : String(e)}`);
        });
    };

    if (w.google?.maps?.importLibrary) {
      start();
      return;
    }

    w.__initGoogleMaps = start;
    const script = document.createElement("script");
    const params = new URLSearchParams({
      key: apiKey,
      v: "weekly",
      loading: "async",
      callback: "__initGoogleMaps",
    });
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timer);
      fail("Couldn't download Google Maps. Check your connection or ad blocker, then reload.");
    };
    document.head.appendChild(script);
  });

  return loading;
}
