export const WARN_THRESHOLD = 75;
export const CRITICAL_THRESHOLD = 90;

export function getUsageLevel(percent: number): "ok" | "warn" | "critical" {
  if (percent >= CRITICAL_THRESHOLD) return "critical";
  if (percent >= WARN_THRESHOLD) return "warn";
  return "ok";
}
