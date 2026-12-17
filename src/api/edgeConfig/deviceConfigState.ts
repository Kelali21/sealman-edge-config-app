import { isAxiosError } from "axios";

// Types for the desired/current device config flow: /{device}/smartems/config/*.
// Hand written because the generated OpenAPI types do not contain these endpoints yet.

export type DeviceConfigSectionName = "lan" | "nat" | "port_forwarding" | "cellular" | "ntp";

export const DEVICE_CONFIG_SECTIONS: readonly DeviceConfigSectionName[] = ["lan", "nat", "port_forwarding", "cellular", "ntp"];

export type LanInterfaceName = "lan1" | "lan2" | "lan3";

export const ALL_LAN_INTERFACES: readonly LanInterfaceName[] = ["lan1", "lan2", "lan3"];

export type DeviceConfigStatus = "up_to_date" | "unapplied_changes" | "applying" | "failed";

export type DeviceConfigIface =
  | { dhcp: true }
  | { dhcp: false; ip: string; subnet: string; gw?: string; dns?: string };

export type LanSectionConfig = { [name in LanInterfaceName]?: DeviceConfigIface };

export type NatMode = "both" | "dnat" | "snat";

export interface NatRuleConfig {
  name: string;
  extIp: string;
  intIp: string;
  /** extIp is added as an address on this interface. */
  fromInterface: LanInterfaceName;
  /** The machine with intIp is behind this interface. */
  toInterface: LanInterfaceName;
  mode: NatMode;
}

export interface NatSectionConfig {
  nat_enabled: boolean;
  nat_rules: NatRuleConfig[];
}

export type PortForwardingProtocol = "tcp" | "udp" | "both";

export interface PortForwardingRuleConfig {
  name: string;
  interface: LanInterfaceName;
  protocol: PortForwardingProtocol;
  srcPort: number;
  destAddr: string;
  destPort: number;
}

export interface PortForwardingSectionConfig {
  rules: PortForwardingRuleConfig[];
}

export interface CellularInterfaceConfig {
  apn: string;
  pin: string;
  access_number: string;
  auth_method: string;
  username: string;
  password: string;
  state: string;
}

export interface CellularSectionConfig {
  cellular: boolean;
  interface: CellularInterfaceConfig;
}

export interface NtpSectionConfig {
  /** Empty: the device uses its default time source. */
  ntp_server: string;
  /** Space separated host names or IPv4 addresses. */
  fallback_servers: string;
}

export interface DeviceConfigSectionConfigs {
  lan: LanSectionConfig;
  nat: NatSectionConfig;
  port_forwarding: PortForwardingSectionConfig;
  cellular: CellularSectionConfig;
  ntp: NtpSectionConfig;
}

export interface DeviceConfigChange {
  /** e.g. "rules.0.srcPort", "lan2.ip", "nat_enabled" */
  path: string;
  change: "modified" | "added" | "removed";
  /** Name of the input that changed. */
  field: string | null;
  /** Index in the DESIRED list; null for removed rows. */
  row_index: number | null;
  /** Identity (name) of the rule; also set for removed rows. */
  row_key: string | null;
  /** Value currently on the device (null if added). */
  old: unknown;
  /** Desired value (null if removed). */
  new: unknown;
}

export interface DeviceConfigSectionState<S extends DeviceConfigSectionName = DeviceConfigSectionName> {
  desired: DeviceConfigSectionConfigs[S];
  current: DeviceConfigSectionConfigs[S];
  changed: boolean;
  changes: DeviceConfigChange[];
}

export interface DeviceConfigLastAttempt {
  status: "success" | "failed";
  /** write = could not write to SEMS (nothing activated); device = device failed to apply. */
  phase: "write" | "device" | null;
  error: string | null;
  command_status: string | null;
  rolled_back: boolean | null;
  rollback_error: string | null;
  requested_at: string | null;
  finished_at: string | null;
}

export interface DeviceConfigApply {
  status: "idle" | "applying" | "failed";
  phase: "waiting" | "applying" | null;
  command_status: string | null;
  trigger_requested: boolean;
  requested_at: string | null;
  written_at: string | null;
  /** Last time the device contacted SEMS; only while applying, null if SEMS can't be reached. */
  last_seen_at: string | null;
  /** How often the device contacts SEMS. */
  poll_interval_seconds: number;
  /** Fixed estimated device poll deadline for this activation, retained when a waiting activation is replaced. */
  next_poll_at: string | null;
  has_newer_changes: boolean;
  last_attempt: DeviceConfigLastAttempt | null;
}

export interface DeviceConfigState {
  device: string;
  state: DeviceConfigStatus;
  has_unapplied_changes: boolean;
  changed_sections: DeviceConfigSectionName[];
  sections: { [S in DeviceConfigSectionName]: DeviceConfigSectionState<S> };
  /** LAN interfaces the device has (an EG800 has lan1 and lan2 only). */
  lan_interfaces: LanInterfaceName[];
  apply: DeviceConfigApply;
}

export type DeviceConfigSaveResponse = DeviceConfigState & { saved_section: DeviceConfigSectionName };

export type DeviceConfigActivateResponse = DeviceConfigState & {
  apply_now_triggered: boolean;
  apply_now_error: string | null;
  replaced_waiting: boolean;
};

export interface DeviceConfigValidationError {
  location?: string;
  message: string;
}

/** Schema validation errors (HTTP 400 `{ message, errors: [{ location, message }] }`) of a failed save. */
export function getValidationErrors(error: unknown): DeviceConfigValidationError[] {
  if (!isAxiosError(error)) return [];
  const errors = (error.response?.data as { errors?: unknown } | undefined)?.errors;
  if (!Array.isArray(errors)) return [];
  return errors.filter(
    (e): e is DeviceConfigValidationError => !!e && typeof e === "object" && typeof (e as { message?: unknown }).message === "string",
  );
}
