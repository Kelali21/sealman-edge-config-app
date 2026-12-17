import React, { useState } from "react";
import { useParams } from "react-router-dom";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { ComputerDesktopIcon, CpuChipIcon, GlobeAltIcon, InformationCircleIcon } from "@heroicons/react/24/outline";
import { WaterLoader } from "@/components/ui/water-loader";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { edgeConfigApi } from "../../../api/edgeConfig/edgeConfigApi";
import { toast } from "react-toastify";
import Badge, { BadgeColor } from "../../../components/Typography/Badge";
import { CMD_PROXY_MODULE_NAME } from "@/api/edgeConfig/moduleNames";
import { withPermissionRequiredTooltip } from "@/features/authorization/permissions/withPermissionRequiredTooltip";
import { PERMISSION_KEYS } from "@/features/authorization/permissions/permission-keys";
import type { DeviceConfigChange } from "@/api/edgeConfig/deviceConfigState";
import { cn } from "@/lib/utils";
import { CHANGED_CARD_CLASS, CHANGED_FIELD_CLASS, DIRTY_FIELD_CLASS, formatOldValue, getLanChanges, type InterfaceChanges, type LanInterfaceName } from "./state/deviceConfigChanges";
import { deviceConfigMessages as msg } from "./state/deviceConfigMessages";
import type { LanFormIface } from "./state/sectionForms";
import { SaveErrorAlert } from "./state/SectionFeedback";
import { useSaveDeviceConfigSection, useSectionForm } from "./state/useSectionForm";

interface NetworkInfo {
  interface_state: string;
  current_mode: string;
  current_ip: string;
  current_subnet: string;
  current_gateway: string;
  current_dns: string | Array<string>;
}

const GuardedButton = withPermissionRequiredTooltip(Button);

const LAN_FORMS: { name: LanInterfaceName; title: string; icon: React.ReactNode }[] = [
  { name: "lan1", title: "LAN1", icon: <ComputerDesktopIcon className="h-5 w-5" /> },
  { name: "lan2", title: "LAN2", icon: <GlobeAltIcon className="h-5 w-5" /> },
  { name: "lan3", title: "LAN3", icon: <CpuChipIcon className="h-5 w-5" /> },
];

const changedTitle = (change: DeviceConfigChange | undefined) => {
  const old = formatOldValue(change);
  return old === undefined ? undefined : msg.changes.currentOnDevice(old);
};

export default function DeviceIpSetup({ activeInterface }: { activeInterface?: LanInterfaceName }) {
  const { deviceId } = useParams();
  if (!deviceId) throw new Error("No deviceId provided in URL params")

  return (
    <div>
      <InterfacesForm deviceId={deviceId} activeInterface={activeInterface} />
    </div>
  )
}


/**
 * Displays multiple forms and a button to submit them. Saving stores the interfaces as desired config only;
 * it is written to the device when the config is activated.
 */
function InterfacesForm({ deviceId, activeInterface }: { deviceId: string; activeInterface?: LanInterfaceName }) {
  const { form, desiredForm, changes, update } = useSectionForm("lan");
  const { save, isSaving, error } = useSaveDeviceConfigSection("lan");
  const lanChanges = getLanChanges(changes);

  const handleSubmit = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    save(form);
  }

  const handleChange = (interfaceName: LanInterfaceName, name: string, value: string | boolean) => {
    update((prev) => ({
      ...prev,
      [interfaceName]: { ...prev[interfaceName], [name]: value },
    }));
  }

  const visible = LAN_FORMS.filter(({ name }) => (!activeInterface || activeInterface === name) && form[name] !== undefined);

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className={cn("grid gap-4", !activeInterface && "xl:grid-cols-2")}>
        {visible.map(({ name, title, icon }) => (
          <InterfaceForm
            key={name}
            interfaceName={name}
            title={title}
            icon={icon}
            config={form[name] as LanFormIface}
            desiredConfig={desiredForm[name] ?? (form[name] as LanFormIface)}
            ifaceChanges={lanChanges[name]}
            handleChange={handleChange} />
        ))}
      </div>
      <SaveErrorAlert error={error} />
      <div className="flex justify-end">
        <GuardedButton deviceId={deviceId} permissionKey={PERMISSION_KEYS.DEVICE_NETWORK_WRITE} type="submit" disabled={isSaving} aria-busy={isSaving}>
          {isSaving && <WaterLoader />}
          {msg.actions.save}
        </GuardedButton>
      </div>
    </form>
  )
}

