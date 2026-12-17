import type {
  DeviceConfigApply,
  DeviceConfigChange,
  DeviceConfigSectionName,
  DeviceConfigState,
  DeviceConfigStatus,
} from "@/api/edgeConfig/deviceConfigState";

export const baseSections = (): DeviceConfigState["sections"] => ({
  lan: {
    desired: { lan1: { dhcp: false, ip: "192.168.2.1", subnet: "24" }, lan2: { dhcp: false, ip: "10.0.0.2", subnet: "24" }, lan3: { dhcp: true } },
    current: { lan1: { dhcp: false, ip: "192.168.2.1", subnet: "24" }, lan2: { dhcp: false, ip: "10.0.0.2", subnet: "24" }, lan3: { dhcp: true } },
    changed: false,
    changes: [],
  },
  nat: { desired: { nat_enabled: false, nat_rules: [] }, current: { nat_enabled: false, nat_rules: [] }, changed: false, changes: [] },
  port_forwarding: {
    desired: { rules: [{ name: "web", interface: "lan1", protocol: "tcp", srcPort: 80, destAddr: "192.168.1.10", destPort: 8080 }] },
    current: { rules: [{ name: "web", interface: "lan1", protocol: "tcp", srcPort: 80, destAddr: "192.168.1.10", destPort: 8080 }] },
    changed: false,
    changes: [],
  },
  cellular: {
    desired: { cellular: false, interface: { apn: "", pin: "", access_number: "", auth_method: "", username: "", password: "", state: "off" } },
    current: { cellular: false, interface: { apn: "", pin: "", access_number: "", auth_method: "", username: "", password: "", state: "off" } },
    changed: false,
    changes: [],
  },
  ntp: {
    desired: { ntp_server: "", fallback_servers: "0.de.pool.ntp.org 1.de.pool.ntp.org" },
    current: { ntp_server: "", fallback_servers: "0.de.pool.ntp.org 1.de.pool.ntp.org" },
    changed: false,
    changes: [],
  },
});

export const baseApply = (): DeviceConfigApply => ({
  status: "idle",
  phase: null,
  command_status: null,
  trigger_requested: false,
  requested_at: null,
  written_at: null,
  last_seen_at: null,
  poll_interval_seconds: 3600,
  next_poll_at: null,
  has_newer_changes: false,
  last_attempt: null,
});

/** A DeviceConfigState for tests. `changedSections` marks the sections (and fills `changes`) as unapplied. */
export function makeState(
  state: DeviceConfigStatus = "up_to_date",
  overrides: Partial<DeviceConfigState> = {},
  changes: Partial<Record<DeviceConfigSectionName, DeviceConfigChange[]>> = {},
): DeviceConfigState {
  const sections = baseSections();
  const changedSections = Object.keys(changes) as DeviceConfigSectionName[];
  for (const name of changedSections) {
    sections[name].changed = true;
    sections[name].changes = changes[name] ?? [];
  }
  return {
    device: "dev-1",
    state,
    has_unapplied_changes: changedSections.length > 0,
    changed_sections: changedSections,
    sections,
    lan_interfaces: ["lan1", "lan2", "lan3"],
    apply: baseApply(),
    ...overrides,
  };
}

export const change = (partial: Partial<DeviceConfigChange> & Pick<DeviceConfigChange, "path" | "change">): DeviceConfigChange => ({
  field: null,
  row_index: null,
  row_key: null,
  old: null,
  new: null,
  ...partial,
});
