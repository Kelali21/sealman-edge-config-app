import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { WaterLoader } from "@/components/ui/water-loader";
import { withPermissionRequiredTooltip } from "@/features/authorization/permissions/withPermissionRequiredTooltip";
import { PERMISSION_KEYS } from "@/features/authorization/permissions/permission-keys";
import { cn } from "@/lib/utils";
import { CHANGED_FIELD_CLASS, DIRTY_FIELD_CLASS, formatOldValue, getFieldChanges } from "../state/deviceConfigChanges";
import { deviceConfigMessages as msg } from "../state/deviceConfigMessages";
import { SaveErrorAlert } from "../state/SectionFeedback";
import { useSaveDeviceConfigSection, useSectionForm } from "../state/useSectionForm";
import { fallbackToLines, linesToFallback, MAX_FALLBACK_SERVERS, ntpErrors, stripWhitespace } from "./ntpValidation";

const GuardedButton = withPermissionRequiredTooltip(Button);

const currentOnDevice = (old: string | undefined) =>
  old === undefined ? undefined : msg.changes.currentOnDevice(old === "" ? "(empty)" : old.split(" ").join(", "));

/** Time synchronisation: saving stores the settings as desired config; they are written to the device on activation. */
export default function DeviceNtpConfig() {
  const { deviceId } = useParams();
  if (!deviceId) throw new Error("No deviceId provided in URL params");

  const { form, desiredForm, changes, update } = useSectionForm("ntp");
  const { save, isSaving, error } = useSaveDeviceConfigSection("ntp");
  const fieldChanges = getFieldChanges(changes);

  // The saved list is space separated; the textarea holds one server per line (a new line needs its own state).
  const [fallbackText, setFallbackText] = useState(() => fallbackToLines(form.fallback_servers));
  useEffect(() => {
    setFallbackText((text) => (linesToFallback(text) === form.fallback_servers ? text : fallbackToLines(form.fallback_servers)));
  }, [form.fallback_servers]);

  const errors = ntpErrors(form.ntp_server, fallbackText);
  const hasErrors = Object.keys(errors).length > 0;

  const handleSubmit = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (!hasErrors) save(form);
  };

  const serverChanged = fieldChanges.has("ntp_server");
  const fallbackChanged = fieldChanges.has("fallback_servers");

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border bg-background p-4">
      <div className="space-y-1.5">
        <h2 className="text-lg font-semibold leading-none tracking-tight">Time synchronization (NTP)</h2>
        <p className="text-sm text-muted-foreground">Time servers the device synchronizes its clock with.</p>
      </div>

      <div className="grid gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="ntp-ntp_server">NTP server</Label>
          <Input
            id="ntp-ntp_server"
            name="ntp_server"
            value={form.ntp_server}
            placeholder="e.g. ntp.example.com"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={!!errors.ntp_server}
            className={cn(serverChanged && CHANGED_FIELD_CLASS, form.ntp_server !== desiredForm.ntp_server && DIRTY_FIELD_CLASS, errors.ntp_server && "border-destructive")}
            title={currentOnDevice(formatOldValue(fieldChanges.get("ntp_server")))}
            onChange={(ev) => update((prev) => ({ ...prev, ntp_server: ev.target.value.replace(/\s/g, "") }))}
          />
          {errors.ntp_server && <p className="text-xs text-destructive">{errors.ntp_server}</p>}
          <p className="text-xs text-muted-foreground">Host name or IPv4 address. Leave empty to use the default time source of the device.</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ntp-fallback_servers">Fallback servers</Label>
          <Textarea
            id="ntp-fallback_servers"
            name="fallback_servers"
            rows={MAX_FALLBACK_SERVERS}
            value={fallbackText}
            placeholder={"0.de.pool.ntp.org\n1.de.pool.ntp.org"}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={!!errors.fallback_servers}
            className={cn(fallbackChanged && CHANGED_FIELD_CLASS, form.fallback_servers !== desiredForm.fallback_servers && DIRTY_FIELD_CLASS, errors.fallback_servers && "border-destructive")}
            title={currentOnDevice(formatOldValue(fieldChanges.get("fallback_servers")))}
            onChange={(ev) => {
              const text = stripWhitespace(ev.target.value);
              setFallbackText(text);
              update((prev) => ({ ...prev, fallback_servers: linesToFallback(text) }));
            }}
          />
          {errors.fallback_servers && <p className="text-xs text-destructive">{errors.fallback_servers}</p>}
          <p className="text-xs text-muted-foreground">
            One host name or IPv4 address per line, at most {MAX_FALLBACK_SERVERS}. They are used if the NTP server is not reachable. Leave empty for the default servers.
          </p>
        </div>
      </div>

      <SaveErrorAlert error={error} />
      <div className="flex justify-end">
        <GuardedButton deviceId={deviceId} permissionKey={PERMISSION_KEYS.DEVICE_NETWORK_WRITE} type="submit" disabled={isSaving || hasErrors} aria-busy={isSaving}>
          {isSaving && <WaterLoader />}
          {msg.actions.save}
        </GuardedButton>
      </div>
    </form>
  );
}
