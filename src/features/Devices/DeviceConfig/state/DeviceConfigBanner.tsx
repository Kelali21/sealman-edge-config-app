import type { ReactNode } from "react";
import { CheckCircleIcon, ClockIcon } from "@heroicons/react/24/outline";
import { Button } from "@/components/ui/button";
import { WaterLoader } from "@/components/ui/water-loader";
import { cn } from "@/lib/utils";
import { withPermissionRequiredTooltip } from "@/features/authorization/permissions/withPermissionRequiredTooltip";
import { PERMISSION_KEYS } from "@/features/authorization/permissions/permission-keys";
import type { DeviceConfigState } from "@/api/edgeConfig/deviceConfigState";
import ApplyCountdown from "./ApplyCountdown";
import { deviceConfigMessages as msg } from "./deviceConfigMessages";

const GuardedButton = withPermissionRequiredTooltip(Button);

const TONES = {
  green: "border-green-200 bg-green-50 text-green-900",
  yellow: "border-yellow-300 bg-yellow-50 text-yellow-900",
  blue: "border-blue-200 bg-blue-50 text-blue-900",
  red: "border-red-200 bg-red-50 text-red-900",
  grey: "border-slate-200 bg-slate-50 text-slate-700",
} as const;

function Banner({ tone, children, testId }: { tone: keyof typeof TONES; children: ReactNode; testId: string }) {
  return (
    <div role="status" data-testid={testId} className={cn("rounded-lg border px-4 py-3 text-sm", TONES[tone])}>
      {children}
    </div>
  );
}

interface DeviceConfigBannerProps {
  config: DeviceConfigState;
  deviceId: string;
  isOffline: boolean;
  /** The cmd proxy module is Connected, so a waiting config can be applied immediately. */
  canApplyNow: boolean;
  hasConnectionProblem?: boolean;
  isRetrying: boolean;
  isApplyingNow: boolean;
  onRetry: () => void;
  onApplyNow: () => void;
}

function FailedDetails({ config }: { config: DeviceConfigState }) {
  const attempt = config.apply.last_attempt;
  const failed = msg.banner.failed;
  const lines = [
    attempt?.error,
    attempt?.command_status ? failed.commandStatus(attempt.command_status) : null,
    attempt?.rolled_back === false ? failed.notRolledBack : null,
    attempt?.rollback_error ? failed.rollbackError(attempt.rollback_error) : null,
  ].filter((line): line is string => Boolean(line));

  if (lines.length === 0) return null;
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-xs font-medium">{failed.details}</summary>
      <div className="mt-1 space-y-1 break-words text-xs">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </details>
  );
}

function PrimaryBanner({ config, deviceId, isOffline, canApplyNow, isRetrying, isApplyingNow, onRetry, onApplyNow }: DeviceConfigBannerProps) {
  switch (config.state) {
    case "applying": {
      const { apply } = config;
      const applying = apply.phase === "applying";
      const copy = applying ? msg.banner.applying : msg.banner.waiting;
      return (
        <Banner tone={applying ? "blue" : "yellow"} testId={applying ? "device-config-banner-applying" : "device-config-banner-waiting"}>
          <div className="flex items-start gap-3">
            {applying ? <WaterLoader className="mt-0.5 h-5 w-5" /> : <ClockIcon className="mt-0.5 h-5 w-5 shrink-0" />}
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <p className="font-medium">{copy.title}</p>
                <p>{copy.description}</p>
                {apply.has_newer_changes && <p className="mt-1 font-medium">{copy.newerChanges}</p>}
                {!applying && isApplyingNow && <p className="mt-1">{msg.banner.waiting.triggering}</p>}
              </div>
              {!isOffline && !applying &&
                (apply.next_poll_at ? (
                  <ApplyCountdown
                    nextPollAt={apply.next_poll_at}
                    pollIntervalSeconds={apply.poll_interval_seconds}
                  />
                ) : (
                  <p className="text-sm">{msg.countdown.waiting}</p>
                ))}
            </div>
            {canApplyNow && (
              <GuardedButton
                deviceId={deviceId}
                permissionKey={PERMISSION_KEYS.DEVICE_NETWORK_WRITE}
                size="sm"
                variant="outline"
                disabled={isApplyingNow || applying}
                aria-busy={isApplyingNow}
                onClick={onApplyNow}
              >
                {isApplyingNow && <WaterLoader />}
                {isApplyingNow ? msg.actions.waitingForCommand : msg.actions.applyNow}
              </GuardedButton>
            )}
          </div>
        </Banner>
      );
    }
    case "failed": {
      const phase = config.apply.last_attempt?.phase;
      const reason =
        phase === "write" ? msg.banner.failed.writePhase : phase === "device" ?
          (config.apply.last_attempt?.rolled_back === true ? msg.banner.failed.devicePhase : msg.banner.failed.devicePhaseUnconfirmed) :
          msg.banner.failed.unknownPhase;
      return (
        <Banner tone="red" testId="device-config-banner-failed">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{msg.banner.failed.title}</p>
              <p>{reason}</p>
              <FailedDetails config={config} />
            </div>
            <GuardedButton
              deviceId={deviceId}
              permissionKey={PERMISSION_KEYS.DEVICE_NETWORK_WRITE}
              size="sm"
              variant="outline"
              disabled={isRetrying}
              aria-busy={isRetrying}
              onClick={onRetry}
            >
              {isRetrying && <WaterLoader />}
              {msg.actions.retry}
            </GuardedButton>
          </div>
        </Banner>
      );
    }
    case "unapplied_changes":
      return (
        <Banner tone="yellow" testId="device-config-banner-unapplied">
          <p className="font-medium">{msg.banner.unapplied.title}</p>
          <p>{msg.banner.unapplied.description}</p>
        </Banner>
      );
    case "up_to_date":
      return (
        <div role="status" data-testid="device-config-banner-up-to-date" className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-medium text-green-800">
          <CheckCircleIcon className="h-4 w-4" />
          {msg.banner.upToDate.title}
        </div>
      );
  }
}

/** One primary banner for the server state (applying > failed > unapplied > up to date), plus the offline strip. */
export default function DeviceConfigBanner(props: DeviceConfigBannerProps) {
  const { config, isOffline, hasConnectionProblem } = props;
  const showOfflineStrip = isOffline && (config.state === "unapplied_changes" || config.state === "applying");

  return (
    <div className="space-y-2">
      <PrimaryBanner {...props} />
      {showOfflineStrip && (
        <Banner tone="grey" testId="device-config-banner-offline">
          {msg.banner.offline}
        </Banner>
      )}
      {hasConnectionProblem && (
        <p role="status" className="text-xs text-muted-foreground">
          {msg.banner.connectionProblem}
        </p>
      )}
    </div>
  );
}
