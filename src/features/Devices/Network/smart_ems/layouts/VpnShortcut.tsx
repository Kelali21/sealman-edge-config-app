import { useEffect, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { WaterLoader } from "@/components/ui/water-loader";
import { Copy, Link2, Plus } from "lucide-react";
import { Tooltip } from "@/features/Devices/Network/components/tooltip";
import {
  useGetEndpointByIp,
  useGetVPNContainerEndpointDevices,
  useGetVpnContainerClientByName,
  useGetVpnContainerClientBySerialNumber,
  useGetConnectionByEndpointDeviceId,
  isWaiting,
  useIsUserAuthenticated,
  getVpnEndpointCapacity,
} from "../services/smartems/hooks";
import { Wait } from "../components/vpn/endpoint_device_shortcuts/Wait";
import { Connect } from "../components/vpn/endpoint_device_shortcuts/Connect";
import { Disconnect } from "../components/vpn/endpoint_device_shortcuts/Disconnect";
import { LoadingShortcut } from "../components/vpn/endpoint_device_shortcuts/Loading";
import { NoVpnContainerClient } from "../components/vpn/endpoint_device_shortcuts/NoContainer";
import { NotInContainer } from "../components/vpn/endpoint_device_shortcuts/Alert";
import { useClipboardCopy } from "../hooks/useClipboardCopy";
import { useAddVpnEndpoint } from "../hooks/useAddVpnEndpoint";
import { usePermissions } from "@/features/authorization/permissions/use-permissions";
import { PERMISSION_KEYS } from "@/features/authorization/permissions/permission-keys";
import { VpnStatusText } from "../components/vpn/VpnStatusBadge";
import { useVPNConnectionLock } from "../stores";

export const SEMS_REFRESH_WAIT_MS = 5 * 60 * 1000;

function pendingRefreshKey(deviceId: string, physicalIp: string) {
  return `smartems-vpn-refresh:${JSON.stringify([deviceId, physicalIp])}`;
}

function readPendingRefresh(key: string): number | undefined {
  try {
    const value = window.sessionStorage.getItem(key);
    const timestamp = Number(value);
    return value !== null && Number.isFinite(timestamp) && timestamp > 0 ? timestamp : undefined;
  } catch {
    return undefined;
  }
}

function writePendingRefresh(key: string, startAt?: number) {
  try {
    if (startAt === undefined) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, String(startAt));
  } catch {
    return;
  }
}

interface props {
  endpointPhysicalIp: string;
  vpnContainerName: string;
  status: string;
  networkScanEnabled?: boolean;
  endpointName?: string;
  showStatusText?: boolean;
  showConnectionDetails?: boolean;
  tableCells?: boolean;
}

