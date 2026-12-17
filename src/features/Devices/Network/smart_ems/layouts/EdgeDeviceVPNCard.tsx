import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Topology } from "../components/vpn/topology/Topology";
import { Hint } from "../components/vpn/topology/Hint";
import { NoContainer } from "../components/vpn/endpoint_connection/NoContainer";
import {
  useGetConnectionByDeviceId,
  useGetUserVpnConnectionStatus,
  useGetVpnContainerClientByName,
  useGetVpnContainerClientBySerialNumber,
  useIsUserAuthenticated,
} from "../services/smartems/hooks";
import { CopyVirtualIp } from "../components/vpn/endpoint_connection/CopyVirtualIp";
import { Skeleton } from "../components/vpn/endpoint_connection/Skeleton";
import { ReactNode, useEffect, useState } from "react";
import { NotConnected } from "../components/config/NotConnected";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SessionTimer } from "../components/session/SessionTimer";
import { OpenVPNNotConnected } from "../components/vpn/endpoint_connection/OpenVPNNotConnected";
import { ConnectEdgeDevice } from "../components/vpn/endpoint_connection/ConnectEdgeDevice";
import { useEdgeDeviceServicesStore } from "../../stores";
import { DisconnectEdgeDevice } from "../components/vpn/endpoint_connection/DisconnectEdgeDevice";

interface Props {
  readonly edgeGatewayId: string
  readonly title?: string
  readonly readOnly?: boolean
}

export function EdgeDeviceVPNCard({ edgeGatewayId, title = "Smart EMS VPN (feature in beta)", readOnly = false }: Props) {
  const { isAuthenticated, isLoading } = useIsUserAuthenticated();

  //Try to fetch Edge gateway with VPN Container Client (type id 10) by serial number. If not found, fetch by name.
  const vpnContainerClientBySerial = useGetVpnContainerClientBySerialNumber(edgeGatewayId).vpnContainerClient;
  const vpnContainerClientByName = useGetVpnContainerClientByName(edgeGatewayId).vpnContainerClient;
  const vpnContainerClient = vpnContainerClientBySerial ?? vpnContainerClientByName;
  
  const deviceId = vpnContainerClient?.id
  const { user } = useGetUserVpnConnectionStatus()
  const { connection } = useGetConnectionByDeviceId(deviceId);
  const [showHint, setShowHint] = useState(false);

  // Setting this state enables or disables the browse buttons in the services table
  const setIsConnected = useEdgeDeviceServicesStore((state) => state.setIsConnected);
  const setIpAddress = useEdgeDeviceServicesStore((state) => state.setIpAddress);

  useEffect(() => {
    if (connection?.id) {
      setIsConnected(true);
      setIpAddress(connection.device?.virtualIp ?? "");
    } else {
      setIsConnected(false);
      setIpAddress(undefined);
    }
  }, [connection, setIsConnected, setIpAddress]);

  if (isLoading) {
    return (
      <SmartEmsVpnCardWrapper title={title}>
        <Skeleton />
      </SmartEmsVpnCardWrapper>
    );
  }

  if (!isAuthenticated) {
    return (
      <SmartEmsVpnCardWrapper title={title}>
        <NotConnected />
      </SmartEmsVpnCardWrapper>
    );
  }

  if (!vpnContainerClient || !deviceId) {
    return (
      <SmartEmsVpnCardWrapper title={title}>
        <NoContainer deviceId={edgeGatewayId} />
      </SmartEmsVpnCardWrapper>
    );
  }

  const isComputerConnected = user?.vpnConnected ?? false;
  const isDeviceConnected = connection?.id != undefined;
  const isDeviceDisconnected = !isDeviceConnected;

  return (
    <SmartEmsVpnCardWrapper title={title}>
      <>
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <Topology isComputerConnected={isComputerConnected} isDeviceConnected={isDeviceConnected} />
            {!readOnly && (
              <Button size="icon" onClick={() => setShowHint(!showHint)} variant="ghost" aria-label="VPN connection information">
                <Info className="text-blue-500" />
              </Button>
            )}
          </div>
          {(readOnly || showHint) && <Hint />}
        </div>

        <>
          {!isComputerConnected && <OpenVPNNotConnected />}

          {!readOnly && isComputerConnected && isDeviceDisconnected && <ConnectEdgeDevice deviceId={deviceId} />}

          {!readOnly && isComputerConnected && isDeviceConnected && (
            <>
              <CopyVirtualIp virtualIp={connection.device?.virtualIp} />
              <DisconnectEdgeDevice connectionId={connection.id} />
            </>
          )}
        </>
      </>
    </SmartEmsVpnCardWrapper>
  );
}

function SmartEmsVpnCardWrapper({ children, title }: { readonly children: ReactNode; readonly title: string }) {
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
            </div>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex grow flex-col gap-4">{children}</CardContent>
    </Card>
  );
}
