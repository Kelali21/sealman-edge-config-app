import { useState } from "react";
import { ComputerDesktopIcon, WifiIcon } from "@heroicons/react/24/outline";
import { cn } from "@/lib/utils";
import type { LanInterfaceName } from "@/api/edgeConfig/deviceConfigState";
import DeviceIpSetup from "./DeviceIpSetup";
import { Cellular } from "./DeviceCellularConfig";
import { getLanChanges } from "./state/deviceConfigChanges";
import { useDeviceConfigState, useLanInterfaces } from "./state/context";
import { deviceConfigMessages as msg } from "./state/deviceConfigMessages";
import { useSectionForm } from "./state/useSectionForm";

type InterfaceTab = LanInterfaceName | "cellular";

const TABS: { id: InterfaceTab; label: string; icon: typeof ComputerDesktopIcon }[] = [
  { id: "lan1", label: "LAN1", icon: ComputerDesktopIcon },
  { id: "lan2", label: "LAN2", icon: ComputerDesktopIcon },
  { id: "lan3", label: "LAN3", icon: ComputerDesktopIcon },
  { id: "cellular", label: "Cellular", icon: WifiIcon },
];

export default function NetworkInterfaceTabs() {
  const [active, setActive] = useState<InterfaceTab>("lan1");
  const { changes: lanChanges } = useSectionForm("lan");
  const { changed: cellularChanged } = useSectionForm("cellular");
  const hasCellular = useDeviceConfigState().config?.sections.cellular.desired.cellular === true;
  const lanInterfaces = useLanInterfaces();
  const tabs = TABS.filter((tab) => (tab.id === "cellular" ? hasCellular : lanInterfaces.includes(tab.id)));
  const current = tabs.some((tab) => tab.id === active) ? active : tabs[0].id;
  const lan = getLanChanges(lanChanges);
  const lanHasChanges = (name: LanInterfaceName) => lan[name].card || lan[name].removed || lan[name].fields.size > 0;
  const hasChanges: Record<InterfaceTab, boolean> = {
    lan1: lanHasChanges("lan1"),
    lan2: lanHasChanges("lan2"),
    lan3: lanHasChanges("lan3"),
    cellular: cellularChanged,
  };

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Network interfaces" className="flex gap-1 border-b">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`network-tab-${id}`}
            aria-selected={current === id}
            aria-controls={`network-panel-${id}`}
            onClick={() => setActive(id)}
            className={cn(
              "-mb-px flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition-colors",
              current === id
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="h-5 w-5" />
            {label}
            {hasChanges[id] && (
              <span
                role="img"
                aria-label={msg.attention.tabHasChanges}
                title={msg.attention.tabHasChanges}
                className="inline-block h-2 w-2 rounded-full bg-yellow-400"
              />
            )}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`network-panel-${current}`} aria-labelledby={`network-tab-${current}`}>
        {current === "cellular" ? <Cellular /> : <DeviceIpSetup activeInterface={current} />}
      </div>
    </div>
  );
}
