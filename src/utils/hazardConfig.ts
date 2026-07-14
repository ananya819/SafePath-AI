export type HazardType =
  | "pothole"
  | "lighting"
  | "accident"
  | "water"
  | "debris"
  | "other";

export type Severity = "Low" | "Medium" | "High";

interface HazardTypeConfig {
  label: string;
  color: string;
  emoji: string;
  weight: number;
}

export const HAZARD_TYPES: Record<HazardType, HazardTypeConfig> = {
  pothole:  { label: "Pothole",             color: "#f59e0b", emoji: "🕳️", weight: 6 },
  accident: { label: "Accident-Prone Area", color: "#dc2626", emoji: "💥", weight: 12 },
  lighting: { label: "Poor Lighting",       color: "#eab308", emoji: "💡", weight: 8 },
  water:    { label: "Water Logging",       color: "#0ea5e9", emoji: "💧", weight: 5 },
  debris:   { label: "Debris on Road",      color: "#78716c", emoji: "🪨", weight: 4 },
  other:    { label: "Other Hazard",        color: "#a855f7", emoji: "⚠️", weight: 5 },
};

export const SEVERITY_MULTIPLIER: Record<Severity, number> = {
  Low: 0.6,
  Medium: 1,
  High: 1.6,
};

export function getHazardConfig(type: string): HazardTypeConfig {
  return HAZARD_TYPES[type as HazardType] || HAZARD_TYPES.other;
}

export function getSeverityMultiplier(severity: string): number {
  return SEVERITY_MULTIPLIER[severity as Severity] ?? 1;
}