import L from "leaflet";

// Multiple public Overpass mirrors — the free API is shared/rate-limited
// and occasionally returns CORS errors or 5xx during peak load. We try
// each mirror in order and fall back to the next one on failure.
const OVERPASS_MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
];

async function overpassQuery(query: string) {
  let lastError: Error | null = null;

  for (const endpoint of OVERPASS_MIRRORS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        body: query,
      });

      if (!res.ok) {
        throw new Error(`Overpass mirror failed: ${endpoint} (${res.status})`);
      }

      return await res.json();
    } catch (err) {
      lastError = err as Error;
      console.warn(`Overpass mirror failed, trying next:`, endpoint, err);
    }
  }

  throw lastError || new Error("All Overpass mirrors failed");
}

function mapElements(elements: any[]) {
  return elements.map((item) => ({
    id: item.id,
    lat: item.lat,
    lng: item.lon,
    name: item.tags?.name || "Unknown",
    tags: item.tags,
  }));
}

// -----------------------------
// Police Stations (viewport-based — used for visual markers)
// -----------------------------
export async function getPoliceStations(bounds: L.LatLngBounds) {
  const south = bounds.getSouth();
  const west = bounds.getWest();
  const north = bounds.getNorth();
  const east = bounds.getEast();

  const query = `
[out:json];
(
node["amenity"="police"](${south},${west},${north},${east});
way["amenity"="police"](${south},${west},${north},${east});
relation["amenity"="police"](${south},${west},${north},${east});
);
out center;
`;

  const data = await overpassQuery(query);

  return mapElements(
    data.elements.map((e: any) => ({
      ...e,
      lat: e.lat ?? e.center?.lat,
      lon: e.lon ?? e.center?.lon,
    }))
  );
}

// -----------------------------
// Hospitals (viewport-based — used for visual markers)
// -----------------------------
export async function getHospitals(bounds: L.LatLngBounds) {
  const south = bounds.getSouth();
  const west = bounds.getWest();
  const north = bounds.getNorth();
  const east = bounds.getEast();

  const query = `
[out:json];
(
node["amenity"="hospital"](${south},${west},${north},${east});
way["amenity"="hospital"](${south},${west},${north},${east});
relation["amenity"="hospital"](${south},${west},${north},${east});
);
out center;
`;

  const data = await overpassQuery(query);

  return mapElements(
    data.elements.map((e: any) => ({
      ...e,
      lat: e.lat ?? e.center?.lat,
      lon: e.lon ?? e.center?.lon,
    }))
  );
}

// -----------------------------
// Street Lights (viewport-based — used for visual markers)
// -----------------------------
export async function getStreetLights(bounds: L.LatLngBounds) {
  const south = bounds.getSouth();
  const west = bounds.getWest();
  const north = bounds.getNorth();
  const east = bounds.getEast();

  const query = `
[out:json];
(
node["highway"="street_lamp"](${south},${west},${north},${east});
);
out;
`;

  const data = await overpassQuery(query);

  return mapElements(data.elements);
}

// -----------------------------
// Crowd Density / POIs (viewport-based — used for visual markers)
// -----------------------------
export async function getCrowdPOIs(bounds: L.LatLngBounds) {
  const south = bounds.getSouth();
  const west = bounds.getWest();
  const north = bounds.getNorth();
  const east = bounds.getEast();

  const query = `
[out:json];
(
node["amenity"="restaurant"](${south},${west},${north},${east});
node["amenity"="cafe"](${south},${west},${north},${east});
node["shop"](${south},${west},${north},${east});
node["highway"="bus_stop"](${south},${west},${north},${east});
node["amenity"="college"](${south},${west},${north},${east});
node["amenity"="school"](${south},${west},${north},${east});
);
out;
`;

  const data = await overpassQuery(query);

  return mapElements(data.elements);
}

// =====================================================================
// Route-corridor fetch used for safety SCORING.
// Unlike the functions above (which query whatever the map viewport
// happens to show), this fetches POIs along the actual route path,
// chunked into segments so long routes don't blow past Overpass's
// bbox size / timeout limits and don't get diluted by irrelevant
// off-route data.
// =====================================================================

