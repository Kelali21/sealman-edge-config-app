import type { components } from "@/generated/edge-administration/types";

export type HeaderState = "online" | "offline" | "partial" | "unknown";

/** The one definition of "online"/"offline" behind the status badge in the device header. */
export function overallState(status?: components["schemas"]["DeviceDetailConnectionStatus"]): HeaderState {
  if (!status) return "unknown";
  const states = [status.iotEdgeRuntime, status.iotHub, status.sems];
  if (states.every((s) => s === "Connected")) return "online";
  if (states.every((s) => s === "Disconnected")) return "offline";
  return "partial";
}
