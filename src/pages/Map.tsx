import "leaflet/dist/leaflet.css";
import L from "leaflet";

import { useMemo, useEffect, useState, useRef } from "react";

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
  Polyline,
} from "react-leaflet";

import {
  Navigation,
  AlertTriangle,
  LocateFixed,
} from "lucide-react";

import RoutePlanner from "./RoutePlanner";

import {
  getPoliceStations,
  getHospitals,
  getStreetLights,
  getCrowdPOIs,
  getPOIsForRoute, // route-corridor fetch — now powers BOTH scoring and markers when a route is active
} from "../services/overpass";

import { calculateSafetyScore } from "../utils/safetyScore";
import { getHazardConfig } from "../utils/hazardConfig";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

const LOCATIONIQ_KEY = import.meta.env.VITE_LOCATIONIQ_KEY;

function createPinIcon(color: string) {
  return L.divIcon({
    className: "custom-pin-icon",
    html: `
      <svg width="25" height="41" viewBox="0 0 25 41">
        <path d="M12.5 0C5.6 0 0 5.6 0 12.5c0 9.4 12.5 28.5 12.5 28.5S25 21.9 25 12.5C25 5.6 19.4 0 12.5 0z"
        fill="${color}"/>
        <circle cx="12.5" cy="13" r="5.5" fill="white"/>
      </svg>
    `,
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [0, -34],
  });
}

function createEmojiIcon(emoji: string, bg: string) {
  return L.divIcon({
    className: "custom-emoji-icon",
    html: `
      <div class="safety-emoji-marker" style="
        background:${bg};
        width:30px;height:30px;border-radius:50%;
        display:flex;align-items:center;justify-content:center;
        border:2px solid white; box-shadow:0 1px 4px rgba(0,0,0,.4);
        font-size:16px; opacity:0.82; transition: opacity .15s ease;
      ">${emoji}</div>
    `,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -15],
  });
}

function createNavArrowIcon(heading: number) {
  return L.divIcon({
    className: "nav-arrow-icon",
    html: `
      <div style="transform:rotate(${heading}deg)">
        <svg width="40" height="40" viewBox="0 0 40 40">
          <circle cx="20" cy="20" r="18" fill="#3b82f6"/>
          <path d="M20 8 L28 26 L20 21 L12 26 Z" fill="white"/>
        </svg>
      </div>
    `,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });
}

