import { DeviceNatConfigRulesContext } from "./context";
import { useContext } from "react";
import { WaterLoader } from "@/components/ui/water-loader";
import { Button } from "@/components/ui/button";
import { withPermissionRequiredTooltip } from "@/features/authorization/permissions/withPermissionRequiredTooltip";
import { PERMISSION_KEYS } from "@/features/authorization/permissions/permission-keys";
import { deviceConfigMessages as msg } from "../state/deviceConfigMessages";

const GuardedButton = withPermissionRequiredTooltip(Button);

export default function SaveNat() {
  const { postConfig, postIsPending, deviceId } = useContext(
    DeviceNatConfigRulesContext
  );

  return (
    <GuardedButton
        deviceId={deviceId}
        permissionKey={PERMISSION_KEYS.DEVICE_NETWORK_WRITE}
        onClick={postConfig}
        disabled={postIsPending}
        aria-busy={postIsPending}
      >
        {postIsPending && <WaterLoader />}
        {msg.actions.save}
      </GuardedButton>
  );
}
