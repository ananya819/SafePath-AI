import { useState, useRef, useEffect } from "react";

// Get a free key at https://locationiq.com (no credit card required).
// Free tier: 5,000 requests/day, 2 requests/second.
const LOCATIONIQ_KEY = import.meta.env.VITE_LOCATIONIQ_KEY;

/* -----------------------------
   Saved places (Home / College etc.)
   Replace this with a fetch from your backend (database.py) if you want
   these to persist per-user instead of being hardcoded / localStorage.
------------------------------*/
function useSavedPlaces() {
  const [places, setPlaces] = useState([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("safepath_saved_places");
      if (raw) setPlaces(JSON.parse(raw));
    } catch (err) {
      console.error("Failed to load saved places:", err);
    }
  }, []);

  return places;
}

/* -----------------------------
   Geocode a single place (used for the "search near X" override —
   turns a typed city/area into a lat/lng to bias around)
------------------------------*/
async function geocodePlace(query) {
  if (!query || query.trim().length < 2) return null;

  const url =
    `https://us1.locationiq.com/v1/search?key=${LOCATIONIQ_KEY}` +
    `&q=${encodeURIComponent(query)}` +
    `&format=json&countrycodes=in&limit=1`;

  try {
    const res = await fetch(url);
    if (!res.ok) return null;

    const data = await res.json();
    const top = data[0];
    if (!top) return null;

    return {
      lat: parseFloat(top.lat),
      lng: parseFloat(top.lon),
      label: top.display_name,
    };
  } catch (err) {
    console.error("geocodePlace failed:", err);
    return null;
  }
}

/* -----------------------------
   LocationIQ Autocomplete
------------------------------*/
async function autocomplete(query, biasCenter) {
  if (!query || query.trim().length < 3) return [];

  let url =
    `https://api.locationiq.com/v1/autocomplete?key=${LOCATIONIQ_KEY}` +
    `&q=${encodeURIComponent(query)}` +
    `&countrycodes=in&limit=8&dedupe=1`;

  // Soft bias toward the user's current area — nudges nearby matches to the
  // top without excluding results from the rest of India (bounded=0).
  if (biasCenter) {
    const { lat, lng } = biasCenter;
    const delta = 1.5; // degrees ~= a wide metro/regional bias box
    url += `&viewbox=${lng - delta},${lat + delta},${lng + delta},${lat - delta}&bounded=0`;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) return [];

    const data = await res.json();

    return data.map((r) => ({
      display_name: r.display_name,
      lat: parseFloat(r.lat),
      lng: parseFloat(r.lon),
      type: r.type,
    }));
  } catch (err) {
    console.error("Autocomplete failed:", err);
    return [];
  }
}

