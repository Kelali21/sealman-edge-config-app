import { NavLink, Navigate, Route, Routes, useParams } from "react-router-dom";
import VpnPage from "./VpnPage";
import SettingsPlaceholder from "@/pages/settings/SettingsPlaceholder";
import { usePermissions } from "@/features/authorization/permissions/use-permissions";
import { PERMISSION_KEYS } from "@/features/authorization/permissions/permission-keys";
import { NoPermissionsPanel } from "@/features/authorization/permissions/NoPermissionsPanel";
import { LoadingState } from "@/components/ui/page-state";

const TABS = [
  { title: "VPN", path: "vpn" },
  { title: "WebVNC", path: "web-vnc" },
  { title: "WebFTP", path: "web-ftp" },
  { title: "Connect Device", path: "connect-device" },
];

export default function RemoteAccess() {
  const { deviceId = "" } = useParams<{ deviceId: string }>();
  const base = `/devices/${deviceId}/remote-access`;
  const { hasPermission, noPermissionsMessage, isLoading } = usePermissions({
    deviceId,
    permissionKey: PERMISSION_KEYS.DEVICE_VPN_CONNECT,
  });

  return (
    <div className="rounded-lg border bg-background shadow-xs">
      <div className="space-y-1.5 border-b px-6 py-4">
        <h2 className="text-lg font-semibold leading-none tracking-tight">Remote Access</h2>
        <p className="text-sm text-muted-foreground">Reach this device and the assets behind it from your workstation.</p>
      </div>

      <div className="flex flex-col md:flex-row md:items-start">
        <nav
          aria-label="Remote access"
          className="flex w-full shrink-0 flex-row gap-1 overflow-x-auto border-b p-3 text-sm font-medium text-muted-foreground md:w-52 md:flex-col md:self-stretch md:border-b-0 md:border-r"
        >
          {TABS.map((tab) => (
            <NavLink
              key={tab.path}
              to={`${base}/${tab.path}`}
              className={({ isActive }) =>
                `shrink-0 whitespace-nowrap rounded-md px-3 py-2 transition-colors ${
                  isActive ? "bg-muted text-foreground shadow-sm" : "hover:bg-muted/60 hover:text-foreground"
                }`
              }
            >
              {tab.title}
            </NavLink>
          ))}
        </nav>

        <div className="min-w-0 flex-1 space-y-6 p-4 sm:p-6">
          <Routes>
            <Route index element={<Navigate to={`${base}/vpn`} replace />} />
            <Route
              path="vpn"
              element={
                isLoading ? <LoadingState label="Loading VPN access..." />
                  : !hasPermission ? <NoPermissionsPanel>{noPermissionsMessage}</NoPermissionsPanel>
                    : <VpnPage deviceId={deviceId} />
              }
            />
            <Route path="web-vnc" element={<SettingsPlaceholder title="WebVNC" description="Remote desktop access to the device in your browser." />} />
            <Route path="web-ftp" element={<SettingsPlaceholder title="WebFTP" description="Browse and transfer files on the device in your browser." />} />
            <Route
              path="connect-device"
              element={<SettingsPlaceholder title="Connect Device" description="Connect directly to the device from your workstation." />}
            />
            <Route path="*" element={<Navigate to={`${base}/vpn`} replace />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}