interface RoutePOIs {
  police: any[];
  hospitals: any[];
  lights: any[];
  crowd: any[];
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Break a route polyline into ~segmentSizeKm chunks so each Overpass
// query stays a reasonable bbox size.
function segmentRoute(
  routePath: [number, number][],
  segmentSizeKm = 25
): [number, number][][] {
  if (routePath.length < 2) return routePath.length ? [routePath] : [];

  const segments: [number, number][][] = [];
  let current: [number, number][] = [routePath[0]];
  let distAcc = 0;

  for (let i = 1; i < routePath.length; i++) {
    const [lat1, lon1] = routePath[i - 1];
    const [lat2, lon2] = routePath[i];
    distAcc += haversineMeters(lat1, lon1, lat2, lon2);
    current.push(routePath[i]);

    if (distAcc >= segmentSizeKm * 1000) {
      segments.push(current);
      current = [routePath[i]];
      distAcc = 0;
    }
  }
  if (current.length > 1) segments.push(current);
  return segments;
}

function boundsFromSegment(points: [number, number][], bufferMeters = 200) {
  const bounds = L.latLngBounds(points.map(([lat, lng]) => L.latLng(lat, lng)));
  const bufferDeg = bufferMeters / 111000; // rough meters -> degrees
  return bounds.pad(bufferDeg);
}

// One combined query per segment — police + hospitals + lights + crowd
// together, instead of 4 separate requests per segment.
async function getAllPOIsForBounds(bounds: L.LatLngBounds): Promise<RoutePOIs> {
  const south = bounds.getSouth();
  const west = bounds.getWest();
  const north = bounds.getNorth();
  const east = bounds.getEast();
  const bbox = `${south},${west},${north},${east}`;

  // NOTE: the old bare node["shop"](...) clause with no subtype filter
  // was the single biggest slowdown here — it pulls back EVERY shop node
  // in the bbox (could be hundreds in a dense area) on the public,
  // rate-limited Overpass instance. Scoped to specific useful subtypes
  // instead, which is both faster and more meaningful for crowd density.
  const query = `
[out:json][timeout:25];
(
  node["amenity"="police"](${bbox});
  way["amenity"="police"](${bbox});
  node["amenity"="hospital"](${bbox});
  way["amenity"="hospital"](${bbox});
  node["highway"="street_lamp"](${bbox});
  node["amenity"="restaurant"](${bbox});
  node["amenity"="cafe"](${bbox});
  node["shop"="mall"](${bbox});
  node["shop"="supermarket"](${bbox});
  node["shop"="convenience"](${bbox});
  node["highway"="bus_stop"](${bbox});
  node["amenity"="college"](${bbox});
  node["amenity"="school"](${bbox});
);
out center;
`;

  const data = await overpassQuery(query);

  const police: any[] = [];
  const hospitals: any[] = [];
  const lights: any[] = [];
  const crowd: any[] = [];

  for (const el of data.elements) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (lat == null || lng == null) continue;

    const item = { id: el.id, lat, lng, name: el.tags?.name || "Unknown", tags: el.tags };

    if (el.tags?.amenity === "police") police.push(item);
    else if (el.tags?.amenity === "hospital") hospitals.push(item);
    else if (el.tags?.highway === "street_lamp") lights.push(item);
    else crowd.push(item); // restaurant / cafe / shop / bus_stop / college / school
  }

  return { police, hospitals, lights, crowd };
}

function dedupeById(items: any[]) {
  const seen = new Set<number>();
  return items.filter((i) => {
    if (seen.has(i.id)) return false;
    seen.add(i.id);
    return true;
  });
}

// Simple in-memory cache so re-triggering scoring on the SAME route
// (tab switch, re-render, effect re-run) doesn't re-hit Overpass. Keyed
// on start point, end point, and point count as a cheap route fingerprint.
const routeCache = new Map<string, RoutePOIs>();

function routeCacheKey(routePath: [number, number][]) {
  const first = routePath[0];
  const last = routePath[routePath.length - 1];
  return `${first[0].toFixed(4)},${first[1].toFixed(4)}-${last[0].toFixed(4)},${last[1].toFixed(4)}-${routePath.length}`;
}

/**
 * Fetch every POI category needed for safety scoring, covering the
 * ENTIRE route (not just the current map viewport). Long routes are
 * chunked into ~25km segments and fetched in parallel; segment bboxes
 * overlap slightly at the edges so results are de-duplicated by id.
 * A failed segment is skipped rather than failing the whole route.
 * Results are cached per-route so repeated calls (tab switches,
 * re-renders) don't re-hit the rate-limited Overpass server.
 */
export async function getPOIsForRoute(
  routePath: [number, number][]
): Promise<RoutePOIs> {
  if (!routePath.length) {
    return { police: [], hospitals: [], lights: [], crowd: [] };
  }

  const cacheKey = routeCacheKey(routePath);
  const cached = routeCache.get(cacheKey);
  if (cached) return cached;

  const segments = segmentRoute(routePath, 25);
  if (!segments.length) {
    return { police: [], hospitals: [], lights: [], crowd: [] };
  }

  const results = await Promise.allSettled(
    segments.map((seg) => getAllPOIsForBounds(boundsFromSegment(seg)))
  );

  const police: any[] = [];
  const hospitals: any[] = [];
  const lights: any[] = [];
  const crowd: any[] = [];

  for (const r of results) {
    if (r.status === "fulfilled") {
      police.push(...r.value.police);
      hospitals.push(...r.value.hospitals);
      lights.push(...r.value.lights);
      crowd.push(...r.value.crowd);
    } else {
      console.error("Route segment POI fetch failed:", r.reason);
    }
  }

  const result: RoutePOIs = {
    police: dedupeById(police),
    hospitals: dedupeById(hospitals),
    lights: dedupeById(lights),
    crowd: dedupeById(crowd),
  };

  routeCache.set(cacheKey, result);
  return result;
}