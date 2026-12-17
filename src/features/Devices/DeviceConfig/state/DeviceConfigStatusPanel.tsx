import { ErrorState, LoadingState } from "@/components/ui/page-state";
import { getErrorMessage } from "@/lib/errors";
import { useDeviceConfigState } from "./context";
import DeviceConfigBanner from "./DeviceConfigBanner";
import { deviceConfigMessages as msg } from "./deviceConfigMessages";
import { useConfirmedActivate } from "./useConfirmedActivate";

/** Banner area under the section title. Renders nothing until the first state is loaded. */
export default function DeviceConfigStatusPanel() {
  const { deviceId, config, isOffline, cmdProxyConnected, hasConnectionProblem, isActivating, isApplyingNow, applyNow } =
    useDeviceConfigState();
  const { request, dialog } = useConfirmedActivate();

  if (!config) return null;

  return (
    <>
      <DeviceConfigBanner
        config={config}
        deviceId={deviceId}
        isOffline={isOffline}
        canApplyNow={config.state === "applying" && cmdProxyConnected}
        hasConnectionProblem={hasConnectionProblem}
        isRetrying={isActivating}
        isApplyingNow={isApplyingNow || isActivating}
        onRetry={() => request()}
        onApplyNow={() => void applyNow()}
      />
      {dialog}
    </>
  );
}

/** First load of the state: the tabs need it, so they wait for it and offer a retry when it failed. */
export function DeviceConfigStateGate({ children }: { children: React.ReactNode }) {
  const { isLoading, config, error, refetch } = useDeviceConfigState();

  if (config) return <>{children}</>;
  if (isLoading) return <LoadingState label={msg.load.loading} />;
  return <ErrorState title={msg.load.errorTitle} message={getErrorMessage(error)} onRetry={refetch} />;
}
