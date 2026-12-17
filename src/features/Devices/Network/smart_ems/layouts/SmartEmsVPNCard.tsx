import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Topology } from "../components/vpn/topology/Topology";
import { Hint } from "../components/vpn/topology/Hint";
import { NoContainer } from "../components/vpn/endpoint_connection/NoContainer";
import {
  isWaiting,
  useGetConnectionByEndpointDeviceId,
  useGetUserVpnConnectionStatus,
  useGetVpnContainerClientByName,
  useGetVpnContainerClientBySerialNumber,
  useIsUserAuthenticated,
} from "../services/smartems/hooks";
import { NotInContainer } from "../components/vpn/endpoint_connection/NotInContainer";
import { Disconnect } from "../components/vpn/endpoint_connection/Diconnect";
import { CopyVirtualIp } from "../components/vpn/endpoint_connection/CopyVirtualIp";
import { Connect } from "../components/vpn/endpoint_connection/Connect";
import WaitForConnection from "../components/vpn/endpoint_connection/WaitForConnection";
import { Skeleton } from "../components/vpn/endpoint_connection/Skeleton";
import { NotOnNetwork } from "../components/vpn/endpoint_connection/NotOnNetwork";
import { ReactNode, useState } from "react";
import { NotConnected } from "../components/config/NotConnected";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  SmartEmsSettingsButton,
  SmartEmsSettingsButtonIcon,
} from "../components/config/SmartEmsSettingsButton";
import { SessionTimer } from "../components/session/SessionTimer";
import { OpenVPNNotConnected } from "../components/vpn/endpoint_connection/OpenVPNNotConnected";

interface props {
  edgeGatewayId: string;
  title?: string;
  showSettingsIcon?: boolean;
  readOnly?: boolean;
  endpoint: {
    ip: string;
    status: "online" | "offline" | "unknown";
  };
}

export function SmartEMSVpnCard({ edgeGatewayId, endpoint, title = "Smart EMS VPN (feature in beta)", showSettingsIcon = true, readOnly = false }: props) {
  const { isAuthenticated, isLoading } = useIsUserAuthenticated();

  //Try to fetch Edge gateway with VPN Container Client (type id 10) by serial number. If not found, fetch by name.
  const serialQuery = useGetVpnContainerClientBySerialNumber(edgeGatewayId);
  const nameQuery = useGetVpnContainerClientByName(edgeGatewayId);
  const vpnContainerClient = serialQuery.vpnContainerClient ?? nameQuery.vpnContainerClient;

  const endpointDevice = vpnContainerClient?.endpointDevices?.find((device) => device.physicalIp === endpoint.ip);
  const { user } = useGetUserVpnConnectionStatus()
  const { connection, isLoading: isConnectionLoading, isError: isConnectionError } = useGetConnectionByEndpointDeviceId(endpointDevice?.id);
  const [showHint, setShowHint] = useState(false);

  if (isLoading || (isAuthenticated && (serialQuery.isLoading || nameQuery.isLoading || isConnectionLoading))) {
    return (
      <SmartEmsVpnCardWrapper title={title} showSettingsIcon={showSettingsIcon}>
        <Skeleton />
      </SmartEmsVpnCardWrapper>
    );
  }

  if (!isAuthenticated) {
    return (
      <SmartEmsVpnCardWrapper title={title} showSettingsIcon={showSettingsIcon}>
        <NotConnected />
        {!readOnly && <div className="sm:text-right"><SmartEmsSettingsButton /></div>}
      </SmartEmsVpnCardWrapper>
    );
  }

  if ((!vpnContainerClient && (serialQuery.isError || nameQuery.isError)) || isConnectionError) {
    return (
      <SmartEmsVpnCardWrapper title={title} showSettingsIcon={showSettingsIcon}>
        <p role="alert" className="text-sm text-destructive">Could not load VPN connection details.</p>
      </SmartEmsVpnCardWrapper>
    );
  }

  if (!vpnContainerClient) {
    return (
      <SmartEmsVpnCardWrapper title={title} showSettingsIcon={showSettingsIcon}>
        <NoContainer deviceId={edgeGatewayId} />
      </SmartEmsVpnCardWrapper>
    );
  }

  const isOnline = endpoint.status === "online";
  const isInContainer = !!endpointDevice;
  const isDeviceWaiting = isInContainer && isWaiting(new Date(endpointDevice.createdAt),  new Date(vpnContainerClient.seenAt));
  const isComputerConnected = user?.vpnConnected ?? false;
  const isReady = isOnline && isInContainer && !isDeviceWaiting;
  const isEndpointDeviceNewlyCreated = isOnline && isInContainer && isDeviceWaiting;
  const isEndpointConnected = connection?.id != undefined;
  const isEndpointDisconnected = !isEndpointConnected;

  return (
    <SmartEmsVpnCardWrapper title={title} showSettingsIcon={showSettingsIcon}>
      <>
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <Topology isComputerConnected={isComputerConnected} isDeviceConnected={isEndpointConnected} />
            {!readOnly && (
              <Button size="icon" onClick={() => setShowHint(!showHint)} variant="ghost" aria-label="VPN connection information">
                <Info className="text-blue-500" />
              </Button>
            )}
          </div>
          {(readOnly || showHint) && <Hint />}
        </div>

        {!isOnline && <NotOnNetwork />}

        {!isInContainer && <NotInContainer />}

        {isEndpointDeviceNewlyCreated && <WaitForConnection lastSeen={new Date(vpnContainerClient.seenAt)} />}

        {!isComputerConnected && (isReady || isEndpointConnected) && <OpenVPNNotConnected />}

        {!readOnly && isEndpointConnected && (
          <>
            <CopyVirtualIp virtualIp={connection.endpointDevice?.virtualIp} />
            <div className="mt-auto pt-4">
              <Disconnect connectionId={connection.id} />
            </div>
          </>
        )}

        {!readOnly && isReady && !isEndpointConnected && (
          <>
            {isComputerConnected && isEndpointDisconnected && <Connect endpointDeviceId={endpointDevice.id} />}
          </>
        )}
      </>
    </SmartEmsVpnCardWrapper>
  );
}

function SmartEmsVpnCardWrapper({ children, title, showSettingsIcon }: { children: ReactNode; title: string; showSettingsIcon: boolean }) {
  return (
    <Card className="flex flex-col h-full">
      <CardHeader>
        <CardTitle>
          <div className="flex items-center justify-between">
            <p className="min-w-0 break-words">{title}</p>
            <div className="flex justify-end space-x-2 items-center">
              <div className="w-16">
                <SessionTimer />
              </div>
              {showSettingsIcon && <SmartEmsSettingsButtonIcon />}
            </div>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex grow flex-col gap-4">{children}</CardContent>
    </Card>
  );
}
