import { NavLink, Navigate, Route, Routes, useParams } from "react-router-dom";
import NetworkInterfaceTabs from "./NetworkInterfaceTabs";
import DeviceNatConfigProvided from "./NatConfig/DeviceNatConfigProvided";
import PortForwardingConfigProvider from "./PortForwardingConfig/provider";
import PortForwardingConfig from "./PortForwardingConfig/PortForwardingConfig";
import SavePortForwardingConfig from "./PortForwardingConfig/SavePortForwardingConfig";
import DeviceNtpConfig from "./NtpConfig/DeviceNtpConfig";
import SecurityInformation from "../DeviceInfo/Security/SecurityInformation";
import Firmware from "./Firmware";
import CommandHistory from "./CommandHistory";
import { ActivateConfigButton } from "./ActivateConfigButton";
import { DeviceConfigStateProvider } from "./state/DeviceConfigStateProvider";
import DeviceConfigStatusPanel, { DeviceConfigStateGate } from "./state/DeviceConfigStatusPanel";
import { useDeviceConfigState } from "./state/context";
import { deviceConfigMessages as msg } from "./state/deviceConfigMessages";
import type { DeviceConfigSectionName } from "@/api/edgeConfig/deviceConfigState";
import { isDevicePasswordEnabled } from "@/config/devicePassword";

const TABS: { title: string; path: string; section?: DeviceConfigSectionName }[] = [
  { title: "Network Interfaces", path: "network-interfaces", section: "lan" },
  // { title: "Firmware", path: "firmware" },
  { title: "NAT", path: "nat", section: "nat" },
  { title: "Port Forwarding", path: "port-forwarding", section: "port_forwarding" },
  { title: "NTP", path: "ntp", section: "ntp" },
  { title: "Security", path: "security" },
  { title: "Activity", path: "config-activity" },
];

export default function DeviceConfig() {
  const { deviceId = "" } = useParams<{ deviceId: string }>();

  return (
    <DeviceConfigStateProvider key={deviceId} deviceId={deviceId}>
      <DeviceConfigLayout deviceId={deviceId} />
    </DeviceConfigStateProvider>
  );
}

function DeviceConfigLayout({ deviceId }: { deviceId: string }) {
  const base = `/devices/${deviceId}/device-config`;
  const { config } = useDeviceConfigState();
  const changedSections = config?.changed_sections ?? [];
  const passwordEnabled = isDevicePasswordEnabled();

  return (
    <div className="rounded-lg border bg-background shadow-xs">
      <div className="flex items-start justify-between gap-4 border-b px-6 py-4">
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold leading-none tracking-tight">Device Configuration</h2>
          <p className="text-sm text-muted-foreground">
            Saved network changes take effect after activation and confirmation from the device.
          </p>
        </div>
        <div className="shrink-0">
          <ActivateConfigButton />
        </div>
      </div>

      {config && (
        <div className={`border-b px-6 ${config.state === "up_to_date" ? "py-2" : "py-4"}`}>
          <DeviceConfigStatusPanel />
        </div>
      )}

      <div className="flex items-start">
        <nav
          aria-label="Device configuration"
          className="flex w-52 shrink-0 flex-col gap-1 self-stretch border-r p-3 text-sm font-medium text-muted-foreground"
        >
          {TABS.filter((tab) => tab.path !== "security" || passwordEnabled).map((tab) => (
            <NavLink
              key={tab.path}
              to={`${base}/${tab.path}`}
              className={({ isActive }) =>
                `rounded-md px-3 py-2 transition-colors ${
                  tab.path === "config-activity" ? "mt-3 border-t border-border pt-4" : ""
                } ${isActive ? "bg-muted text-foreground shadow-sm" : "hover:bg-muted/60 hover:text-foreground"}`
              }
            >
              {tab.title}
              {tab.section && (changedSections.includes(tab.section) || (tab.section === "lan" && changedSections.includes("cellular"))) && (
                <span
                  role="img"
                  aria-label={msg.attention.tabHasChanges}
                  title={msg.attention.tabHasChanges}
                  data-testid={`tab-changes-${tab.section}`}
                  className="ml-2 inline-block h-2 w-2 rounded-full bg-yellow-400 align-middle"
                />
              )}
            </NavLink>
          ))}
        </nav>

        <div className="min-w-0 flex-1 space-y-6 p-6">
        <Routes>
          <Route index element={<Navigate to={`${base}/network-interfaces`} replace />} />
          <Route path="firmware" element={<Firmware />} />
          <Route path="config-activity" element={<CommandHistory />} />
          <Route path="command-history" element={<Navigate to={`${base}/config-activity`} replace />} />
          <Route path="security" element={<SecurityInformation />} />
          <Route
            path="network-interfaces"
            element={
              <div className="space-y-4">
                <DeviceConfigStateGate>
                  <NetworkInterfaceTabs />
                </DeviceConfigStateGate>
              </div>
            }
          />
          <Route
            path="nat"
            element={
              <DeviceConfigStateGate>
                <DeviceNatConfigProvided />
              </DeviceConfigStateGate>
            }
          />
          <Route
            path="port-forwarding"
            element={
              <DeviceConfigStateGate>
                <PortForwardingConfigProvider>
                  <PortForwardingConfig footer={<SavePortForwardingConfig deviceId={deviceId} />} />
                </PortForwardingConfigProvider>
              </DeviceConfigStateGate>
            }
          />
          <Route
            path="ntp"
            element={
              <DeviceConfigStateGate>
                <DeviceNtpConfig />
              </DeviceConfigStateGate>
            }
          />
          <Route path="*" element={<Navigate to={`${base}/network-interfaces`} replace />} />
        </Routes>
        </div>
      </div>
    </div>
  );
}