function createHazardIcon(type: string) {
  const cfg = getHazardConfig(type);
  return L.divIcon({
    className: "custom-hazard-icon",
    html: `
      <div class="safety-emoji-marker" style="
        background:${cfg.color};
        width:28px;height:28px;border-radius:50%;
        display:flex;align-items:center;justify-content:center;
        border:2px solid white; box-shadow:0 1px 4px rgba(0,0,0,.4);
        font-size:14px; opacity:0.85; transition: opacity .15s ease;
      ">${cfg.emoji}</div>
    `,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

const hazardIconCache = new Map<string, L.DivIcon>();
function getHazardIcon(type: string) {
  if (!hazardIconCache.has(type)) {
    hazardIconCache.set(type, createHazardIcon(type));
  }
  return hazardIconCache.get(type)!;
}

const startIcon = createPinIcon("#2563eb");
const endIcon = createPinIcon("#dc2626");

const policeIcon = createEmojiIcon("🚓", "#16a34a");
const hospitalIcon = createEmojiIcon("🏥", "#ef4444");
const lightIcon = createEmojiIcon("💡", "#eab308");
const shopIcon = createEmojiIcon("🛍️", "#8b5cf6");

/* -----------------------------
   Haversine Distance
------------------------------*/
function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3;
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);

  const Δφ = toRad(lat2 - lat1);
  const Δλ = toRad(lon2 - lon1);

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) *
      Math.cos(φ2) *
      Math.sin(Δλ / 2) *
      Math.sin(Δλ / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/* -----------------------------
   Bearing
------------------------------*/
function getBearing(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const Δλ = toRad(lon2 - lon1);

  const y = Math.sin(Δλ) * Math.cos(φ2);

  const x =
    Math.cos(φ1) * Math.sin(φ2) -
    Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);

  const θ = Math.atan2(y, x);

  return (toDeg(θ) + 360) % 360;
}

/* -----------------------------
   Route-aware upcoming hazards
------------------------------*/
function findNearestRouteIndex(
  lat: number,
  lng: number,
  routePath: [number, number][]
) {
  let nearestIdx = 0;
  let minDist = Infinity;

  for (let i = 0; i < routePath.length; i++) {
    const d = getDistance(lat, lng, routePath[i][0], routePath[i][1]);
    if (d < minDist) {
      minDist = d;
      nearestIdx = i;
    }
  }
  return nearestIdx;
}

function getUpcomingHazards(
  lat: number,
  lng: number,
  routePath: [number, number][],
  hazards: any[],
  lookaheadMeters = 600,
  corridorMeters = 150,
  maxResults = 3
) {
  if (!routePath.length) return [];

  const currentIdx = findNearestRouteIndex(lat, lng, routePath);
  const results: any[] = [];

  for (const hazard of hazards) {
    let nearestIdx = -1;
    let minDist = Infinity;

    for (let i = currentIdx; i < routePath.length; i++) {
      const d = getDistance(
        routePath[i][0],
        routePath[i][1],
        hazard.lat,
        hazard.lng
      );
      if (d < minDist) {
        minDist = d;
        nearestIdx = i;
      }
    }

    if (nearestIdx === -1 || minDist > corridorMeters) continue;

    let distAlong = getDistance(
      lat,
      lng,
      routePath[currentIdx][0],
      routePath[currentIdx][1]
    );
    for (let i = currentIdx; i < nearestIdx; i++) {
      distAlong += getDistance(
        routePath[i][0],
        routePath[i][1],
        routePath[i + 1][0],
        routePath[i + 1][1]
      );
    }

    if (distAlong <= lookaheadMeters) {
      results.push({ ...hazard, distanceAlong: Math.round(distAlong) });
    }
  }

  results.sort((a, b) => a.distanceAlong - b.distanceAlong);
  return results.slice(0, maxResults);
}

/* -----------------------------
   Turn-by-turn voice guidance
------------------------------*/
type RouteStep = {
  distance: number;
  name: string;
  maneuver: {
    type: string;
    modifier?: string;
    location: [number, number]; // [lng, lat]
  };
};

function maneuverText(step: RouteStep) {
  const m = step.maneuver;
  const type = m.type;
  const mod = m.modifier || "";
  const onRoad = step.name ? ` onto ${step.name}` : "";

  if (type === "depart") return `Starting route${onRoad}`;
  if (type === "arrive") return "You have arrived at your destination";
  if (type === "roundabout") return "Enter the roundabout";
  if (mod.includes("left")) return `Turn left${onRoad}`;
  if (mod.includes("right")) return `Turn right${onRoad}`;
  if (mod === "straight") return `Continue straight${onRoad}`;
  return `Continue${onRoad}`;
}

function speak(text: string, muted: boolean) {
  if (muted) return;
  if (!("speechSynthesis" in window)) return;
  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = 1;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utter);
}

/* -----------------------------
   Locate Button
------------------------------*/
function LocateButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="absolute bottom-24 right-6 z-[9999] bg-green-600 px-4 py-3 rounded-xl text-white flex items-center gap-2"
    >
      <LocateFixed className="w-4 h-4" />
      Locate Me
    </button>
  );
}

/* -----------------------------
   Auto Fit Route
------------------------------*/
function FitRoute({
  routePath,
  navMode,
}: {
  routePath: [number, number][];
  navMode: boolean;
}) {
  const map = useMap();

  useEffect(() => {
    if (navMode) return;
    if (!routePath.length) return;

    map.fitBounds(routePath, { padding: [80, 80] });
  }, [routePath, navMode, map]);

  return null;
}

/* -----------------------------
   Follow Driver
------------------------------*/
function FollowDriver({
  position,
  navMode,
}: {
  position: { lat: number; lng: number } | null;
  navMode: boolean;
}) {
  const map = useMap();

  useEffect(() => {
    if (!navMode || !position) return;

    map.setView([position.lat, position.lng], 18, { animate: true });
  }, [position, navMode, map]);

  return null;
}

