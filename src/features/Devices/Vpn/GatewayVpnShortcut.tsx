import { Link2, Link2Off, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WaterLoader } from "@/components/ui/water-loader";
import { VpnStatusBadge, VpnStatusText } from "@/features/Devices/Network/smart_ems/components/vpn/VpnStatusBadge";
import { Tooltip } from "@/features/Devices/Network/components/tooltip";
import { useConnectEdgeDeviceToVpn } from "@/features/Devices/Network/smart_ems/hooks/useConnectEdgeDeviceToVpn";
import { useDisconnectFromVpn } from "@/features/Devices/Network/smart_ems/hooks/useDisconnectFromVpn";
import {
  useGetConnectionByDeviceId,
  useGetVpnContainerClientByName,
  useGetVpnContainerClientBySerialNumber,
  useIsUserAuthenticated,
} from "@/features/Devices/Network/smart_ems/services/smartems/hooks";
import { useVPNConnectionLock } from "@/features/Devices/Network/smart_ems/stores";
import { useClipboardCopy } from "@/features/Devices/Network/smart_ems/hooks/useClipboardCopy";
import { usePermissions } from "@/features/authorization/permissions/use-permissions";
import { PERMISSION_KEYS } from "@/features/authorization/permissions/permission-keys";

export function GatewayVpnShortcut({ deviceId, tableCells = false }: { deviceId: string; tableCells?: boolean }) {
  const vpnPermission = usePermissions({ deviceId, permissionKey: PERMISSION_KEYS.DEVICE_VPN_CONNECT });
  const serial = useGetVpnContainerClientBySerialNumber(deviceId);
  const name = useGetVpnContainerClientByName(deviceId);
  const container = serial.vpnContainerClient ?? name.vpnContainerClient;
  const status = useGetConnectionByDeviceId(container?.id);
  const auth = useIsUserAuthenticated();
  const locked = useVPNConnectionLock((state) => state.isConnectingOrDisconnecting);
  const { connectToVpn } = useConnectEdgeDeviceToVpn();
  const { disconnectFromVpn } = useDisconnectFromVpn();
  const { copy } = useClipboardCopy();

  const loading = auth.isLoading || serial.isLoading || name.isLoading || status.isLoading;
  const connection = container ? status.connection : undefined;
  const canConnect = auth.isAuthenticated && Boolean(container) && !status.isError && Boolean(status.data?.user?.vpnConnected);
  const unavailable = !auth.isAuthenticated || !container || status.isError || !status.data;
  const label = connection ? "Disconnect edge gateway from VPN" : "Connect edge gateway to VPN";

  const actionDisabled = !vpnPermission.hasPermission || loading || locked || !auth.isAuthenticated || (connection ? false : unavailable || !canConnect);
  const disabledReason = !auth.isAuthenticated
    ? "Log in to SMART EMS before changing the gateway connection."
    : !connection && !canConnect
      ? "Connect your user to the SMART EMS VPN first."
      : undefined;

  const statusCell = loading ? <VpnStatusBadge status="Checking VPN" />
    : connection ? <VpnStatusBadge status="Connected" connected />
      : unavailable ? <VpnStatusBadge status="VPN status unavailable" />
        : <VpnStatusBadge status="Not connected" />;
  const tableStatusCell = loading ? <VpnStatusText status="Checking VPN" />
    : connection ? <VpnStatusText status="Connected" connected />
      : unavailable ? <VpnStatusText status="VPN unavailable" />
        : <VpnStatusText status="Not connected" />;
  const virtualIpCell = connection?.device?.virtualIp ? (
    <div className="flex items-center gap-1.5">
      <code className="text-xs">{connection.device.virtualIp}</code>
      <Tooltip content="Copy virtual IP">
        <Button type="button" size="icon" variant="outline" className="h-7 w-7" aria-label="Copy gateway virtual IP" onClick={() => void copy(connection.device!.virtualIp, "Virtual IP copied")}>
          <Copy />
        </Button>
      </Tooltip>
    </div>
  ) : <span className="text-muted-foreground">—</span>;
  const action = (
    <Button type="button" size="sm" variant="outline" className="w-40 justify-center" disabled={actionDisabled} title={disabledReason} aria-label={actionDisabled ? (loading || locked ? "Gateway VPN action pending" : "Gateway VPN action unavailable") : label} onClick={() => {
        if (connection) void disconnectFromVpn(connection.id);
        else if (container) void connectToVpn(container.id);
      }}>
      {loading || locked ? <WaterLoader /> : connection ? <Link2Off /> : <Link2 />}
      {loading || locked ? "Please wait" : connection ? "Disconnect" : "Connect"}
    </Button>
  );

  if (tableCells) {
    return (
      <>
        <td className="px-3 py-2">{tableStatusCell}</td>
        <td className="px-3 py-2">{virtualIpCell}</td>
        <td className="px-3 py-2 text-right">{action}</td>
      </>
    );
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
      {statusCell}
      {connection?.device?.virtualIp && (
        virtualIpCell
      )}
      {action}
    </div>
  );
}