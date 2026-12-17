import { Link2, Link2Off } from "lucide-react";
import { toast } from "react-toastify";
import { Button } from "@/components/ui/button";
import { WaterLoader } from "@/components/ui/water-loader";
import type { MappedEndpoint } from "@/generated/edge-administration/hooks/network/usePostNetworkOverview";
import { closeVpnConnectionById, openVpnConnectionByEndpointId } from "@/features/Devices/Network/smart_ems/services/smartems/api";
import {
  isWaiting,
  useGetUserEndpointDeviceConnectionsQuery,
  useGetVpnContainerClientByName,
  useGetVpnContainerClientBySerialNumber,
  useInvalidateConnections,
  useIsUserAuthenticated,
} from "@/features/Devices/Network/smart_ems/services/smartems/hooks";
import { useVPNConnectionLock } from "@/features/Devices/Network/smart_ems/stores";

export function VpnBulkAction({ deviceId, endpoints, disabled: endpointsUnavailable = false, networkScanEnabled = true }: { deviceId: string; endpoints: MappedEndpoint[]; disabled?: boolean; networkScanEnabled?: boolean }) {
  const serial = useGetVpnContainerClientBySerialNumber(deviceId);
  const name = useGetVpnContainerClientByName(deviceId);
  const container = serial.vpnContainerClient ?? name.vpnContainerClient;
  const status = useGetUserEndpointDeviceConnectionsQuery();
  const auth = useIsUserAuthenticated();
  const { invalidate } = useInvalidateConnections();
  const locked = useVPNConnectionLock((state) => state.isConnectingOrDisconnecting);
  const setLocked = useVPNConnectionLock((state) => state.setIsConnectingOrDisconnecting);

  const devices = container?.endpointDevices ?? [];
  const connections = status.connections ?? [];
  const deviceIds = new Set(devices.map((device) => device.id));
  const connected = connections.filter((connection) => connection.endpointDevice && deviceIds.has(connection.endpointDevice.id));
  const connectable = devices.filter((device) =>
    endpoints.some((endpoint) => endpoint.ip === device.physicalIp && (!networkScanEnabled || endpoint.status === "online")) &&
    !connected.some((connection) => connection.endpointDevice.id === device.id) &&
    !isWaiting(new Date(device.createdAt), new Date(container!.seenAt)),
  );
  const shouldConnect = connectable.length > 0;
  const unavailable = !auth.isAuthenticated || auth.isLoading || serial.isLoading || name.isLoading || status.isLoading || status.isError ||
    (!container && (serial.isError || name.isError)) || !container || !status.connections;
  const disabled = endpointsUnavailable || unavailable || locked || (shouldConnect ? !status.data?.user?.vpnConnected : connected.length === 0);

  const run = async () => {
    if (disabled || useVPNConnectionLock.getState().isConnectingOrDisconnecting) return;
    setLocked(true);
    let failures = 0;
    try {
      const ids = shouldConnect ? connectable.map((device) => device.id) : connected.map((connection) => connection.id);
      for (const id of ids) {
        try {
          if (shouldConnect) await openVpnConnectionByEndpointId(id);
          else await closeVpnConnectionById(id);
        } catch {
          failures += 1;
        }
      }
      await invalidate();
      if (failures) toast.error(`Could not ${shouldConnect ? "connect" : "disconnect"} ${failures} endpoint(s).`);
      else toast.success(shouldConnect ? "Endpoints connected to VPN" : "Endpoints disconnected from VPN");
    } catch {
      toast.error("Could not refresh VPN connection status.");
    } finally {
      setLocked(false);
    }
  };

  return (
    <Button type="button" variant="outline" size="sm" className="w-40 justify-center" disabled={disabled} onClick={() => void run()}>
      {locked ? <WaterLoader /> : shouldConnect ? <Link2 /> : <Link2Off />}
      {locked ? "Please wait" : shouldConnect || connected.length === 0 ? "Connect all" : "Disconnect all"}
    </Button>
  );
}