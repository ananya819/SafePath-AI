import L from "leaflet";

const OVERPASS_API = "https://overpass-api.de/api/interpreter";

async function overpassQuery(query: string) {
  const res = await fetch(OVERPASS_API, {
    method: "POST",
    body: query,
  });

  if (!res.ok) {
    throw new Error("Failed to fetch Overpass data");
  }

  return await res.json();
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
// Police Stations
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
// Hospitals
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
// Street Lights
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
// Crowd Density (POIs)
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