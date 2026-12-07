// Loads the Google Maps JavaScript API once, on demand, in the browser.

type GoogleWindow = Window & { google?: typeof google; __initGoogleMaps?: () => void };

let loading: Promise<typeof google> | null = null;

export function loadGoogleMaps(apiKey: string): Promise<typeof google> {
  if (typeof window === "undefined") return Promise.reject(new Error("Browser only"));
  const w = window as GoogleWindow;
  if (w.google?.maps?.Map) return Promise.resolve(w.google);
  if (loading) return loading;

  loading = new Promise((resolve, reject) => {
    const callbackName = "__initGoogleMaps";
    w.__initGoogleMaps = () => (w.google ? resolve(w.google) : reject(new Error("Google Maps failed to start")));
    const script = document.createElement("script");
    const params = new URLSearchParams({
      key: apiKey,
      v: "weekly",
      loading: "async",
      callback: callbackName,
    });
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    script.async = true;
    script.onerror = () => {
      loading = null;
      reject(new Error("Couldn't load Google Maps. Check the API key and that the Maps JavaScript API is enabled."));
    };
    document.head.appendChild(script);
  });
  return loading;
}
