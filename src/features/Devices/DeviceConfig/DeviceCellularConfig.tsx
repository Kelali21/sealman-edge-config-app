import type { FormEvent } from "react";
import { InformationCircleIcon, WifiIcon } from "@heroicons/react/24/outline";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { WaterLoader } from "@/components/ui/water-loader";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { withPermissionRequiredTooltip } from "@/features/authorization/permissions/withPermissionRequiredTooltip";
import { PERMISSION_KEYS } from "@/features/authorization/permissions/permission-keys";
import type { CellularInterfaceConfig } from "@/api/edgeConfig/deviceConfigState";
import { cn } from "@/lib/utils";
import { useDeviceConfigState } from "./state/context";
import { CHANGED_CARD_CLASS, CHANGED_FIELD_CLASS, DIRTY_FIELD_CLASS } from "./state/deviceConfigChanges";
import { deviceConfigMessages as msg } from "./state/deviceConfigMessages";
import { SaveErrorAlert } from "./state/SectionFeedback";
import { useSaveDeviceConfigSection, useSectionForm } from "./state/useSectionForm";

const GuardedButton = withPermissionRequiredTooltip(Button);
const FIELDS = [
  { name: "apn", label: "APN" },
  { name: "pin", label: "Pin", type: "password" },
  { name: "access_number", label: "Access Number" },
  { name: "auth_method", label: "Auth Method" },
  { name: "username", label: "Username" },
  { name: "password", label: "Password", type: "password" },
] as const;

export function Cellular() {
  const { deviceId, config } = useDeviceConfigState();
  const { form, desiredForm, changes, changed, update } = useSectionForm("cellular");
  const { save, isSaving, error } = useSaveDeviceConfigSection("cellular");

  if (!config?.sections.cellular.desired.cellular) {
    return (
      <div className="flex gap-2 rounded-md border border-dashed bg-muted/40 p-3 text-sm text-muted-foreground">
        <InformationCircleIcon className="h-5 w-5 shrink-0" />
        <p>This device has no cellular interface.</p>
      </div>
    );
  }

  const isChanged = (field: keyof CellularInterfaceConfig) =>
    changes.some((change) => change.path === `interface.${field}` || change.path === "interface");
  const fieldClass = (field: keyof CellularInterfaceConfig) => cn(
    isChanged(field) && CHANGED_FIELD_CLASS,
    form[field] !== desiredForm[field] && DIRTY_FIELD_CLASS,
  );
  const setField = (field: keyof CellularInterfaceConfig, value: string) =>
    update((current) => ({ ...current, [field]: value }));

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save(form);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-2">
        <div className={cn("space-y-6 rounded-lg border bg-background p-5", changed && CHANGED_CARD_CLASS)} data-changed={changed || undefined}>
          <div className="flex items-center gap-2">
            <WifiIcon className="h-5 w-5 text-muted-foreground" />
            <h3 className="text-base font-semibold leading-none tracking-tight">Cellular</h3>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cellular-state">State</Label>
            <Select value={form.state} onValueChange={(value) => setField("state", value)}>
              <SelectTrigger id="cellular-state" className={fieldClass("state")}>
                <SelectValue placeholder="Select state" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="on">on</SelectItem>
                <SelectItem value="off">off</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {FIELDS.map((field) => (
              <div key={field.name} className="space-y-1.5">
                <Label htmlFor={`cellular-${field.name}`}>{field.label}</Label>
                <Input
                  id={`cellular-${field.name}`}
                  type={"type" in field ? field.type : "text"}
                  name={field.name}
                  value={form[field.name]}
                  className={fieldClass(field.name)}
                  title={isChanged(field.name) ? msg.changes.changedNotApplied : undefined}
                  onChange={(event) => setField(field.name, event.target.value)}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
      <SaveErrorAlert error={error} />
      <div className="flex justify-end">
        <GuardedButton permissionKey={PERMISSION_KEYS.DEVICE_NETWORK_WRITE} deviceId={deviceId} type="submit" disabled={isSaving} aria-busy={isSaving}>
          {isSaving && <WaterLoader />}
          {msg.actions.save}
        </GuardedButton>
      </div>
    </form>
  );
}
