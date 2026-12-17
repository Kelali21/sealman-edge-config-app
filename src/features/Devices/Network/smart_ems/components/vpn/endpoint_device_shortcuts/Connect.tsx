import { Button } from "@/components/ui/button";
import { Tooltip } from "@/features/Devices/Network/components/tooltip";
import { Link2, Link2Off } from "lucide-react";
import { WaterLoader } from "@/components/ui/water-loader";
import { useConnectToVpn } from "../../../hooks";
import { useVPNConnectionLock } from "../../../stores";

interface props {
  endpointDeviceId: number
  compact?: boolean
  disabled?: boolean
  disabledReason?: string
}

export function Connect({endpointDeviceId, compact = true, disabled = false, disabledReason}: props) {
  const isWaiting = useVPNConnectionLock(s => s.isConnectingOrDisconnecting);
  const { connectToVpn } = useConnectToVpn();

  if (!compact) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-40 justify-center"
        aria-label="Connect"
        title={disabledReason}
        disabled={isWaiting || disabled}
        onClick={() => connectToVpn(endpointDeviceId)}
      >
        {isWaiting ? <WaterLoader /> : <Link2 />}
        {isWaiting ? "Please wait" : "Connect"}
      </Button>
    );
  }

  return (
    <Tooltip content="Connect to VPN">
      <Button
        size="icon"
        variant="ghost"
        aria-label="Connect to VPN"
        onClick={(e) => {
          e.stopPropagation();
          connectToVpn(endpointDeviceId)
        }}
        className="group"
        disabled={isWaiting || disabled}
        title={disabledReason}
      >
        {
          !isWaiting && (
            <>
              <span className="block group-hover:hidden">
                <Link2Off className="text-destructive"/>
              </span>
              <span className="hidden group-hover:block">
                <Link2 />
              </span>
            </>
          )
        }
        {
          isWaiting && (
            <>
              <WaterLoader />
            </>
          )
        }
      </Button>
    </Tooltip>
  );
}