interface InterfaceFormProps {
  interfaceName: LanInterfaceName
  title: string
  icon: React.ReactNode
  /** The form values: unsaved edits if any, otherwise the saved ones. */
  config: LanFormIface
  /** The saved (desired) values, to tell unsaved edits apart. */
  desiredConfig: LanFormIface
  /** Saved changes that are not applied on the device yet (yellow marks). */
  ifaceChanges: InterfaceChanges
  handleChange: (interfaceName: LanInterfaceName, name: string, value: string | boolean) => void
}

const STATIC_FIELDS = [
  { name: "ip", label: "IP address", placeholder: "e.g. 192.168.10.10", required: true },
  { name: "subnet", label: "Subnet (prefix length)", placeholder: "e.g. 24", required: true },
  { name: "gw", label: "Gateway", placeholder: "e.g. 192.168.10.1", required: false },
  { name: "dns", label: "DNS server", placeholder: "e.g. 192.168.10.1", required: false },
] as const;

function InterfaceForm({ config, desiredConfig, ifaceChanges, interfaceName, handleChange, title, icon }: InterfaceFormProps) {
  const { deviceId } = useParams();
  const [modalData, setModalData] = useState<NetworkInfo | null>(null);
  const [moduleGuardMessage, setModuleGuardMessage] = useState<string | null>(null);
  const [isLoadingModal, setIsLoadingModal] = useState(false);

  const handleFormChange = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = ev.target;
    handleChange(interfaceName, name, value);
  }

  const isDhcp = config.dhcp;
  const isEdited = (field: keyof LanFormIface) => (config[field] ?? "") !== (desiredConfig[field] ?? "");

  const handleInfoClick = async () => {
    setIsLoadingModal(true)
    try {
      const modules = await edgeConfigApi.getModules(deviceId);
      const cmdProxyModule = modules?.find((module: { moduleName: string; connectionState: string }) => module.moduleName === CMD_PROXY_MODULE_NAME);

      if (!cmdProxyModule) {
        setModuleGuardMessage(`This action requires module '${CMD_PROXY_MODULE_NAME}' to be installed on this device.`);
        return;
      }

      if (cmdProxyModule.connectionState !== "Connected") {
        setModuleGuardMessage(`This action requires module '${CMD_PROXY_MODULE_NAME}' to be connected on this device.`);
        return;
      }

      const data = await edgeConfigApi.getDeviceCmdNmConfig(deviceId);
      const networkInfo = data.network[interfaceName];

      let currentMode = "STATIC"
      if (networkInfo.dhcp){
        currentMode = "DHCP"
      }
      let interfaceState = "inactive"
      if (networkInfo.current_ip !== null){
        interfaceState = "active"
      }

      setModalData({
        interface_state: interfaceState,
        current_mode: currentMode,
        current_ip: networkInfo.current_ip || "N/A",
        current_subnet: networkInfo.current_subnet || "N/A",
        current_gateway: networkInfo.current_gateway || "N/A",
        current_dns: networkInfo.current_dns || "N/A"
      });
    } catch (error) {
      toast.error(`Could not load the network info for ${interfaceName}`);
    }
    finally {
      setIsLoadingModal(false);
    }
  }

  return (
    <div className={cn("space-y-6 rounded-lg border bg-background p-5", ifaceChanges.card && CHANGED_CARD_CLASS)} data-changed={ifaceChanges.card || undefined}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">{icon}</span>
          <h3 className="text-base font-semibold leading-none tracking-tight">{title}</h3>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={handleInfoClick} className="text-muted-foreground">
          <InformationCircleIcon className="h-4 w-4" />
          Current status
        </Button>
      </div>

      <div className="flex flex-col gap-3">
        <Label>IP configuration</Label>
        <div
          role="radiogroup"
          aria-label={`${title} IP configuration`}
          title={ifaceChanges.fields.has("dhcp") ? msg.changes.currentOnDevice(ifaceChanges.fields.get("dhcp")?.old === true ? "DHCP" : "Static") : undefined}
          className={cn(
            "inline-flex self-start rounded-md border bg-muted p-1 text-sm",
            ifaceChanges.fields.has("dhcp") && CHANGED_FIELD_CLASS,
          )}
        >
          {[
            { dhcp: true, label: "Automatic (DHCP)" },
            { dhcp: false, label: "Static" },
          ].map((option) => (
            <button
              key={option.label}
              type="button"
              role="radio"
              aria-checked={isDhcp === option.dhcp}
              onClick={() => handleChange(interfaceName, "dhcp", option.dhcp)}
              className={`rounded px-3 py-1.5 font-medium transition-colors ${
                isDhcp === option.dhcp
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {isDhcp ? (
        <div className="flex gap-2 rounded-md border border-dashed bg-muted/40 p-3 text-sm text-muted-foreground">
          <InformationCircleIcon className="h-5 w-5 shrink-0" />
          <p>
            IP address, subnet, gateway and DNS are obtained automatically from the DHCP server in this network.
            Use <span className="font-medium text-foreground">Current status</span> to see the assigned values.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Enter the address settings for this interface manually.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {STATIC_FIELDS.map((field) => (
              <div key={field.name} className="space-y-1.5">
                <Label htmlFor={`${interfaceName}-${field.name}`}>
                  {field.label}
                  {field.required ? <span className="text-destructive"> *</span> : <span className="font-normal text-muted-foreground"> (optional)</span>}
                </Label>
                <Input
                  id={`${interfaceName}-${field.name}`}
                  type="text"
                  name={field.name}
                  placeholder={field.placeholder}
                  value={config[field.name] ?? ""}
                  className={cn(ifaceChanges.fields.has(field.name) && CHANGED_FIELD_CLASS, isEdited(field.name) && DIRTY_FIELD_CLASS)}
                  title={changedTitle(ifaceChanges.fields.get(field.name))}
                  onChange={handleFormChange}
                  required={field.required}
                />
              </div>
            ))}
          </div>
        </div>
      )}
      {isLoadingModal && (
        <Dialog open>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="sr-only">Loading</DialogTitle>
              <DialogDescription className="flex items-center gap-2">
                <WaterLoader className="h-5 w-5" />
                Requesting current network config...
              </DialogDescription>
            </DialogHeader>
          </DialogContent>
        </Dialog>
      )}

      <Dialog open={Boolean(moduleGuardMessage) && !isLoadingModal} onOpenChange={(open) => !open && setModuleGuardMessage(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Action not available</DialogTitle>
            <DialogDescription>{moduleGuardMessage}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setModuleGuardMessage(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(modalData) && !isLoadingModal} onOpenChange={(open) => !open && setModalData(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Current Network of {interfaceName.toUpperCase()}</DialogTitle>
            <DialogDescription className="sr-only">Current network configuration reported by the device</DialogDescription>
          </DialogHeader>
          {modalData && (
            <Table>
              <TableBody>
                <TableRow>
                  <TableCell className="font-medium">State</TableCell>
                  <TableCell>{(modalData.interface_state === "active") ?
                    <Badge color={BadgeColor.Green}>ACTIVE</Badge> : <Badge color={BadgeColor.Yellow}>INACTIVE</Badge>}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-medium">Mode</TableCell>
                  <TableCell>{modalData.current_mode}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-medium">IP</TableCell>
                  <TableCell>{modalData.current_ip}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-medium">Subnet</TableCell>
                  <TableCell>{modalData.current_subnet}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-medium">Gateway</TableCell>
                  <TableCell>{modalData.current_gateway}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-medium">DNS</TableCell>
                  <TableCell>
                    {typeof modalData.current_dns === "string"
                      ? modalData.current_dns
                      : <ul>{modalData.current_dns.map((ip, index) => <li key={index}>{ip}</li>)}</ul>}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          )}
          <DialogFooter>
            <Button onClick={() => setModalData(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
