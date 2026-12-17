import { Button } from "@/components/ui/button";
import { Tooltip } from "@/features/Devices/Network/components/tooltip";
import { Link2, Link2Off } from "lucide-react";
import { WaterLoader } from "@/components/ui/water-loader";
import { useDisconnectFromVpn } from "../../../hooks";
import { useVPNConnectionLock } from "../../../stores";

interface props {
  connectionId: number
  compact?: boolean
  disabled?: boolean
}

export function Disconnect({ connectionId, compact = true, disabled = false }: props) {
  const isWaiting = useVPNConnectionLock(s => s.isConnectingOrDisconnecting);
  const { disconnectFromVpn } = useDisconnectFromVpn();

  if (!compact) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-40 justify-center"
        aria-label="Disconnect"
        disabled={isWaiting || disabled}
        onClick={() => disconnectFromVpn(connectionId)}
      >
        {isWaiting ? <WaterLoader /> : <Link2Off />}
        {isWaiting ? "Please wait" : "Disconnect"}
      </Button>
    );
  }

  return (
    <Tooltip content="Disconnect VPN">
      <Button
        size="icon"
        variant="ghost"
        aria-label="Disconnect from VPN"
        onClick={(e) => {
          e.stopPropagation()
          disconnectFromVpn(connectionId)
        }}
        className="group text-green-500 hover:text-destructive"
        disabled={isWaiting || disabled}
      >
        {
          !isWaiting && (
            <>
              <span className="block group-hover:hidden">
                <Link2 />
              </span>
              <span className="hidden group-hover:block">
                <Link2Off />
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
