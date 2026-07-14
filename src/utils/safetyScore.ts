import { getHazardConfig, getSeverityMultiplier } from "./hazardConfig";

function getDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
) {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function calculateSafetyScore(
  point: [number, number],
  policeStations: any[],
  hospitals: any[],
  streetLights: any[],
  crowdPOIs: any[],
  hazards: any[]
) {
  let score = 100;

  // Nearby Police
  const nearestPolice = policeStations.reduce(
    (min, p) => Math.min(min, getDistance(point[0], point[1], p.lat, p.lng)),
    Infinity
  );
  if (nearestPolice > 1000) score -= 20;
  else if (nearestPolice > 500) score -= 10;

  // Nearby Hospital
  const nearestHospital = hospitals.reduce(
    (min, h) => Math.min(min, getDistance(point[0], point[1], h.lat, h.lng)),
    Infinity
  );
  if (nearestHospital > 1500) score -= 10;

  // Street Lights
  const nearbyLights = streetLights.filter(
    (l) => getDistance(point[0], point[1], l.lat, l.lng) < 100
  ).length;
  score += Math.min(nearbyLights * 2, 20);

  // Crowd Density
  const nearbyCrowd = crowdPOIs.filter(
    (p) => getDistance(point[0], point[1], p.lat, p.lng) < 150
  ).length;
  score += Math.min(nearbyCrowd, 15);

  // Hazards — now type + severity aware instead of flat -10
  const nearbyHazards = hazards.filter(
    (h) => getDistance(point[0], point[1], h.lat, h.lng) < 150
  );

  const hazardPenalty = nearbyHazards.reduce((sum, h) => {
    const cfg = getHazardConfig(h.type);
    const mult = getSeverityMultiplier(h.severity);
    return sum + cfg.weight * mult;
  }, 0);

  score -= hazardPenalty;

  if (score > 100) score = 100;
  if (score < 0) score = 0;

  return Math.round(score);
}