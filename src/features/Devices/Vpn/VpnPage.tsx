import { useQuery } from "@tanstack/react-query";
import { Monitor, Router, Server, ShieldCheck } from "lucide-react";
import { WaterLoader } from "@/components/ui/water-loader";
import { Button } from "@/components/ui/button";
import { client } from "@/generated/edge-administration/api";
import useGetDevice from "@/generated/edge-administration/hooks/devices/useGetDevice";
import useGetEndpointTypes from "@/generated/edge-administration/hooks/endpoint_types/useGetEndpointTypes";
import type { MappedEndpoint } from "@/generated/edge-administration/hooks/network/usePostNetworkOverview";
import { endpointTitle, roleFieldKey } from "@/features/Devices/Network/layouts/overview/endpointDisplay";
import { Authorization } from "@/features/Devices/Network/smart_ems/layouts/Authorization";
import { UserComputer } from "@/features/Devices/Network/smart_ems/components/vpn/topology/icons/UserComputer";
import { SmartEMSVPN } from "@/features/Devices/Network/smart_ems/components/vpn/topology/icons/SmartEMSVPN";
import { Connected } from "@/features/Devices/Network/smart_ems/components/vpn/topology/icons/Connected";
import { SessionTimer } from "@/features/Devices/Network/smart_ems/components/session/SessionTimer";
import { DownloadOpenVPNConfiguration } from "@/features/Devices/Network/smart_ems/components/config/DownloadCertificate";
import { useIsCertificateReadyForDownload } from "@/features/Devices/Network/smart_ems/hooks/useIsCertificateReadyForDowlnoad";
import { getVpnEndpointCapacity, useGetUserVpnConnectionStatus, useGetVpnContainerClientByName, useGetVpnContainerClientBySerialNumber, useIsUserAuthenticated, useListUserCertificate } from "@/features/Devices/Network/smart_ems/services/smartems/hooks";
import { SmartEmsVpnShortcut } from "@/features/Devices/Network/smart_ems/layouts/VpnShortcut";
import { useAuth } from "@/auth";
import { isForbidden } from "@/lib/errors";
import { ErrorState } from "@/components/ui/page-state";
import { useNetworkScanEnabled } from "@/features/PlatformFunctions/platformFunctionsApi";
import { VpnBulkAction } from "./VpnBulkAction";
import { GatewayVpnShortcut } from "./GatewayVpnShortcut";

export default function VpnPage({ deviceId }: { deviceId: string }) {
  const auth = useAuth();
  const identity = JSON.stringify([auth.user?.iss, auth.user?.sub]);
  if (!auth.isAuthenticated) return null;
  return <VpnContent key={`${identity}:${deviceId}`} deviceId={deviceId} identity={identity} />;
}