export function SmartEmsVpnShortcut({ endpointPhysicalIp, endpointName, vpnContainerName, status, networkScanEnabled = true, showStatusText = false, showConnectionDetails = false, tableCells = false }: props) {
  const pendingKey = pendingRefreshKey(vpnContainerName, endpointPhysicalIp);
  const [pending, setPending] = useState(() => ({ key: pendingKey, startAt: readPendingRefresh(pendingKey) }));
  const pendingStartAt = pending.key === pendingKey ? pending.startAt : readPendingRefresh(pendingKey);
  const addEndpoint = useAddVpnEndpoint((deviceId, physicalIp) => {
    const key = pendingRefreshKey(deviceId, physicalIp);
    const startAt = Date.now();
    writePendingRefresh(key, startAt);
    setPending({ key, startAt });
  });
  const { vpnContainerClient: byName, isLoading, isError, refetch: refetchByName } = useGetVpnContainerClientByName(vpnContainerName);
  const serial = useGetVpnContainerClientBySerialNumber(vpnContainerName);
  const refetchBySerial = serial.refetch;
  const vpnContainerClient = serial.vpnContainerClient ?? byName;
  const { endpointDevices = [] } = useGetVPNContainerEndpointDevices(vpnContainerName);
  const endpointDevice = useGetEndpointByIp(vpnContainerClient?.endpointDevices ?? endpointDevices, endpointPhysicalIp);
  const connectionQuery = useGetConnectionByEndpointDeviceId(endpointDevice?.id);
  const { connection, isLoading: connectionLoading, isError: connectionError } = connectionQuery;
  const auth = useIsUserAuthenticated();
  const isUserVpnConnected = connectionQuery.data?.user?.vpnConnected === true;
  const createdAt = endpointDevice ? Date.parse(endpointDevice.createdAt) : NaN;
  const seenAt = vpnContainerClient ? Date.parse(vpnContainerClient.seenAt) : NaN;
  const hasRefreshed = Boolean(connection) || (Number.isFinite(createdAt) && Number.isFinite(seenAt) && seenAt > createdAt);
  const endpointAwaitingRefresh = Number.isFinite(createdAt) && Number.isFinite(seenAt) && createdAt >= seenAt;

  if (pending.key !== pendingKey || (pending.startAt !== undefined && hasRefreshed)) {
    setPending({ key: pendingKey, startAt: hasRefreshed ? undefined : pendingStartAt });
  }

  useEffect(() => {
    if (hasRefreshed) writePendingRefresh(pendingKey);
  }, [pendingKey, hasRefreshed]);

  useEffect(() => {
    if ((!pendingStartAt && !endpointAwaitingRefresh) || hasRefreshed || !auth.isAuthenticated) return;
    const interval = window.setInterval(() => {
      void refetchByName();
      void refetchBySerial();
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [pendingStartAt, endpointAwaitingRefresh, hasRefreshed, auth.isAuthenticated, refetchByName, refetchBySerial]);

  if (isLoading || serial.isLoading || connectionLoading || auth.isLoading) {
    if (tableCells) return <VpnTableCells status="Checking VPN" action={<DisabledConnectButton reason="Checking your SMART EMS connection." waiting />} />;
    if (showConnectionDetails) return <DisconnectedEndpoint state="Checking VPN" action={<DisabledConnectButton reason="Checking your SMART EMS connection." waiting />} />;
    return showStatusText ? <AvailabilityMessage>Checking VPN availability...</AvailabilityMessage> : <LoadingShortcut />;
  }
  if (connectionError || (!vpnContainerClient && (isError || serial.isError))) {
    if (tableCells) return <VpnTableCells status="VPN unavailable" action={<DisabledConnectButton reason="VPN status could not be checked." />} />;
    if (showConnectionDetails) return <DisconnectedEndpoint state="VPN unavailable" action={<DisabledConnectButton reason="VPN status could not be checked." />} />;
    return showStatusText ? <AvailabilityMessage>VPN availability could not be checked</AvailabilityMessage> : <></>;
  }
  if (!vpnContainerClient) {
    if (tableCells) return <VpnTableCells status="VPN unavailable" action={<DisabledConnectButton reason="VPN container is unavailable." />} />;
    if (showConnectionDetails) return <DisconnectedEndpoint state="Not connected" action={<DisabledConnectButton reason="VPN container is unavailable." />} />;
    return showStatusText ? <AvailabilityMessage>VPN container unavailable</AvailabilityMessage> : <NoVpnContainerClient />;
  }
  if (pendingStartAt && !hasRefreshed) {
    if (tableCells) return <WaitingTableCells seenAt={vpnContainerClient.seenAt} />;
    if (showConnectionDetails) return <WaitingEndpoint seenAt={vpnContainerClient.seenAt} />;
    return showStatusText ? <AvailabilityMessage>Waiting for VPN container</AvailabilityMessage> : <Wait />;
  }
  if (!endpointDevice) {
    if (tableCells) {
      const reason = auth.isAuthenticated
        ? "Endpoint is not registered in the SMART EMS VPN container."
        : "Authorize SMART EMS to check endpoint availability.";
      return (
        <VpnTableCells
          status="Not registered"
          action={auth.isAuthenticated
            ? <AddVpnEndpointButton
                deviceId={vpnContainerName}
                endpointName={endpointName ?? endpointPhysicalIp}
                physicalIp={endpointPhysicalIp}
                usedSlots={(vpnContainerClient.endpointDevices ?? endpointDevices).length}
                capacity={getVpnEndpointCapacity(vpnContainerClient.virtualSubnetCidr)}
                addEndpoint={addEndpoint}
              />
            : <DisabledConnectButton reason={reason} />}
        />
      );
    }
    if (showConnectionDetails) {
      const reason = auth.isAuthenticated
        ? "Endpoint is not registered in the SMART EMS VPN container."
        : "Authorize SMART EMS to check endpoint availability.";
      return (
        <DisconnectedEndpoint
          state="Not connected"
          description={reason}
          action={auth.isAuthenticated
            ? <AddVpnEndpointButton
                deviceId={vpnContainerName}
                endpointName={endpointName ?? endpointPhysicalIp}
                physicalIp={endpointPhysicalIp}
                usedSlots={(vpnContainerClient.endpointDevices ?? endpointDevices).length}
                capacity={getVpnEndpointCapacity(vpnContainerClient.virtualSubnetCidr)}
                addEndpoint={addEndpoint}
              />
            : <DisabledConnectButton reason={reason} />}
        />
      );
    }
    return showStatusText ? <AvailabilityMessage>Not registered with VPN container</AvailabilityMessage> : <NotInContainer />;
  }
  if (connection) {
    if (tableCells) {
      return (
        <VpnTableCells
          status="Connected"
          connected
          virtualIp={connection.endpointDevice.virtualIp}
          action={<Disconnect connectionId={connection.id} compact={false} disabled={!auth.isAuthenticated} />}
        />
      );
    }
    return showStatusText || showConnectionDetails ? (
      <ConnectedEndpoint connectionId={connection.id} virtualIp={connection.endpointDevice.virtualIp} compact={!showConnectionDetails} disconnectDisabled={!auth.isAuthenticated} />
    ) : (
      <Disconnect connectionId={connection.id} />
    );
  }
  if (isWaiting(new Date(endpointDevice.createdAt), new Date(vpnContainerClient.seenAt))) {
    if (tableCells) return <WaitingTableCells seenAt={vpnContainerClient.seenAt} />;
    if (showConnectionDetails) {
      return <WaitingEndpoint seenAt={vpnContainerClient.seenAt} />;
    }
    return showStatusText ? <AvailabilityMessage>Waiting for VPN container</AvailabilityMessage> : <Wait />;
  }

  if (networkScanEnabled && status !== "online") {
    const message = status === "offline" ? "Offline" : "Endpoint status unknown";
    if (tableCells) return <VpnTableCells status="Not connected" action={<DisabledConnectButton reason={`Endpoint is ${message.toLowerCase()}.`} />} />;
    if (showConnectionDetails) return <DisconnectedEndpoint state="Not connected" action={<DisabledConnectButton reason={`Endpoint is ${message.toLowerCase()}.`} />} />;
    return showStatusText ? <AvailabilityMessage>{message}</AvailabilityMessage> : <></>;
  }

  if (showConnectionDetails) {
    const disabledReason = !auth.isAuthenticated
      ? "Log in to SMART EMS before connecting."
      : !isUserVpnConnected
        ? "Connect your user to the SMART EMS VPN first."
        : undefined;
    if (tableCells) {
      return (
        <VpnTableCells
          status="Not connected"
          action={<Connect endpointDeviceId={endpointDevice.id} compact={false} disabled={Boolean(disabledReason)} disabledReason={disabledReason} />}
        />
      );
    }
    return (
      <DisconnectedEndpoint
        state="Not connected"
        action={<Connect endpointDeviceId={endpointDevice.id} compact={false} disabled={Boolean(disabledReason)} disabledReason={disabledReason} />}
      />
    );
  }

  return <Connect endpointDeviceId={endpointDevice.id} />;
}

function AvailabilityMessage({ children }: { children: string }) {
  return <span className="text-xs text-muted-foreground" role="status">{children}</span>;
}

function VpnTableCells({ status, connected = false, virtualIp, action }: { status: string; connected?: boolean; virtualIp?: string; action: ReactNode }) {
  const { copy } = useClipboardCopy();
  return (
    <>
      <td className="px-3 py-2">
        <VpnStatusText status={status} connected={connected} />
      </td>
      <td className="px-3 py-2">
        {virtualIp ? (
          <div className="flex items-center gap-1.5">
            <code className="text-xs">{virtualIp}</code>
            <Tooltip content="Copy virtual IP">
              <Button type="button" variant="outline" size="icon" className="h-7 w-7" aria-label="Copy virtual IP" onClick={() => void copy(virtualIp, "Virtual IP copied")}>
                <Copy />
              </Button>
            </Tooltip>
          </div>
        ) : <span className="text-muted-foreground">—</span>}
      </td>
      <td className="px-3 py-2 text-right">{action}</td>
    </>
  );
}

function WaitingTableCells({ seenAt }: { seenAt: string }) {
  const reason = "Connect is unavailable until the VPN container refreshes its SEMS configuration.";
  return (
    <VpnTableCells
      status="Waiting for refresh"
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <RefreshCountdown seenAt={seenAt} />
          <Tooltip content={reason}>
            <span className="inline-flex" tabIndex={0} aria-label={reason}>
              <DisabledConnectButton reason={reason} />
            </span>
          </Tooltip>
        </div>
      }
    />
  );
}

function WaitingEndpoint({ seenAt }: { seenAt: string }) {
  const reason = "Connect is unavailable until the VPN container refreshes its SEMS configuration.";
  return (
    <DisconnectedEndpoint
      state="Waiting for refresh"
      action={
        <>
          <RefreshCountdown seenAt={seenAt} />
          <Tooltip content={reason}>
            <span className="inline-flex" tabIndex={0} aria-label={reason}>
              <DisabledConnectButton reason={reason} />
            </span>
          </Tooltip>
        </>
      }
    />
  );
}

function RefreshCountdown({ seenAt }: { seenAt: string }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const seenAtMs = Date.parse(seenAt);
  const remainingMs = seenAtMs + SEMS_REFRESH_WAIT_MS - now;

  if (!Number.isFinite(remainingMs)) {
    return <span className="text-xs text-muted-foreground" role="status">SEMS refresh time unavailable</span>;
  }
  if (remainingMs <= 0) {
    return <span className="text-xs text-muted-foreground" role="status">Reload the page to connect</span>;
  }

  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return (
    <span className="text-xs text-muted-foreground" role="status">
      Estimated SEMS refresh in {minutes}:{seconds.toString().padStart(2, "0")}
    </span>
  );
}

function DisconnectedEndpoint({ state, action, description }: { state: string; action: ReactNode; description?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {description && <span className="text-xs text-muted-foreground">{description}</span>}
      <Badge variant="outline">{state}</Badge>
      {action}
    </div>
  );
}

function DisabledConnectButton({ reason, waiting = false }: { reason: string; waiting?: boolean }) {
  const isLocked = useVPNConnectionLock((state) => state.isConnectingOrDisconnecting);
  const isWaiting = waiting || isLocked;
  return (
    <Button type="button" variant="outline" size="sm" className="w-40 justify-center" disabled title={reason}>
      {isWaiting ? <WaterLoader /> : <Link2 />} {isWaiting ? "Please wait" : "Connect"}
    </Button>
  );
}

function AddVpnEndpointButton({ deviceId, endpointName, physicalIp, usedSlots, capacity, addEndpoint }: { deviceId: string; endpointName: string; physicalIp: string; usedSlots: number; capacity?: number; addEndpoint: ReturnType<typeof useAddVpnEndpoint> }) {
  const vpnPermission = usePermissions({ deviceId, permissionKey: PERMISSION_KEYS.DEVICE_VPN_CONNECT });

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={addEndpoint.isPending || !vpnPermission.hasPermission || (capacity !== undefined && usedSlots >= capacity)}
      title={
        !vpnPermission.hasPermission
          ? vpnPermission.noPermissionsMessage
          : capacity !== undefined && usedSlots >= capacity
            ? `SEMS endpoint device limit reached (${usedSlots}/${capacity}).`
            : capacity !== undefined
              ? `${usedSlots}/${capacity} SEMS endpoint device slots used`
              : undefined
      }
      onClick={() => {
        void (async () => {
          try {
            await addEndpoint.mutateAsync({ deviceId, name: endpointName, physicalIp });
          } catch {
            // The mutation hook owns the error toast.
          }
        })();
      }}
    >
      <Plus /> {addEndpoint.isPending ? "Adding..." : "Add SEMS endpoint device"}
    </Button>
  );
}

function ConnectedEndpoint({ connectionId, virtualIp, compact, disconnectDisabled }: { connectionId: number; virtualIp: string; compact: boolean; disconnectDisabled: boolean }) {
  const { copy } = useClipboardCopy();

  return (
    <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-end">
      <Badge variant="outline" className="border-green-300 bg-green-50 text-green-700">
        Connected
      </Badge>
      <div className="flex items-center gap-1.5">
        <span className="text-xs text-muted-foreground">Virtual IP</span>
        {virtualIp ? (
          <>
            <code className="rounded bg-muted px-1.5 py-1 text-xs">{virtualIp}</code>
            <Tooltip content="Copy virtual IP">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8"
                aria-label="Copy virtual IP"
                onClick={() => void copy(virtualIp, "Virtual IP copied")}
              >
                <Copy />
              </Button>
            </Tooltip>
          </>
        ) : (
          <span className="text-xs text-muted-foreground">Unavailable</span>
        )}
      </div>
      <Disconnect connectionId={connectionId} compact={compact} disabled={disconnectDisabled} />
    </div>
  );
}
