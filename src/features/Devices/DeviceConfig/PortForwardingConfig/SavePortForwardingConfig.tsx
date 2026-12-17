import { Button } from "@/components/ui/button";
import { WaterLoader } from "@/components/ui/water-loader";
import { withPermissionRequiredTooltip } from "@/features/authorization/permissions/withPermissionRequiredTooltip";
import { PERMISSION_KEYS } from "@/features/authorization/permissions/permission-keys";
import { usePortForwardingConfig } from "./useContext";
import { deviceConfigMessages as msg } from "../state/deviceConfigMessages";

const GuardedButton = withPermissionRequiredTooltip(Button);

export default function SavePortForwardingConfig({
  deviceId,
}: {
  deviceId: string;
}) {
  const { save, isSaving } = usePortForwardingConfig();

  return (
    <GuardedButton
      deviceId={deviceId}
      permissionKey={PERMISSION_KEYS.DEVICE_NETWORK_WRITE}
      disabled={isSaving}
      aria-busy={isSaving}
      onClick={save}
    >
      {isSaving && <WaterLoader />}
      {msg.actions.save}
    </GuardedButton>
  );
}