function VpnContent({ deviceId, identity }: { deviceId: string; identity: string }) {
  const { data: endpointTypes } = useGetEndpointTypes();
  const { data: device } = useGetDevice(deviceId);
  const networkScanEnabled = useNetworkScanEnabled();
  const showOnlineStatusColumn = networkScanEnabled !== false;
  const tableColumnCount = showOnlineStatusColumn ? 5 : 4;
  const smartEmsAuth = useIsUserAuthenticated();
  const vpnStatus = useGetUserVpnConnectionStatus();
  const { user } = vpnStatus;
  const connectionState = smartEmsAuth.isLoading ? "loading"
    : !smartEmsAuth.isAuthenticated ? "unauthorized"
      : vpnStatus.isLoading ? "loading"
        : vpnStatus.isError || typeof user?.vpnConnected !== "boolean" ? "unavailable"
          : user.vpnConnected ? "connected" : "disconnected";

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["vpn-endpoints", deviceId, identity],
    queryFn: async ({ signal }) => {
      const { data } = await client.GET("/{device}/network/last-known", { params: { path: { device: deviceId } }, signal });
      return data?.endpoints ?? [];
    },
    enabled: (query) => Boolean(deviceId) && !isForbidden(query.state.error),
    gcTime: 0,
  });

  // Only endpoints that actually carry an IP address can be reached through a VPN.
  const endpoints = (data ?? []).filter((endpoint: MappedEndpoint) => Boolean(endpoint.ip));
  const endpointRows = endpoints.map((endpoint) => {
    const mapping = endpointTypes?.find((type) => type.type_id === endpoint.type_id)?.mapping;
    const nameKey = roleFieldKey(mapping, "name");
    const nameValue = nameKey ? endpoint.endpoint_data?.[nameKey]?.value : undefined;
    const title = endpointTitle({ typeLabel: endpoint.type_label, name: nameValue });
    const endpointStatus: "online" | "offline" | "unknown" = endpoint.status === "online" || endpoint.status === "offline" ? endpoint.status : "unknown";

    return { endpoint, nameValue, title, endpointStatus };
  });
  const semsStatus = device?.connectionStatus?.sems;
  const edgeGatewayStatus = semsStatus === "Connected" ? "online" : semsStatus === "Disconnected" ? "offline" : "unknown";
  const serialContainer = useGetVpnContainerClientBySerialNumber(deviceId);
  const namedContainer = useGetVpnContainerClientByName(deviceId);
  const vpnContainer = serialContainer.vpnContainerClient ?? namedContainer.vpnContainerClient;
  const endpointCapacity = getVpnEndpointCapacity(vpnContainer?.virtualSubnetCidr);
  const endpointSlotUsage = vpnContainer
    ? `${vpnContainer.endpointDevices.length}${endpointCapacity !== undefined ? ` of ${endpointCapacity}` : ""} SEMS endpoint device slots used`
    : undefined;
  const prerequisitesReady = Number(smartEmsAuth.isAuthenticated) + Number(connectionState === "connected");
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-lg font-semibold leading-tight">VPN</h1>
      </header>

      <section aria-labelledby="vpn-prerequisites-heading" className="space-y-2">
        <div className="flex items-center gap-2">
          <h2 id="vpn-prerequisites-heading" className="text-sm font-semibold">Prerequisites</h2>
          <span className="text-xs text-muted-foreground">{prerequisitesReady} of 2 ready</span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div data-testid="authorization-panel" className="min-w-0 rounded-md border bg-background px-3 py-2.5">
            <div data-testid="prerequisite-one-header" className="mb-1.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <ShieldCheck className="h-4 w-4" /> Prerequisite 1
              </span>
              {smartEmsAuth.isAuthenticated && !smartEmsAuth.isLoading && (
                <span data-testid="prerequisite-one-session-timer" className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                  <span>Session</span>
                  <span className="w-20"><SessionTimer /></span>
                </span>
              )}
            </div>
            <Authorization compact />
          </div>
          <div aria-label="Computer SEMS VPN prerequisite" data-testid="gateway-panel" className="min-w-0 rounded-md border bg-background px-3 py-2.5">
            <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Monitor className="h-4 w-4" /> Prerequisite 2
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">Connect computer to SEMS VPN</span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-muted-foreground">
              <span className="inline-flex items-center gap-2" data-testid="vpn-prerequisite-diagram" aria-hidden="true">
                <span className="[&>svg]:h-5 [&>svg]:w-5"><UserComputer /></span>
                {connectionState === "connected" || connectionState === "disconnected"
                  ? <Connected isConnected={connectionState === "connected"} />
                  : <span className="w-5 text-center">-</span>}
                <span className="[&>svg]:h-5 [&>svg]:w-5"><SmartEMSVPN /></span>
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground" role="status">
              {connectionState === "loading" ? "Checking connection..."
                : connectionState === "unauthorized" ? "Authorize SMART EMS to check your connection."
                  : connectionState === "unavailable" ? "Connection status unavailable."
                    : connectionState === "connected" ? "Your computer is connected."
                      : "Your computer is not connected to the SEMS VPN. Connect using your OpenVPN client to access the gateway and endpoints. If needed, download and import your configuration first."}
            </p>
            {connectionState === "disconnected" && <VpnConfigurationDownload />}
          </div>
        </div>
      </section>

      <section aria-labelledby="vpn-device-heading" data-testid="device-section" className="space-y-2">
        <h2 id="vpn-device-heading" className="text-sm font-semibold">Device</h2>
        <div className="overflow-x-auto rounded-md border bg-background">
          <table className="w-full min-w-170 table-fixed border-collapse text-left text-xs">
            <VpnTableColumns showOnlineStatus={showOnlineStatusColumn} />
            <VpnTableHeader showOnlineStatus={showOnlineStatusColumn} />
            <tbody className="divide-y">
              <tr aria-label="Edge gateway" data-testid="edge-gateway-row" className="align-middle">
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <Router className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="font-medium">Edge gateway</p>
                      <p className="text-[10px] text-muted-foreground">ID {deviceId}</p>
                    </div>
                  </div>
                </td>
                {showOnlineStatusColumn && <td className="px-3 py-2"><EndpointOnlineStatus status={edgeGatewayStatus} /></td>}
                <GatewayVpnShortcut deviceId={deviceId} tableCells />
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="vpn-endpoints-heading" data-testid="vpn-section" className="space-y-2">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-0.5">
            <h2 id="vpn-endpoints-heading" className="text-sm font-semibold">Endpoints</h2>
            {endpointSlotUsage && <p className="text-xs text-muted-foreground">{endpointSlotUsage}</p>}
          </div>
          <div data-testid="vpn-bulk-action-alignment" className="mr-3 shrink-0">
            <VpnBulkAction deviceId={deviceId} endpoints={isError ? [] : endpoints} disabled={isLoading || isError} networkScanEnabled={showOnlineStatusColumn} />
          </div>
        </div>
        <div className="overflow-x-auto rounded-md border bg-background">
          <table className="w-full min-w-170 table-fixed border-collapse text-left text-xs">
            <VpnTableColumns showOnlineStatus={showOnlineStatusColumn} />
            <VpnTableHeader firstColumnLabel="Endpoints" showOnlineStatus={showOnlineStatusColumn} />
            <tbody className="divide-y">
              {isError ? (
                <tr><td colSpan={tableColumnCount} className="p-3"><ErrorState title={isForbidden(error) ? "Not permitted" : "Failed to load endpoints"} onRetry={() => { void refetch(); }} /></td></tr>
              ) : isLoading ? (
                <tr><td colSpan={tableColumnCount} className="p-3 text-center text-muted-foreground"><span className="inline-flex items-center gap-2"><WaterLoader /> Loading endpoints...</span></td></tr>
              ) : endpoints.length === 0 ? (
                <tr><td colSpan={tableColumnCount} className="p-3 text-muted-foreground">No endpoints with an IP address available.</td></tr>
              ) : (
                endpointRows.map(({ endpoint, nameValue, title, endpointStatus }) => {
                  return (
                    <tr key={endpoint.endpoint_id ?? endpoint.ip} className="align-middle">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <Server className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <div className="min-w-0">
                            <p className="max-w-52 truncate font-medium">{title}</p>
                            {title !== endpoint.ip && <p className="text-[10px] text-muted-foreground">{endpoint.ip}</p>}
                          </div>
                        </div>
                      </td>
                      {showOnlineStatusColumn && <td className="px-3 py-2"><EndpointOnlineStatus status={endpointStatus} /></td>}
                      <SmartEmsVpnShortcut endpointPhysicalIp={endpoint.ip ?? ""} endpointName={nameValue ? String(nameValue) : title} vpnContainerName={deviceId} status={endpointStatus} networkScanEnabled={showOnlineStatusColumn} showConnectionDetails tableCells />
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function VpnConfigurationDownload() {
  const { data, isLoading, isError } = useListUserCertificate();
  const hasCertificate = useIsCertificateReadyForDownload(data);

  if (!isLoading && !isError && hasCertificate) {
    return <div className="mt-2 flex justify-end [&>button]:w-auto"><DownloadOpenVPNConfiguration /></div>;
  }

  const message = isLoading ? "Checking certificate..."
    : isError ? "Could not check the VPN certificate."
      : "A valid technician certificate is required. Contact your division administrator.";

  return (
    <div className="mt-2 space-y-1">
      <div className="flex justify-end">
        <Button type="button" variant="outline" size="sm" disabled>Download OpenVPN configuration</Button>
      </div>
      <p className="text-xs text-muted-foreground" role="status">{message}</p>
    </div>
  );
}

function VpnTableColumns({ showOnlineStatus }: { showOnlineStatus: boolean }) {
  return (
    <colgroup>
      <col style={{ width: showOnlineStatus ? "32%" : "38%" }} />
      {showOnlineStatus && <col style={{ width: "12%" }} />}
      <col style={{ width: showOnlineStatus ? "18%" : "22%" }} />
      <col style={{ width: showOnlineStatus ? "21%" : "23%" }} />
      <col style={{ width: showOnlineStatus ? "17%" : "17%" }} />
    </colgroup>
  );
}

function VpnTableHeader({ firstColumnLabel = "Device", showOnlineStatus }: { firstColumnLabel?: string; showOnlineStatus: boolean }) {
  return (
    <thead className="bg-muted/50 text-[10px] uppercase text-muted-foreground">
      <tr>
        <th scope="col" className="px-3 py-2 font-medium">{firstColumnLabel}</th>
        {showOnlineStatus && <th scope="col" className="px-3 py-2 font-medium">Online status</th>}
        <th scope="col" className="px-3 py-2 font-medium">VPN status</th>
        <th scope="col" className="px-3 py-2 font-medium">Virtual IP</th>
        <th scope="col" className="px-3 py-2 text-right font-medium">Action</th>
      </tr>
    </thead>
  );
}

function EndpointOnlineStatus({ status }: { status: "online" | "offline" | "unknown" }) {
  const label = status === "online" ? "Online" : status === "offline" ? "Offline" : "Unknown";
  const labelClass = status === "online" ? "text-green-700" : status === "offline" ? "text-red-600" : "text-orange-600";

  return <span className={`text-xs ${labelClass}`}>{label}</span>;
}
