import { createContext, useContext } from "react";
import type {
  DeviceConfigActivateResponse,
  DeviceConfigSectionName,
  DeviceConfigState,
  LanInterfaceName,
} from "@/api/edgeConfig/deviceConfigState";
import { ALL_LAN_INTERFACES } from "@/api/edgeConfig/deviceConfigState";
import type { SectionForms } from "./sectionForms";

export interface ActivateOptions {
  applyNow?: boolean;
}

export interface DeviceConfigStateContextValue {
  deviceId: string;
  /** Latest state from the server. Never derived or guessed on the client. */
  config?: DeviceConfigState;
  /** First load in flight (no state yet). */
  isLoading: boolean;
  /** First load failed (no state to show). */
  error: unknown;
  refetch: () => void;
  /** A refetch failed but an older state is still displayed. */
  hasConnectionProblem: boolean;

  isOffline: boolean;
  cmdProxyConnected: boolean;

  activate: (options?: ActivateOptions) => Promise<DeviceConfigActivateResponse | undefined>;
  isActivating: boolean;
  applyNow: () => Promise<DeviceConfigState | undefined>;
  isApplyingNow: boolean;
  /** Replace the stored state with a mutation response (no refetch). */
  replaceState: (state: DeviceConfigState) => Promise<void>;

  /** Local edits of each tab that are not saved yet. Kept here so they survive switching tabs. */
  getDraft: <S extends DeviceConfigSectionName>(section: S) => SectionForms[S] | undefined;
  setDraft: <S extends DeviceConfigSectionName>(section: S, update: (current: SectionForms[S]) => SectionForms[S]) => void;
  clearDraft: (section: DeviceConfigSectionName) => void;
  isDirty: (section: DeviceConfigSectionName) => boolean;
  hasUnsavedEdits: boolean;
}

export const DeviceConfigStateContext = createContext<DeviceConfigStateContextValue | undefined>(undefined);

export function useDeviceConfigState(): DeviceConfigStateContextValue {
  const ctx = useContext(DeviceConfigStateContext);
  if (!ctx) throw new Error("useDeviceConfigState must be used within DeviceConfigStateProvider");
  return ctx;
}

/** The LAN interfaces the device has (an EG800 has no LAN3). All of them outside of a loaded device config. */
export function useLanInterfaces(): readonly LanInterfaceName[] {
  return useContext(DeviceConfigStateContext)?.config?.lan_interfaces ?? ALL_LAN_INTERFACES;
}
