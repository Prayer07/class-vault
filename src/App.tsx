import { useEffect, useMemo, useRef, useState } from "react";
import {
  Circle,
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import { CAMPUS_CENTER, PLACES } from "./data/places";
import { WALKWAYS } from "./data/paths";
import { haversine, type LatLng } from "./lib/geo";
import { buildGraph, findRoute, type Route, type Step } from "./lib/router";
import { CATEGORIES, type Category, type Place } from "./types";

// Walking speed used for time estimates. Lower = slower = longer estimates.
// Normal walking is ~80 m/min. 60 allows for crowds, stairs and first-timers.
const WALK_METERS_PER_MIN = 60;

const GRAPH = buildGraph(WALKWAYS);

type Focus = LatLng & { key: number };
type Directions = { toId: string; fromId: string }; // fromId is "me" or a place id
type Fix = LatLng & { accuracy: number };

// You count as "arrived" when you are this close (metres) to the destination
const ARRIVE_M = 15;

// Phone GPS jumps around by a few metres even when you stand still.
// Ignore tiny wobbles and blend bigger moves so the steps don't flicker.
function smoothFix(prev: Fix, next: Fix): Fix {
  const d = haversine(prev, next);
  if (d < 4 && next.accuracy >= prev.accuracy * 0.8) return prev;
  const w = d > 30 ? 1 : 0.5;
  return {
    lat: prev.lat + (next.lat - prev.lat) * w,
    lng: prev.lng + (next.lng - prev.lng) * w,
    accuracy: next.accuracy,
  };
}

// Free tiles. OpenStreetMap for the map, Esri for satellite.
// Fine for a prototype. For heavy traffic, use a free-tier tile provider.
const TILES = {
  map: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors",
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
  },
};

// "LT 2", "lt-2" and "LT2" should all match the same thing
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function matches(place: Place, query: string) {
  const q = norm(query);
  if (!q) return true;
  const haystack = [place.name, CATEGORIES[place.category].label, ...(place.aliases ?? [])];
  return haystack.some((h) => norm(h).includes(q));
}