/* -----------------------------
   LocationInput — text field + live dropdown of matches
   Saved places (Home / College) are shown first if the query matches them.
------------------------------*/
function LocationInput({ placeholder, iconColor, onSelect, savedPlaces, biasCenter }) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef(null);
  const wrapperRef = useRef(null);

  // close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleChange(e) {
    const value = e.target.value;
    setQuery(value);

    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (value.trim().length < 3) {
      setSuggestions([]);
      setOpen(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      setLoading(true);

      const matchedSaved = savedPlaces.filter((p) =>
        p.label.toLowerCase().includes(value.toLowerCase())
      );

      const results = await autocomplete(value, biasCenter);

      setSuggestions([
        ...matchedSaved.map((p) => ({
          display_name: `${p.label} (saved)`,
          lat: p.lat,
          lng: p.lng,
          saved: true,
        })),
        ...results,
      ]);

      setLoading(false);
      setOpen(true);
    }, 300);
  }

  function handleSelect(place) {
    setQuery(place.display_name);
    setSuggestions([]);
    setOpen(false);
    onSelect({ lat: place.lat, lng: place.lng, label: place.display_name });
  }

  return (
    <div className="relative flex-1 min-w-[80px]" ref={wrapperRef}>
      <svg
        className="absolute left-[11px] top-1/2 -translate-y-1/2 pointer-events-none shrink-0 z-10"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke={iconColor}
        strokeWidth="2"
      >
        <circle cx="12" cy="12" r="4" />
        <circle cx="12" cy="12" r="9" />
      </svg>

      <input
        value={query}
        onChange={handleChange}
        onFocus={() => suggestions.length > 0 && setOpen(true)}
        placeholder={placeholder}
        className="
          w-full
          bg-slate-100/70
          hover:bg-slate-100
          rounded-xl
          pl-[34px]
          pr-3
          py-3
          text-sm
          text-slate-900
          placeholder-slate-400
          outline-none
          transition-colors
          duration-150
          focus:bg-white
          focus:ring-2
          focus:ring-blue-500/40
        "
      />

      {open && (
        <ul className="absolute top-full mt-1 left-0 right-0 bg-white rounded-xl shadow-xl z-[2000] max-h-64 overflow-y-auto border border-slate-200">
          {loading && (
            <li className="px-3 py-2 text-sm text-slate-400">Searching...</li>
          )}

          {!loading && suggestions.length === 0 && (
            <li className="px-3 py-2 text-sm text-slate-400">No matches</li>
          )}

          {!loading &&
            suggestions.map((s, i) => (
              <li
                key={i}
                onClick={() => handleSelect(s)}
                className={`px-3 py-2 text-sm cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-100 transition-colors duration-100 ${
                  s.saved ? "text-blue-600 font-medium" : "text-slate-900"
                }`}
              >
                {s.display_name}
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}

/* -----------------------------
   StartField — either shows the "From" autocomplete input, or a
   read-only "Current location" chip, depending on the toggle.
------------------------------*/
function StartField({
  useMyLocation,
  onToggle,
  currentLocation,
  onSelect,
  savedPlaces,
  biasCenter,
}) {
  if (useMyLocation) {
    return (
      <div className="flex-1 min-w-[80px] flex items-center gap-2 bg-slate-100/70 hover:bg-slate-100 rounded-xl pl-3 pr-2 py-3 transition-colors duration-150">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2" className="shrink-0">
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="2.5" fill="#2563eb" stroke="none" />
        </svg>
        <span className="text-sm text-slate-900 truncate flex-1">
          {currentLocation ? "Current location" : "Locating..."}
        </span>
        <button
          onClick={() => onToggle(false)}
          className="text-xs text-blue-600 hover:text-blue-700 whitespace-nowrap"
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 min-w-[80px] flex items-center gap-1.5">
      <LocationInput
        placeholder="From"
        iconColor="#94a3b8"
        onSelect={onSelect}
        savedPlaces={savedPlaces}
        biasCenter={biasCenter}
      />
      {currentLocation && (
        <button
          onClick={() => onToggle(true)}
          title="Use current location"
          className="shrink-0 bg-slate-100/70 hover:bg-slate-100 active:bg-slate-200 rounded-xl p-3 text-blue-600 transition-colors duration-150"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="8" />
            <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
          </svg>
        </button>
      )}
    </div>
  );
}

export default function RoutePlanner({ setRoute, biasCenter, currentLocation }) {
  const [startPlace, setStartPlace] = useState(null);
  const [endPlace, setEndPlace] = useState(null);
  const [useMyLocation, setUseMyLocation] = useState(true);
  const savedPlaces = useSavedPlaces();

  // Keep startPlace in sync with the live GPS position while the toggle is on
  useEffect(() => {
    if (useMyLocation && currentLocation) {
      setStartPlace({
        lat: currentLocation.lat,
        lng: currentLocation.lng,
        label: "Current location",
      });
    }
  }, [useMyLocation, currentLocation]);

  function handleToggleUseMyLocation(value) {
    setUseMyLocation(value);
    if (!value) {
      setStartPlace(null);
    }
  }

  // "Search near" override — defaults to GPS (biasCenter from MapView), but
  // the user can pick a different city/area to bias results around instead
  // (e.g. planning a route while physically elsewhere).
  const [nearOverride, setNearOverride] = useState(null); // { lat, lng, label }
  const [nearInput, setNearInput] = useState("");
  const [nearOpen, setNearOpen] = useState(false);
  const [nearLoading, setNearLoading] = useState(false);

  const effectiveBiasCenter = nearOverride || biasCenter || currentLocation;

  async function handleSetNear() {
    if (!nearInput.trim()) return;
    setNearLoading(true);
    const result = await geocodePlace(nearInput);
    setNearLoading(false);

    if (!result) {
      alert("Couldn't find that place");
      return;
    }

    setNearOverride(result);
    setNearOpen(false);
    setNearInput("");
  }

  function clearNear() {
    setNearOverride(null);
  }

  function findRoute() {
    if (!startPlace || !endPlace) {
      alert("Pick both a start and destination from the suggestions");
      return;
    }

    setRoute({
      start: { lat: startPlace.lat, lng: startPlace.lng },
      end: { lat: endPlace.lat, lng: endPlace.lng },
      startLabel: startPlace.label,
      endLabel: endPlace.label,
    });

    console.log("ROUTE CREATED:", startPlace, "->", endPlace);
  }

  return (
    <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1500] flex flex-col items-center gap-2">

      {/* Search near selector */}
      <div className="relative">
        {!nearOpen ? (
          <button
            onClick={() => setNearOpen(true)}
            className="bg-white/70 hover:bg-white backdrop-blur-sm rounded-full px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 border border-slate-200 flex items-center gap-1.5 transition-colors duration-150"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </svg>
            Searching near: {nearOverride ? nearOverride.label.split(",")[0] : "current location"}
            {nearOverride && (
              <span
                onClick={(e) => { e.stopPropagation(); clearNear(); }}
                className="ml-1 text-slate-400 hover:text-slate-900"
              >
                ✕
              </span>
            )}
          </button>
        ) : (
          <div className="bg-white/90 hover:bg-white backdrop-blur-sm rounded-xl px-2 py-2 flex items-center gap-2 border border-slate-200 transition-colors duration-150">
            <input
              autoFocus
              value={nearInput}
              onChange={(e) => setNearInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSetNear()}
              placeholder="City or area, e.g. Mumbai"
              className="bg-slate-100 rounded-lg px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 outline-none w-48"
            />
            <button
              onClick={handleSetNear}
              disabled={nearLoading}
              className="bg-blue-600/80 hover:bg-blue-600 disabled:opacity-50 rounded-lg px-3 py-1.5 text-xs text-white whitespace-nowrap transition-colors duration-150"
            >
              {nearLoading ? "..." : "Set"}
            </button>
            <button
              onClick={() => { setNearOpen(false); setNearInput(""); }}
              className="text-slate-400 hover:text-slate-900 text-xs px-1"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      <div className="bg-white/80 hover:bg-white backdrop-blur-sm rounded-2xl shadow-xl px-3 py-3 w-[600px] max-w-[calc(100vw-2rem)] transition-colors duration-150">
        <div className="flex items-center gap-2 min-w-0">
          <StartField
            useMyLocation={useMyLocation}
            onToggle={handleToggleUseMyLocation}
            currentLocation={currentLocation}
            onSelect={setStartPlace}
            savedPlaces={savedPlaces}
            biasCenter={effectiveBiasCenter}
          />

          <svg
            className="shrink-0 text-slate-400"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>

          <LocationInput
            placeholder="To"
            iconColor="#f87171"
            onSelect={setEndPlace}
            savedPlaces={savedPlaces}
            biasCenter={effectiveBiasCenter}
          />

          <button
            onClick={findRoute}
            className="
              shrink-0
              bg-green-600
              hover:bg-green-700
              active:bg-green-800
              rounded-xl
              px-5
              py-3
              text-sm
              font-medium
              text-white
              whitespace-nowrap
              transition-colors
            "
          >
            Route
          </button>
        </div>
      </div>
    </div>
  );
}