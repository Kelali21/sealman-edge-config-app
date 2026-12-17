import { InformationCircleIcon } from "@heroicons/react/24/outline";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** What the modes of a NAT rule mean in practice. */
export default function NatModeHelp() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Explain the NAT modes"
          className="rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <InformationCircleIcon className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-96 space-y-3 text-sm">
        <div className="space-y-1">
          <p className="font-medium">DNAT only</p>
          <p className="text-muted-foreground">
            Traffic sent to the external IP on the external interface is forwarded to the internal machine. Use it to make the machine
            reachable from that network. Connections which the machine starts itself are not changed by this rule.
          </p>
        </div>
        <div className="space-y-1">
          <p className="font-medium">SNAT only</p>
          <p className="text-muted-foreground">
            Connections which the internal machine starts towards the external network appear with the external IP as sender. The machine
            can not be reached under that IP.
          </p>
        </div>
        <div className="space-y-1">
          <p className="font-medium">DNAT + SNAT (1:1 NAT)</p>
          <p className="text-muted-foreground">
            Both together: the machine is reachable under the external IP and appears with that IP towards the external network. The
            machine is always represented by the same external address.
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
