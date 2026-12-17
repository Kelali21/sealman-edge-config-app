import type { DeviceConfigState } from "@/api/edgeConfig/deviceConfigState";

/** Strips the extra fields the save/activate endpoints return next to the state (saved_section, apply_now_*). */
export function toState(response: DeviceConfigState): DeviceConfigState {
  const state: Record<string, unknown> = { ...response };
  delete state.saved_section;
  delete state.apply_now_triggered;
  delete state.apply_now_error;
  delete state.replaced_waiting;
  return state as unknown as DeviceConfigState;
}

export function backendMessage(error: unknown): string | undefined {
  const data = (error as { response?: { data?: { message?: unknown } } })?.response?.data;
  return typeof data?.message === "string" && data.message !== "" ? data.message : undefined;
}

export function errorText(error: unknown): string {
  return backendMessage(error) ?? (error instanceof Error ? error.message : "Unknown error");
}
