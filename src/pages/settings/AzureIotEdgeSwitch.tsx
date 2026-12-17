import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { edgeConfigApiHooks } from "@/api/edgeConfig/edgeConfigApiHooks";
import { usePermissions } from "@/features/authorization/permissions/use-permissions";
import { PERMISSION_KEYS } from "@/features/authorization/permissions/permission-keys";
import { usePlatformFunctions, useUpdatePlatformFunctions } from "@/features/PlatformFunctions/platformFunctionsApi";
import { CHANGED_BLOCK, usePendingChanges } from "./pendingChanges";
import { IOTEDGE_AGENT_VARIABLES, IOTEDGE_HUB_VARIABLES, IOTEDGE_PROVISIONING_VARIABLES, IOTEDGE_REGISTRY_VARIABLES } from "./TemplatesSettings";

const IOTEDGE_VARIABLE_NAMES = [
  ...IOTEDGE_REGISTRY_VARIABLES,
  ...IOTEDGE_AGENT_VARIABLES,
  ...IOTEDGE_HUB_VARIABLES,
  ...IOTEDGE_PROVISIONING_VARIABLES,
].map((variable) => variable.name);

/** The page owns the drafts so the IoT Edge options appear as soon as a switch is flipped, before saving. */
export default function AzureIotEdgeSwitch({
  checked,
  onChange,
  dpsChecked,
  onDpsChange,
  onSaved,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  dpsChecked: boolean;
  onDpsChange: (checked: boolean) => void;
  onSaved: () => void;
}) {
  const functionsQuery = usePlatformFunctions();
  const update = useUpdatePlatformFunctions();
  const { variablesQuery, deleteVariableMutation } = edgeConfigApiHooks.useDeviceTemplateVariables();
  const { hasPermission: canWrite, noPermissionsMessage } = usePermissions({ permissionKey: PERMISSION_KEYS.PLATFORM_CONFIG_WRITE });

  const functions = functionsQuery.data;
  const saved = functions?.azure_iot_edge_enabled ?? true;
  const dpsSaved = functions?.azure_dps_enabled ?? true;
  const changed = checked !== saved;
  const dpsChanged = dpsChecked !== dpsSaved;
  const disabled = !functions || !canWrite || update.isPending;

  // Both flags are one platform setting, so they are saved together in a single request.
  usePendingChanges("azure-iot-edge-switch", {
    label: "Azure IoT Edge configuration",
    dirty: changed || dpsChanged,
    // Saved before the IoT Edge variables so they are written to devices that already render the section.
    order: -1,
    warning: changed && !checked ? "Disabling Azure IoT Edge also removes its variables from all devices." : undefined,
    save: async () => {
      if (!functions) return;
      await update.mutateAsync({ ...functions, azure_iot_edge_enabled: checked, azure_dps_enabled: dpsChecked });
      if (!checked) {
        const stored = variablesQuery.data ?? {};
        for (const name of IOTEDGE_VARIABLE_NAMES) {
          if (name in stored) await deleteVariableMutation.mutateAsync(name);
        }
      }
      onSaved();
    },
  });

  return (
    <div className="space-y-3">
      <div className={cn("flex items-center justify-between gap-6 rounded-lg border bg-background px-6 py-4 shadow-xs", changed && CHANGED_BLOCK)}>
        <div className="space-y-1">
          <Label htmlFor="azureIotEdge" className="cursor-pointer">
            Azure IoT Edge configuration
          </Label>
          <p className="text-sm text-muted-foreground">
            When disabled, the Azure IoT Edge section is left out of the device configuration of all devices. Devices
            are still registered in the IoT Hub when they are created.
          </p>
        </div>
        <Switch
          id="azureIotEdge"
          checked={checked}
          disabled={disabled}
          title={canWrite ? undefined : noPermissionsMessage}
          onCheckedChange={onChange}
        />
      </div>
      {checked && (
        <div className={cn("flex items-center justify-between gap-6 rounded-lg border bg-background px-6 py-4 shadow-xs", dpsChanged && CHANGED_BLOCK)}>
          <div className="space-y-1">
            <Label htmlFor="azureDps" className="cursor-pointer">
              Support DPS (TPM) provisioning
            </Label>
            <p className="text-sm text-muted-foreground">
              When enabled, new devices can be created with TPM/DPS and a DPS ID scope is required below. When disabled,
              new devices can only use manual (SAS) provisioning. Devices that already use DPS keep their configuration.
            </p>
          </div>
          <Switch
            id="azureDps"
            checked={dpsChecked}
            disabled={disabled}
            title={canWrite ? undefined : noPermissionsMessage}
            onCheckedChange={onDpsChange}
          />
        </div>
      )}
    </div>
  );
}