const pinIcon = (color: string, active: boolean) =>
  L.divIcon({
    className: "pin-wrap",
    html: `<span class="pin${active ? " active" : ""}" style="--c:${color}"></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });

const meIcon = L.divIcon({
  className: "pin-wrap",
  html: '<div class="me-dot"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function stepText(step: Step, toName: string) {
  const m = Math.max(5, Math.round(step.meters / 5) * 5);
  if (step.arrive) return `Walk ${m} m to ${toName}`;
  return `Walk ${m} m, then turn ${step.turn}${step.onto ? ` onto ${step.onto}` : ""}`;
}

function MapController({ focus }: { focus: Focus | null }) {
  const map = useMap();
  useEffect(() => {
    if (!focus) return;
    map.flyTo([focus.lat, focus.lng], Math.max(map.getZoom(), 18), { duration: 0.6 });
  }, [map, focus]);
  return null;
}

// Zoom the map to show the whole route when directions start
function RouteFitter({ route, fitKey }: { route: Route | null; fitKey: number }) {
  const map = useMap();
  const done = useRef(0);
  useEffect(() => {
    if (!route || fitKey === done.current) return;
    done.current = fitKey;
    const bounds = L.latLngBounds(route.coords.map((c) => [c.lat, c.lng] as [number, number]));
    map.fitBounds(bounds, {
      paddingTopLeft: [30, 140],
      paddingBottomRight: [30, 340],
      maxZoom: 19,
    });
  }, [map, route, fitKey]);
  return null;
}

function ClearOnMapClick({ onClear }: { onClear: () => void }) {
  useMapEvents({ click: onClear });
  return null;
}

// Keeps the map centred on you while "Follow me" is on. Dragging the map turns it off.
function FollowMe({
  target,
  follow,
  onUserDrag,
}: {
  target: LatLng | null;
  follow: boolean;
  onUserDrag: () => void;
}) {
  const map = useMap();
  const was = useRef(false);
  useMapEvents({ dragstart: onUserDrag });
  useEffect(() => {
    if (!follow || !target) {
      was.current = false;
      return;
    }
    if (!was.current) {
      was.current = true;
      map.setView([target.lat, target.lng], Math.max(map.getZoom(), 18), { animate: true });
    } else {
      map.panTo([target.lat, target.lng], { animate: true });
    }
  }, [map, follow, target]);
  return null;
}

export default function App() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | null>(null);
  const [selected, setSelected] = useState<Place | null>(null);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [satellite, setSatellite] = useState(false);
  const [me, setMe] = useState<Fix | null>(null);
  const [follow, setFollow] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [fromId, setFromId] = useState("me");
  const [directions, setDirections] = useState<Directions | null>(null);
  const [fitKey, setFitKey] = useState(0);
  const watchId = useRef<number | null>(null);
  const focusKey = useRef(0);

  const usedCategories = useMemo(
    () => Array.from(new Set(PLACES.map((p) => p.category))),
    [],
  );

  const results = useMemo(
    () => PLACES.filter((p) => matches(p, query) && (!category || p.category === category)),
    [query, category],
  );

  const visiblePins = useMemo(
    () => PLACES.filter((p) => !category || p.category === category),
    [category],
  );

  const route = useMemo(() => {
    if (!directions) return null;
    const to = PLACES.find((p) => p.id === directions.toId);
    const from =
      directions.fromId === "me" ? me : PLACES.find((p) => p.id === directions.fromId) ?? null;
    if (!to || !from) return null;
    return findRoute(GRAPH, from, to);
  }, [directions, me]);

  function flyTo(point: LatLng) {
    focusKey.current += 1;
    setFocus({ lat: point.lat, lng: point.lng, key: focusKey.current });
  }

  function choose(place: Place) {
    setSelected(place);
    endDirections();
    if (fromId === place.id) setFromId("me");
    setQuery("");
    flyTo(place);
    (document.activeElement as HTMLElement | null)?.blur();
  }

  function endDirections() {
    setDirections(null);
    setFollow(false);
  }

  function closeSheet() {
    setSelected(null);
    endDirections();
  }

  function locate() {
    if (!window.isSecureContext) {
      setLocError(
        "Location only works on https or localhost. If you opened this with your computer's IP address, it won't work. Use localhost on your laptop, or deploy it.",
      );
      return;
    }
    if (!navigator.geolocation) {
      setLocError("This browser can't share your location.");
      return;
    }
    if (watchId.current !== null) return;
    setLocError(null);
    setLocating(true);
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        const next: Fix = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        setMe((prev) => (prev ? smoothFix(prev, next) : next));
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
        if (err.code === err.PERMISSION_DENIED) {
          setLocError("Location is blocked. Allow it for this site in your browser settings, then try again.");
        } else if (err.code === err.TIMEOUT) {
          setLocError("Took too long to get your location. Go outside or turn on GPS, then try again.");
        } else {
          setLocError("Can't find your location right now. Turn on GPS and try again.");
        }
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  function findMe() {
    if (me) flyTo(me);
    else locate();
  }

  function startDirections(place: Place) {
    setDirections({ toId: place.id, fromId });
    setFollow(false);
    setFitKey((k) => k + 1);
    if (fromId === "me" && !me) locate();
  }

  useEffect(() => {
    return () => {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    };
  }, []);

  const live = directions?.fromId === "me";

  // Keep the phone screen on while directions are running from your location
  useEffect(() => {
    if (!directions || !live || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        const l = await navigator.wakeLock.request("screen");
        if (cancelled) void l.release();
        else lock = l;
      } catch {
        // not allowed or not supported: ignore
      }
    };
    void acquire();
    const onVisible = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, [directions, live]);

  const tiles = satellite ? TILES.satellite : TILES.map;
  const minutes = route ? Math.max(1, Math.round(route.meters / WALK_METERS_PER_MIN)) : 0;
  const arrived =
    !!selected && !!directions && live && !!me && haversine(me, selected) < ARRIVE_M;

  return (
    <>
      <MapContainer
        className="map"
        center={[CAMPUS_CENTER.lat, CAMPUS_CENTER.lng]}
        zoom={17}
        maxZoom={19}
        zoomControl={false}
      >
        <TileLayer
          key={satellite ? "sat" : "map"}
          url={tiles.url}
          attribution={tiles.attribution}
          maxZoom={19}
        />
        <MapController focus={focus} />
        <RouteFitter route={route} fitKey={fitKey} />
        <FollowMe target={me} follow={follow} onUserDrag={() => setFollow(false)} />
        <ClearOnMapClick
          onClear={() => {
            if (!directions) setSelected(null);
          }}
        />

        {route && (
          <>
            <Polyline
              positions={route.coords.map((c) => [c.lat, c.lng] as [number, number])}
              pathOptions={{ color: "#ffffff", weight: 10, opacity: 0.95, lineCap: "round", lineJoin: "round" }}
              interactive={false}
            />
            <Polyline
              positions={route.coords.map((c) => [c.lat, c.lng] as [number, number])}
              pathOptions={{
                color: route.connected ? "#0f7b6c" : "#868e96",
                weight: 5,
                dashArray: route.connected ? undefined : "2 10",
                lineCap: "round",
                lineJoin: "round",
              }}
              interactive={false}
            />
          </>
        )}

        {visiblePins.map((place) => (
          <Marker
            key={place.id}
            position={[place.lat, place.lng]}
            title={place.name}
            icon={pinIcon(CATEGORIES[place.category].color, selected?.id === place.id)}
            zIndexOffset={selected?.id === place.id ? 1000 : 0}
            eventHandlers={{ click: () => choose(place) }}
          />
        ))}

        {me && (
          <>
            <Circle
              center={[me.lat, me.lng]}
              radius={me.accuracy}
              pathOptions={{ color: "#1a73e8", weight: 1, fillOpacity: 0.12 }}
              interactive={false}
            />
            <Marker position={[me.lat, me.lng]} icon={meIcon} interactive={false} />
          </>
        )}
      </MapContainer>

      <header className="top">
        <div className="search">
          <input
            type="search"
            inputMode="search"
            placeholder="Where are you going? Try LT2 or library"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search places"
          />
          {query && (
            <ul className="results">
              {results.length === 0 && (
                <li className="empty">No match yet. We're still adding places.</li>
              )}
              {results.map((p) => (
                <li key={p.id}>
                  <button onClick={() => choose(p)}>
                    <span className="dot" style={{ background: CATEGORIES[p.category].color }} />
                    <span className="name">{p.name}</span>
                    <span className="cat">{CATEGORIES[p.category].label}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="chips" role="group" aria-label="Filter by type">
          {usedCategories.map((c) => (
            <button
              key={c}
              className={category === c ? "chip on" : "chip"}
              onClick={() => setCategory(category === c ? null : c)}
              aria-pressed={category === c}
            >
              <span className="dot" style={{ background: CATEGORIES[c].color }} />
              {CATEGORIES[c].label}
            </button>
          ))}
        </div>
      </header>

      {!selected && (
        <div className="tools">
          <button className="tool" onClick={() => setSatellite((s) => !s)}>
            {satellite ? "Map" : "Satellite"}
          </button>
          <button className="tool" onClick={findMe}>
            {locating ? "Locating..." : "Find me"}
          </button>
        </div>
      )}

      {locError && (
        <div className="toast" role="status" onClick={() => setLocError(null)}>
          {locError}
        </div>
      )}

      {selected && (
        <section className="sheet" aria-live="polite">
          <button className="close" onClick={closeSheet} aria-label="Close">
            ×
          </button>

          {!directions ? (
            <>
              {selected.photo && <img src={selected.photo} alt={selected.name} loading="lazy" />}
              <h2>{selected.name}</h2>
              <p className="meta">{CATEGORIES[selected.category].label}</p>
              {selected.description && <p>{selected.description}</p>}

              <label className="from">
                Start from
                <select value={fromId} onChange={(e) => setFromId(e.target.value)}>
                  <option value="me">My location</option>
                  {PLACES.filter((p) => p.id !== selected.id).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <button className="go" onClick={() => startDirections(selected)}>
                Get directions
              </button>
            </>
          ) : (
            <>
              <h2>To {selected.name}</h2>
              {!route ? (
                <p className="meta">Finding your location...</p>
              ) : arrived ? (
                <p className="summary">
                  You have arrived <span>at {selected.name}</span>
                </p>
              ) : (
                <>
                  <p className="summary">
                    {Math.round(route.meters)} m <span>about {minutes} min walk</span>
                  </p>
                  {!route.connected && (
                    <p className="notice">
                      No walkway joins these two points yet, so this is a straight line. Add the
                      missing path in src/data/paths.ts.
                    </p>
                  )}
                  {route.connected && live && route.startGap > 300 && (
                    <p className="notice">
                      You are about {Math.round(route.startGap)} m from the nearest campus path.
                    </p>
                  )}
                  <ol className="steps">
                    {route.steps.map((st, i) => (
                      <li
                        key={i}
                        style={
                          live && i === 0
                            ? {
                                background: "var(--canvas)",
                                borderRadius: 10,
                                padding: 8,
                                margin: -8,
                                fontWeight: 600,
                              }
                            : undefined
                        }
                      >
                        {live && i === 0 ? "Now: " : ""}
                        {stepText(st, selected.name)}
                      </li>
                    ))}
                  </ol>
                </>
              )}
              {live && me && !arrived && (
                <button className="tool" style={{ marginTop: 12 }} onClick={() => setFollow((f) => !f)}>
                  {follow ? "Following you" : "Follow me"}
                </button>
              )}
              <button className="ghost" onClick={endDirections}>
                End directions
              </button>
            </>
          )}
        </section>
      )}
    </>
  );
}