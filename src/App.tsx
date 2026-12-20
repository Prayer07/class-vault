import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { CAMPUS_CENTER, PLACES } from "./data/places";
import { CATEGORIES, type Category, type Place } from "./types";

type LatLng = { lat: number; lng: number };
type Focus = LatLng & { key: number };

// Free tiles. OpenStreetMap for the map, Esri for satellite.
// Fine for a prototype. For heavy traffic, host your own tiles or use a free-tier provider.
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

function MapController({ focus }: { focus: Focus | null }) {
  const map = useMap();
  useEffect(() => {
    if (!focus) return;
    map.flyTo([focus.lat, focus.lng], Math.max(map.getZoom(), 18), { duration: 0.6 });
  }, [map, focus]);
  return null;
}

function ClearOnMapClick({ onClear }: { onClear: () => void }) {
  useMapEvents({ click: onClear });
  return null;
}

export default function App() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | null>(null);
  const [selected, setSelected] = useState<Place | null>(null);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [satellite, setSatellite] = useState(false);
  const [me, setMe] = useState<(LatLng & { accuracy: number }) | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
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

  function flyTo(point: LatLng) {
    focusKey.current += 1;
    setFocus({ ...point, key: focusKey.current });
  }

  function choose(place: Place) {
    setSelected(place);
    setQuery("");
    flyTo(place);
    (document.activeElement as HTMLElement | null)?.blur();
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
    if (watchId.current !== null) {
      if (me) flyTo(me);
      return;
    }
    setLocError(null);
    setLocating(true);
    let first = true;
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        const point = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        setMe(point);
        setLocating(false);
        if (first) {
          first = false;
          flyTo(point);
        }
      },
      (err) => {
        setLocating(false);
        if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
        if (err.code === err.PERMISSION_DENIED) {
          setLocError("Location is blocked. Allow it for this site in your browser settings, then tap Find me again.");
        } else if (err.code === err.TIMEOUT) {
          setLocError("Took too long to get your location. Go outside or turn on GPS, then try again.");
        } else {
          setLocError("Can't find your location right now. Turn on GPS and try again.");
        }
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  useEffect(() => {
    return () => {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    };
  }, []);

  const tiles = satellite ? TILES.satellite : TILES.map;

  return (
    <>
      <MapContainer
        className="map"
        center={[CAMPUS_CENTER.lat, CAMPUS_CENTER.lng]}
        zoom={17}
        maxZoom={19}
        zoomControl={false}
      >
        <TileLayer key={satellite ? "sat" : "map"} url={tiles.url} attribution={tiles.attribution} maxZoom={19} />
        <MapController focus={focus} />
        <ClearOnMapClick onClear={() => setSelected(null)} />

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

      <div className={selected ? "tools lifted" : "tools"}>
        <button className="tool" onClick={() => setSatellite((s) => !s)}>
          {satellite ? "Map" : "Satellite"}
        </button>
        <button className="tool" onClick={locate}>
          {locating ? "Locating..." : "Find me"}
        </button>
      </div>

      {locError && (
        <div className="toast" role="status" onClick={() => setLocError(null)}>
          {locError}
        </div>
      )}

      {selected && (
        <section className="sheet" aria-live="polite">
          <button className="close" onClick={() => setSelected(null)} aria-label="Close">
            ×
          </button>
          {selected.photo && <img src={selected.photo} alt={selected.name} loading="lazy" />}
          <h2>{selected.name}</h2>
          <p className="meta">{CATEGORIES[selected.category].label}</p>
          {selected.description && <p>{selected.description}</p>}
          <a
            className="go"
            target="_blank"
            rel="noreferrer"
            href={`https://www.google.com/maps/dir/?api=1&destination=${selected.lat},${selected.lng}&travelmode=walking`}
          >
            Walk here with Google Maps
          </a>
        </section>
      )}
    </>
  );
}