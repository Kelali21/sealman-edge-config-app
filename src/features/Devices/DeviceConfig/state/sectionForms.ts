import type {
  CellularInterfaceConfig,
  CellularSectionConfig,
  DeviceConfigIface,
  DeviceConfigSectionConfigs,
  DeviceConfigSectionName,
  LanInterfaceName,
  LanSectionConfig,
  NatSectionConfig,
  NtpSectionConfig,
  PortForwardingSectionConfig,
} from "@/api/edgeConfig/deviceConfigState";
import { ALL_LAN_INTERFACES } from "@/api/edgeConfig/deviceConfigState";
import type { PortForwardingConfig } from "../PortForwardingConfig/types";

// What the tab forms edit locally. Differs from the API shapes where an input can be half filled (empty strings,
// a port that was cleared, a DHCP interface whose static fields are still remembered).

export interface LanFormIface {
  dhcp: boolean;
  ip?: string;
  subnet?: string;
  gw?: string;
  dns?: string;
}

/** Only the interfaces the device has. */
export type LanForm = { [name in LanInterfaceName]?: LanFormIface };

export interface SectionForms {
  lan: LanForm;
  nat: NatSectionConfig;
  port_forwarding: PortForwardingConfig;
  cellular: CellularInterfaceConfig;
  ntp: NtpSectionConfig;
}

export type SectionPayloads = DeviceConfigSectionConfigs;

const ifaceToForm = (iface: DeviceConfigIface): LanFormIface => ({ ...iface });

const clean = (value: string | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

function ifaceToPayload(iface: LanFormIface): DeviceConfigIface {
  if (iface.dhcp) return { dhcp: true };
  const payload: Extract<DeviceConfigIface, { dhcp: false }> = {
    dhcp: false,
    ip: clean(iface.ip) ?? "",
    subnet: clean(iface.subnet) ?? "",
  };
  const gw = clean(iface.gw);
  const dns = clean(iface.dns);
  if (gw) payload.gw = gw;
  if (dns) payload.dns = dns;
  return payload;
}

export function lanToForm(desired: LanSectionConfig): LanForm {
  const form: LanForm = {};
  for (const name of ALL_LAN_INTERFACES) {
    const iface = desired?.[name];
    if (iface) form[name] = ifaceToForm(iface);
  }
  return form;
}

export function lanToPayload(form: LanForm): LanSectionConfig {
  const payload: LanSectionConfig = {};
  for (const name of ALL_LAN_INTERFACES) {
    const iface = form[name];
    if (iface) payload[name] = ifaceToPayload(iface);
  }
  return payload;
}

export function natToForm(desired: NatSectionConfig): NatSectionConfig {
  const rules = (desired?.nat_rules ?? []).map((r) => ({ ...r }));
  return { nat_enabled: rules.length > 0, nat_rules: rules };
}

export function natToPayload(form: NatSectionConfig): NatSectionConfig {
  const rules = form.nat_rules ?? [];
  return { nat_enabled: rules.length > 0, nat_rules: rules };
}

export function portForwardingToForm(desired: PortForwardingSectionConfig): PortForwardingConfig {
  return { rules: (desired?.rules ?? []).map((r) => ({ ...r })) };
}

export function portForwardingToPayload(form: PortForwardingConfig): PortForwardingSectionConfig {
  return { rules: form.rules as PortForwardingSectionConfig["rules"] };
}

const toForm: { [S in DeviceConfigSectionName]: (desired: DeviceConfigSectionConfigs[S]) => SectionForms[S] } = {
  lan: lanToForm,
  nat: natToForm,
  port_forwarding: portForwardingToForm,
  cellular: (desired: CellularSectionConfig) => ({ ...desired.interface }),
  ntp: (desired: NtpSectionConfig) => ({ ...desired }),
};

const toPayload: { [S in DeviceConfigSectionName]: (form: SectionForms[S]) => SectionPayloads[S] } = {
  lan: lanToPayload,
  nat: natToPayload,
  port_forwarding: portForwardingToPayload,
  cellular: (form) => ({ cellular: true, interface: { ...form } }),
  ntp: (form) => ({ ...form }),
};

export function desiredToForm<S extends DeviceConfigSectionName>(section: S, desired: DeviceConfigSectionConfigs[S]): SectionForms[S] {
  return (toForm[section] as (d: DeviceConfigSectionConfigs[S]) => SectionForms[S])(desired);
}

export function formToPayload<S extends DeviceConfigSectionName>(section: S, form: SectionForms[S]): SectionPayloads[S] {
  return (toPayload[section] as (f: SectionForms[S]) => SectionPayloads[S])(form);
}

/** True when the form would save something different from what is stored as desired. */
export function isFormDifferentFromDesired<S extends DeviceConfigSectionName>(
  section: S,
  form: SectionForms[S],
  desired: DeviceConfigSectionConfigs[S],
): boolean {
  return JSON.stringify(formToPayload(section, form)) !== JSON.stringify(formToPayload(section, desiredToForm(section, desired)));
}
