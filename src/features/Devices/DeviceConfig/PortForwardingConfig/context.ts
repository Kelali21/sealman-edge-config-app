import { createContext } from "react";
import type { DeviceConfigChange } from "@/api/edgeConfig/deviceConfigState";
import { PortForwardingConfig, PortForwardingRule } from "./types";


export interface PortForwardingContextValue {
  /** The form: unsaved edits if any, otherwise the saved (desired) config. */
  config?: PortForwardingConfig;
  /** The saved (desired) config, to tell unsaved edits from saved values. */
  desiredConfig?: PortForwardingConfig;
  /** Saved changes that are not applied on the device yet (yellow marks). */
  changes: DeviceConfigChange[];
  addRule: (rule: PortForwardingRule) => void;
  updateRule: (index: number, rule: PortForwardingRule) => void;
  deleteRule: (index: number) => void;
  /** Stores the form as the desired config. */
  save: () => void;
  isSaving: boolean;
  saveError?: unknown;
}

export const PortForwardingContext =
  createContext<PortForwardingContextValue | undefined>(undefined);