/* -----------------------------
   Resize Map
------------------------------*/
function ResizeMap() {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 100);

    return () => clearTimeout(timer);
  }, [map]);

  return null;
}

/* -----------------------------
   Load Women Safety Data
   (Viewport-based — used ONLY for the visual browsing markers
   shown on the map, e.g. panning around in Women Safety mode.
   This is intentionally NOT used for route safety scoring anymore
   — see the dedicated route-corridor fetch in MapView below.)
------------------------------*/
function LoadSafetyData({
  setPoliceStations,
  setHospitals,
  setStreetLights,
  setCrowdPOIs,
}: any) {
  const map = useMap();
  const debounceRef = useRef<any>(null);
  const lastFetchRef = useRef<{ lat: number; lng: number; zoom: number } | null>(null);
  const isLoadingRef = useRef(false);

  useEffect(() => {
    async function load() {
      const zoom = map.getZoom();
      const center = map.getCenter();

      // While navigating, the map recenters on every GPS tick, which used to
      // fire a fresh Overpass request every few seconds and got rate-limited.
      // Skip re-fetching unless we've actually moved far enough (or zoomed)
      // to need new data.
      const last = lastFetchRef.current;
      if (last && last.zoom === zoom) {
        const moved = getDistance(last.lat, last.lng, center.lat, center.lng);
        if (moved < 250) return;
      }

      // Don't let a slow/still-pending request overlap with a new one —
      // Overpass's public instance rate-limits aggressively, and stacked
      // requests are what caused the earlier lockout.
      if (isLoadingRef.current) return;
      isLoadingRef.current = true;
      lastFetchRef.current = { lat: center.lat, lng: center.lng, zoom };

      const bounds = map.getBounds();

      const [policeRes, hospitalsRes, lightsRes, crowdRes] = await Promise.allSettled([
        getPoliceStations(bounds),
        getHospitals(bounds),
        getStreetLights(bounds),
        getCrowdPOIs(bounds),
      ]);

      isLoadingRef.current = false;

      // Keep whatever markers we already have if a call fails, instead of
      // clearing them to empty — a failed refresh shouldn't erase good data.
      if (policeRes.status === "fulfilled") setPoliceStations(policeRes.value);
      else console.error("Police stations fetch failed:", policeRes.reason);

      if (hospitalsRes.status === "fulfilled") setHospitals(hospitalsRes.value);
      else console.error("Hospitals fetch failed:", hospitalsRes.reason);

      if (lightsRes.status === "fulfilled") setStreetLights(lightsRes.value);
      else console.error("Street lights fetch failed:", lightsRes.reason);

      if (crowdRes.status === "fulfilled") setCrowdPOIs(crowdRes.value);
      else console.error("Crowd POIs fetch failed:", crowdRes.reason);
    }

    function scheduleLoad() {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(load, 800);
    }

    load();

    map.on("moveend", scheduleLoad);
    map.on("zoomend", scheduleLoad);

    return () => {
      map.off("moveend", scheduleLoad);
      map.off("zoomend", scheduleLoad);
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [map]);

  return null;
}

export default function MapView() {
  const [route, setRoute] = useState<any>(null);
  const [routePath, setRoutePath] = useState<[number, number][]>([]);
  const [routeSteps, setRouteSteps] = useState<RouteStep[]>([]);

  const [hazards, setHazards] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [routeHazardMarkers, setRouteHazardMarkers] = useState<any[]>([]);
  const [liveAlert, setLiveAlert] = useState<any>(null);
  const [upcomingHazards, setUpcomingHazards] = useState<any[]>([]);

  // Viewport-based POI state — used for the visual map markers ONLY when
  // there's no active route (free browsing). Once a route exists, markers
  // switch to routePOIs below so we're not running two independent Overpass
  // consumers against the same rate-limited server at once.
  const [policeStations, setPoliceStations] = useState<any[]>([]);
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [streetLights, setStreetLights] = useState<any[]>([]);
  const [crowdPOIs, setCrowdPOIs] = useState<any[]>([]);

  // Route-corridor POI state — the single source of truth for both the
  // safety score AND the markers whenever a route is active.
  const [routePOIs, setRoutePOIs] = useState<{
    police: any[];
    hospitals: any[];
    lights: any[];
    crowd: any[];
  }>({ police: [], hospitals: [], lights: [], crowd: [] });

  // Route-corridor safety score — decoupled from the viewport POI state above.
  // null = not computed yet (no route, or still loading) so the UI can show
  // an honest "calculating" state instead of a stale/wrong number.
  const [routeSafetyScore, setRouteSafetyScore] = useState<number | null>(null);
  const [scoreStatus, setScoreStatus] = useState<"idle" | "loading" | "done">("idle");
  const scoreRequestRef = useRef(0);

  const [womenSafetyMode, setWomenSafetyMode] = useState(false);

  const [navMode, setNavMode] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [driverPosition, setDriverPosition] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [currentLocation, setCurrentLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  const [heading, setHeading] = useState(0);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  const lastAlertedIdRef = useRef<number | null>(null);
  const lastPositionRef = useRef<{ lat: number; lng: number } | null>(null);
  const lastAnnouncedStepRef = useRef<number>(-1);

  const fallbackCoords = useMemo(() => {
    if (!route) return [];
    return [
      [route.start.lat, route.start.lng],
      [route.end.lat, route.end.lng],
    ];
  }, [route]);

  /* GET CURRENT LOCATION ONCE ON MOUNT — used as the default route start */
  useEffect(() => {
    if (!navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pos_ = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCurrentLocation(pos_);
        setDriverPosition(pos_);
      },
      (err) => console.error("Could not get current location:", err),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  /* FETCH REAL HAZARDS */
  useEffect(() => {
    async function fetchHazards() {
      try {
        const res = await fetch(`${API_BASE}/hazards?status=active`);
        const data = await res.json();

        const mapped = data
          .filter((h: any) => h.latitude && h.longitude)
          .map((h: any) => ({
            id: h.id,
            type: h.type,
            severity: h.severity,
            lat: parseFloat(h.latitude),
            lng: parseFloat(h.longitude),
          }));

        setHazards(mapped);
      } catch (err) {
        console.error("Failed to load hazards:", err);
      }
    }

    fetchHazards();
  }, []);

  /* FETCH ROUTE — only re-runs when the route (start/end) changes,
     not on every POI refresh from map pan/zoom */
  useEffect(() => {
    async function fetchRoute() {
      if (!route) return;

      try {
        const res = await fetch(
          `https://us1.locationiq.com/v1/directions/driving/` +
            `${route.start.lng},${route.start.lat};${route.end.lng},${route.end.lat}` +
            `?key=${LOCATIONIQ_KEY}&overview=full&geometries=geojson&steps=true`
        );

        const data = await res.json();
        if (!data.routes?.length) return;

        const coords = data.routes[0].geometry.coordinates;
        const path = coords.map((c: number[]) => [c[1], c[0]] as [number, number]);

        setRoutePath(path);

        const steps: RouteStep[] = data.routes[0].legs?.[0]?.steps ?? [];
        setRouteSteps(steps);
        lastAnnouncedStepRef.current = -1;
        setCurrentStepIndex(0);
      } catch (err) {
        console.error(err);
      }
    }

    fetchRoute();
  }, [route]);

  /* RECALCULATE SAFETY SCORE — route-corridor based, NOT viewport based.
     Fetches POIs for the whole route (chunked for long routes) exactly
     once per route change, and only computes the score after that fetch
     fully resolves. A request-id guard drops stale results if the route
     changes again before the previous fetch finishes, so panning/zooming
     the map (which drives the separate LoadSafetyData viewport fetch)
     can never cause this score to flicker or recompute. */
  useEffect(() => {
    if (!routePath.length) {
      setRouteSafetyScore(null);
      setScoreStatus("idle");
      setRoutePOIs({ police: [], hospitals: [], lights: [], crowd: [] });
      return;
    }

    const requestId = ++scoreRequestRef.current;
    setScoreStatus("loading");
    setRouteSafetyScore(null); // clear any stale score immediately

    getPOIsForRoute(routePath)
      .then((poiData) => {
        if (requestId !== scoreRequestRef.current) return; // a newer route superseded this one

        setRoutePOIs(poiData); // same fetch now also feeds the map markers

        let total = 0;
        for (const point of routePath) {
          total += calculateSafetyScore(
            point,
            poiData.police,
            poiData.hospitals,
            poiData.lights,
            poiData.crowd,
            hazards
          );
        }
        setRouteSafetyScore(Math.round(total / routePath.length));
        setScoreStatus("done");
      })
      .catch((err) => {
        console.error("Route safety scoring failed:", err);
        if (requestId === scoreRequestRef.current) setScoreStatus("done");
      });
  }, [routePath, hazards]);

  /* PANEL ALERTS */
  useEffect(() => {
    if (!routePath.length || !hazards.length) return;

    const found: any[] = [];

    for (const hazard of hazards) {
      for (const point of routePath) {
        const dist = getDistance(point[0], point[1], hazard.lat, hazard.lng);
        if (dist < 500) {
          found.push({
            id: hazard.id,
            type: hazard.type,
            severity: hazard.severity,
            distance: Math.round(dist),
          });
          break;
        }
      }
    }

    setAlerts(found);
  }, [routePath, hazards]);

  /* ROUTE HAZARD MARKERS */
  useEffect(() => {
    if (!routePath.length || !hazards.length) return;

    const markers: any[] = [];

    for (const hazard of hazards) {
      let closestPoint: [number, number] | null = null;
      let minDist = Infinity;

      for (const point of routePath) {
        const dist = getDistance(point[0], point[1], hazard.lat, hazard.lng);
        if (dist < minDist) {
          minDist = dist;
          closestPoint = point;
        }
      }

      if (closestPoint && minDist < 200) {
        markers.push({
          id: hazard.id,
          type: hazard.type,
          distance: Math.round(minDist),
          position: closestPoint,
        });
      }
    }

    setRouteHazardMarkers(markers);
  }, [routePath, hazards]);

  /* LIVE DRIVER TRACKING + HAZARD ALERTS + VOICE TURN GUIDANCE */
  useEffect(() => {
    if (!navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, heading: gpsHeading } = pos.coords;
        const newPos = { lat: latitude, lng: longitude };

        setDriverPosition(newPos);

        if (gpsHeading !== null && !Number.isNaN(gpsHeading)) {
          setHeading(gpsHeading);
        } else if (lastPositionRef.current) {
          const bearing = getBearing(
            lastPositionRef.current.lat,
            lastPositionRef.current.lng,
            newPos.lat,
            newPos.lng
          );
          setHeading(bearing);
        }

        lastPositionRef.current = newPos;

        // Hazard corridor alerts
        const upcoming = navMode
          ? getUpcomingHazards(latitude, longitude, routePath, hazards)
          : [];

        if (upcoming.length > 0) {
          const next = upcoming[0];

          setLiveAlert({
            id: next.id,
            type: next.type,
            severity: next.severity,
            distance: next.distanceAlong,
          });
          setUpcomingHazards(upcoming);

          if (lastAlertedIdRef.current !== next.id) {
            lastAlertedIdRef.current = next.id;
            if ("vibrate" in navigator) {
              navigator.vibrate([200, 100, 200]);
            }
          }
        } else {
          setLiveAlert(null);
          setUpcomingHazards([]);
          lastAlertedIdRef.current = null;
        }

        // Turn-by-turn voice guidance
        if (navMode && routeSteps.length > 0) {
          const nextIdx = Math.min(
            lastAnnouncedStepRef.current + 1,
            routeSteps.length - 1
          );
          const nextStep = routeSteps[nextIdx];
          const [stepLng, stepLat] = nextStep.maneuver.location;
          const distToStep = getDistance(latitude, longitude, stepLat, stepLng);

          if (distToStep < 60 && nextIdx !== lastAnnouncedStepRef.current) {
            lastAnnouncedStepRef.current = nextIdx;
            setCurrentStepIndex(nextIdx);
            speak(maneuverText(nextStep), voiceMuted);
          }
        }
      },
      (err) => console.error(err),
      {
        enableHighAccuracy: true,
        maximumAge: 2000,
        timeout: 10000,
      }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [hazards, routePath, routeSteps, navMode, voiceMuted]);

  const navArrowIcon = useMemo(() => createNavArrowIcon(heading), [heading]);

  return (
    <div className="relative h-[calc(100vh-8rem)] w-full">
      {!navMode && (
        <RoutePlanner setRoute={setRoute} currentLocation={currentLocation} biasCenter={currentLocation} />
      )}

      <button
        onClick={() => setWomenSafetyMode(!womenSafetyMode)}
        className={`absolute top-4 left-4 z-[9999] px-4 py-3 rounded-xl font-bold shadow-lg backdrop-blur-sm transition-colors duration-150 ${
          womenSafetyMode
            ? "bg-pink-600/70 hover:bg-pink-600 active:bg-pink-700 text-white"
            : "bg-white/70 hover:bg-white active:bg-slate-100 text-black"
        }`}
      >
        👩 Women Safety {womenSafetyMode ? "ON" : "OFF"}
      </button>

      <div className="absolute top-4 right-4 z-[9999] flex gap-2">
        <button
          onClick={() => setNavMode((prev) => !prev)}
          className={`px-4 py-3 rounded-xl font-bold flex items-center gap-2 shadow-lg backdrop-blur-sm transition-colors duration-150 ${
            navMode
              ? "bg-red-600/70 hover:bg-red-600 active:bg-red-700 text-white"
              : "bg-blue-600/70 hover:bg-blue-600 active:bg-blue-700 text-white"
          }`}
        >
          <Navigation className="w-4 h-4" />
          {navMode ? "Exit Navigation" : "Start Navigation"}
        </button>

        {navMode && (
          <button
            onClick={() => setVoiceMuted((m) => !m)}
            className="px-3 py-3 rounded-xl font-bold bg-slate-800/70 hover:bg-slate-800 active:bg-slate-900 text-white shadow-lg backdrop-blur-sm transition-colors duration-150"
          >
            {voiceMuted ? "🔇" : "🔊"}
          </button>
        )}
      </div>

      {womenSafetyMode && (
        <div className="absolute top-20 right-4 z-[9999] bg-pink-600/80 hover:bg-pink-600 backdrop-blur-sm text-white px-4 py-3 rounded-xl shadow-lg transition-colors duration-150">
          <div className="font-bold">
            {scoreStatus === "loading" && "Calculating safety score..."}
            {scoreStatus === "done" && routeSafetyScore !== null &&
              `Safety Score : ${routeSafetyScore}/100`}
            {scoreStatus === "idle" && "Plan a route to see safety score"}
          </div>
        </div>
      )}

      {navMode && routeSteps.length > 0 && currentStepIndex < routeSteps.length && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-[9999] bg-blue-600/85 backdrop-blur-sm text-white px-5 py-3 rounded-xl shadow-lg flex items-center gap-2">
          <Navigation className="w-5 h-5" />
          <span>{maneuverText(routeSteps[currentStepIndex])}</span>
        </div>
      )}

      {liveAlert && (
        <div
          className="absolute top-36 left-1/2 -translate-x-1/2 z-[9998] text-white px-5 py-3 rounded-xl shadow-lg flex items-center gap-2"
          style={{ background: getHazardConfig(liveAlert.type).color }}
        >
          <AlertTriangle className="w-5 h-5" />
          <span>
            {getHazardConfig(liveAlert.type).emoji} {getHazardConfig(liveAlert.type).label} ahead — {liveAlert.distance}m
          </span>
        </div>
      )}

      {navMode && upcomingHazards.length > 1 && (
        <div className="absolute top-52 left-1/2 -translate-x-1/2 z-[9997] bg-slate-900/90 text-white px-4 py-2 rounded-lg shadow-lg text-sm">
          +{upcomingHazards.length - 1} more hazard(s) ahead on this route
        </div>
      )}

      {!navMode && (
        <div className="absolute bottom-6 left-4 z-[1000] max-h-[40vh] overflow-y-auto">
          <div className="bg-slate-900/95 rounded-xl p-4 w-64 shadow-lg">
            <h3 className="text-white mb-3 flex gap-2">
              <AlertTriangle className="w-4 h-4 text-yellow-500" />
              Nearby Hazards
            </h3>

            {alerts.length ? (
              alerts.map((a: any) => {
                const cfg = getHazardConfig(a.type);
                return (
                  <div key={a.id} className="flex justify-between p-2 text-sm">
                    <span style={{ color: cfg.color }}>
                      {cfg.emoji} {cfg.label}
                    </span>
                    <span className="text-yellow-400">{a.distance}m</span>
                  </div>
                );
              })
            ) : (
              <p className="text-slate-500 text-sm">No hazards near route</p>
            )}
          </div>
        </div>
      )}

      <div className="h-full w-full rounded-2xl overflow-hidden relative">
        <MapContainer
          center={[26.9124, 75.7873]}
          zoom={13}
          style={{ height: "100%", width: "100%" }}
        >
          <TileLayer
            url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          />

          <ResizeMap />

          {/* Only run the viewport-based fetch while browsing without a
              route — once a route exists, getPOIsForRoute (above) is the
              single source of truth for POIs, so we don't run two
              concurrent consumers against the same rate-limited server. */}
          {!route && (
            <LoadSafetyData
              setPoliceStations={setPoliceStations}
              setHospitals={setHospitals}
              setStreetLights={setStreetLights}
              setCrowdPOIs={setCrowdPOIs}
            />
          )}

          <FitRoute routePath={routePath} navMode={navMode} />

          <FollowDriver position={driverPosition} navMode={navMode} />

          {route && (
            <>
              <Marker position={[route.start.lat, route.start.lng]} icon={startIcon}>
                <Popup>Start</Popup>
              </Marker>

              <Marker position={[route.end.lat, route.end.lng]} icon={endIcon}>
                <Popup>Destination</Popup>
              </Marker>

              <Polyline
                positions={
                  routePath.length ? routePath : (fallbackCoords as [number, number][])
                }
                color={womenSafetyMode ? "#ec4899" : "blue"}
                weight={5}
              />
            </>
          )}

          {hazards.map((h: any) => {
            const cfg = getHazardConfig(h.type);
            return (
              <Marker key={h.id} position={[h.lat, h.lng]} icon={getHazardIcon(h.type)}>
                <Popup>
                  {cfg.emoji} {cfg.label}
                  <br />
                  Severity: {h.severity}
                </Popup>
              </Marker>
            );
          })}

          {/* Women Safety Layers — only show as emoji markers when mode is ON.
              When a route is active, these come from routePOIs (the same
              fetch that powers the safety score) so markers and score can
              never disagree. When just browsing (no route), fall back to
              the viewport-based state from LoadSafetyData. */}
          {womenSafetyMode && (
            <>
              {(route ? routePOIs.police : policeStations).map((p: any) => (
                <Marker key={`police-${p.id}`} position={[p.lat, p.lng]} icon={policeIcon}>
                  <Popup>🚓 {p.name || "Police Station"}</Popup>
                </Marker>
              ))}

              {(route ? routePOIs.hospitals : hospitals).map((h: any) => (
                <Marker key={`hospital-${h.id}`} position={[h.lat, h.lng]} icon={hospitalIcon}>
                  <Popup>🏥 {h.name || "Hospital"}</Popup>
                </Marker>
              ))}

              {(route ? routePOIs.lights : streetLights).map((l: any) => (
                <Marker key={`light-${l.id}`} position={[l.lat, l.lng]} icon={lightIcon}>
                  <Popup>💡 Street Light</Popup>
                </Marker>
              ))}

              {(route ? routePOIs.crowd : crowdPOIs).map((c: any) => (
                <Marker key={`crowd-${c.id}`} position={[c.lat, c.lng]} icon={shopIcon}>
                  <Popup>🛍️ {c.name || "Shop / Public Place"}</Popup>
                </Marker>
              ))}
            </>
          )}

          {!route && currentLocation && (
            <Marker position={[currentLocation.lat, currentLocation.lng]} icon={navArrowIcon}>
              <Popup>You are here</Popup>
            </Marker>
          )}

          {driverPosition && (
            <Marker position={[driverPosition.lat, driverPosition.lng]} icon={navArrowIcon} />
          )}

          {!navMode && (
            <LocateButton
              onClick={() => {
                navigator.geolocation.getCurrentPosition((pos) => {
                  setDriverPosition({
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                  });
                });
              }}
            />
          )}
        </MapContainer>
      </div>
    </div>
  );
}