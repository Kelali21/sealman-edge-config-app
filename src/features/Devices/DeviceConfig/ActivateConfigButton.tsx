import { ExclamationTriangleIcon } from "@heroicons/react/24/solid";
import { WaterLoader } from "@/components/ui/water-loader";
import { Button } from "@/components/ui/button";
import { withPermissionRequiredTooltip } from "@/features/authorization/permissions/withPermissionRequiredTooltip";
import { PERMISSION_KEYS } from "@/features/authorization/permissions/permission-keys";
import { useDeviceConfigState } from "./state/context";
import { deviceConfigMessages as msg } from "./state/deviceConfigMessages";
import { useConfirmedActivate } from "./state/useConfirmedActivate";

const GuardedButton = withPermissionRequiredTooltip(Button);

/** Writes the saved (desired) config to the device. Enabled only while there is something to activate. */
export function ActivateConfigButton() {
  const { deviceId, config, isActivating } = useDeviceConfigState();
  const { request, dialog } = useConfirmedActivate();

  const state = config?.state;
  // After a failed attempt the saved changes are still unapplied, so activating again is the retry.
  const canActivate = state === "unapplied_changes" || state === "failed" ||
    (state === "applying" && config?.apply.phase === "waiting" && config.apply.has_newer_changes);
  const disabled = isActivating || !canActivate;

  return (
    <div className="flex items-center gap-2">
      <GuardedButton
        deviceId={deviceId}
        permissionKey={PERMISSION_KEYS.DEVICE_NETWORK_WRITE}
        disabled={disabled}
        aria-busy={isActivating}
        onClick={() => request()}
      >
        {isActivating && <WaterLoader />}
        {state === "unapplied_changes" && (
          <span role="img" aria-label={msg.attention.unappliedChangesIcon} className="inline-flex">
            <ExclamationTriangleIcon className="text-yellow-300" aria-hidden="true" />
          </span>
        )}
        {msg.actions.activate}
      </GuardedButton>
      {dialog}
    </div>
  );
}
