import "leaflet/dist/leaflet.css";
import L from "leaflet";

import { useMemo, useEffect, useState } from "react";

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
  Polyline
} from "react-leaflet";

import {
  Navigation,
  Layers,
  AlertTriangle
} from "lucide-react";

import RoutePlanner from "./RoutePlanner";
import { MOCK_HAZARDS } from "../lib/mock-data";

/* -----------------------------
   CUSTOM SVG MARKER ICONS
------------------------------*/
function createPinIcon(color: string) {
  return L.divIcon({
    className: "custom-pin-icon",
    html: `
      <svg width="25" height="41" viewBox="0 0 25 41" xmlns="http://www.w3.org/2000/svg">
        <path d="M12.5 0C5.6 0 0 5.6 0 12.5c0 9.4 12.5 28.5 12.5 28.5s12.5-19.1 12.5-28.5C25 5.6 19.4 0 12.5 0z" fill="${color}"/>
        <circle cx="12.5" cy="13" r="5.5" fill="white"/>
      </svg>
    `,
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [0, -34],
  });
}

const startIcon = createPinIcon("#2563eb");
const endIcon = createPinIcon("#dc2626");

/* -----------------------------
   Haversine Distance
------------------------------*/
function getDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const toRad = (deg) => (deg * Math.PI) / 180;

  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);

  const Δφ = toRad(lat2 - lat1);
  const Δλ = toRad(lon2 - lon1);

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) *
    Math.sin(Δλ / 2) * Math.sin(Δλ / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/* -----------------------------
   Locate Button
------------------------------*/
function LocateButton() {
  const map = useMap();

  const locate = () => {
    navigator.geolocation.getCurrentPosition((pos) => {
      map.flyTo([pos.coords.latitude, pos.coords.longitude], 15);
    });
  };

  return (
    <button
      onClick={locate}
      className="absolute bottom-24 right-6 z-[9999] bg-green-600 px-4 py-3 rounded-xl text-white"
    >
      Locate Me
    </button>
  );
}

/* -----------------------------
   Auto Fit Route
------------------------------*/
function FitRoute({ routePath }) {
  const map = useMap();

  useEffect(() => {
    if (!routePath || routePath.length === 0) return;

    map.fitBounds(routePath, {
      padding: [80, 80]
    });
  }, [routePath, map]);

  return null;
}

/* -----------------------------
   Resize Fix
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

export default function MapView() {

  const [route, setRoute] = useState(null);
  const [routePath, setRoutePath] = useState([]);
  const [alerts, setAlerts] = useState([]);

  /* ✅ NEW: hazard markers on route */
  const [routeHazardMarkers, setRouteHazardMarkers] = useState([]);

  const fallbackCoords = useMemo(() => {
    if (!route) return [];
    return [
      [route.start.lat, route.start.lng],
      [route.end.lat, route.end.lng]
    ];
  }, [route]);

  /* -----------------------------
     FETCH ROUTE
  ------------------------------*/
  useEffect(() => {

    async function fetchRoute() {

      if (!route) return;

      try {

        const res = await fetch(
          `https://router.project-osrm.org/route/v1/driving/` +
          `${route.start.lng},${route.start.lat};${route.end.lng},${route.end.lat}?overview=full&geometries=geojson`
        );

        const data = await res.json();

        if (!data.routes?.length) return;

        const coords = data.routes[0].geometry.coordinates;

        setRoutePath(coords.map(c => [c[1], c[0]]));

      } catch (err) {
        console.error(err);
      }

    }

    fetchRoute();

  }, [route]);

  /* -----------------------------
     PANEL ALERTS (existing)
  ------------------------------*/
  useEffect(() => {

    if (!routePath.length) return;

    const found = [];

    for (let hazard of MOCK_HAZARDS) {

      for (let point of routePath) {

        const dist = getDistance(
          point[0],
          point[1],
          hazard.lat,
          hazard.lng
        );

        if (dist < 500) {
          found.push({
            id: hazard.id,
            type: hazard.type,
            distance: Math.round(dist)
          });
          break;
        }
      }
    }

    setAlerts(found);

  }, [routePath]);

  /* -----------------------------
     ✅ STEP 1: ROUTE HAZARD MARKERS
  ------------------------------*/
  useEffect(() => {

    if (!routePath.length) return;

    const markers = [];

    for (let hazard of MOCK_HAZARDS) {

      let closestPoint = null;
      let minDist = Infinity;

      for (let point of routePath) {

        const dist = getDistance(
          point[0],
          point[1],
          hazard.lat,
          hazard.lng
        );

        if (dist < minDist) {
          minDist = dist;
          closestPoint = point;
        }
      }

      if (minDist < 200 && closestPoint) {
        markers.push({
          id: hazard.id,
          type: hazard.type,
          distance: Math.round(minDist),
          position: closestPoint
        });
      }
    }

    setRouteHazardMarkers(markers);

  }, [routePath]);

  return (
    <div className="relative h-[calc(100vh-8rem)] w-full">

      <RoutePlanner setRoute={setRoute} />

      {/* PANEL */}
      <div className="absolute top-24 left-4 z-[1000]">
        <div className="bg-slate-900/95 rounded-xl p-4 w-64">

          <h3 className="text-white mb-3 flex gap-2">
            <AlertTriangle className="w-4 h-4 text-yellow-500" />
            Nearby Hazards
          </h3>

          {alerts.length > 0 ? (
            alerts.map(a => (
              <div key={a.id} className="flex justify-between p-2 text-sm">
                <span className="text-red-400">⚠ {a.type}</span>
                <span className="text-yellow-400">{a.distance}m</span>
              </div>
            ))
          ) : (
            <p className="text-slate-500 text-sm">
              No hazards near route
            </p>
          )}

        </div>
      </div>

      {/* MAP */}
      <div className="h-full w-full rounded-2xl overflow-hidden relative">

        <MapContainer
          key="main-map"
          center={[26.9124, 75.7873]}
          zoom={13}
          style={{ height: "100%", width: "100%" }}
        >

          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

          <ResizeMap />
          <FitRoute routePath={routePath} />

          {route && (
            <>
              <Marker position={[route.start.lat, route.start.lng]} icon={startIcon}>
                <Popup>Start</Popup>
              </Marker>

              <Marker position={[route.end.lat, route.end.lng]} icon={endIcon}>
                <Popup>Destination</Popup>
              </Marker>

              <Polyline
                positions={routePath.length ? routePath : fallbackCoords}
                color="blue"
                weight={5}
              />
            </>
          )}

          {/* ✅ NEW: hazard markers on route */}
          {routeHazardMarkers.map(h => (
            <Marker key={h.id} position={h.position}>
              <Popup>
                ⚠ {h.type} ahead<br />
                {h.distance}m from route
              </Popup>
            </Marker>
          ))}

          <LocateButton />

        </MapContainer>

      </div>
    </div>
  );
}