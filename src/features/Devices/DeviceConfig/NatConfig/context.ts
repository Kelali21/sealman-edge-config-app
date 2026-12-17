import { components } from "@/generated/edge-administration/types";
import { createContext } from "react";
import type { DeviceConfigChange } from "@/api/edgeConfig/deviceConfigState";
import type { NatSectionConfig } from "@/api/edgeConfig/deviceConfigState";

export interface NatConfigRulesContextType {
  /** The form: unsaved edits if any, otherwise the saved (desired) config. */
  natConfig?: components["schemas"]["NatConfig"];
  /** The saved (desired) config, to tell unsaved edits from saved values. */
  desiredNatConfig?: NatSectionConfig;
  /** Saved changes that are not applied on the device yet (yellow marks). */
  changes?: DeviceConfigChange[];
  smartEmsData?: components["schemas"]["SemsFirmwareStatus"],
  addNatRule: (rule: components["schemas"]["NatRule"]) => void;
  updateRule: ({index, rule}: {index: number, rule: components["schemas"]["NatRule"]}) => void
  deleteRule: (index: number) => void,
  postConfig: () => void,
  postError?: unknown,
  isLoading: boolean,
  postIsPending: boolean,
  deviceId: string,
}

export const DeviceNatConfigRulesContext = createContext({} as NatConfigRulesContextType)
