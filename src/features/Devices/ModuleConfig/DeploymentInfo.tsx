import { Link, useParams } from "react-router-dom";
import { useState } from "react";
import type { SelectHTMLAttributes } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { toast } from "react-toastify";
import Badge, { BadgeColor } from "../../../components/Typography/Badge";
import { Heading } from "../../../components/Typography/Heading";
import { ArrowPathIcon, CheckCircleIcon, ChevronDownIcon, InformationCircleIcon, XCircleIcon } from "@heroicons/react/24/outline";
import { edgeConfigApi } from "../../../api/edgeConfig/edgeConfigApi";
import DictionaryList, { DictionaryListEntries } from "../../../components/Table/DictionaryList";
import useGetComposeDeploymentStatus from "@/generated/edge-administration/hooks/useGetComposeDeploymentStatus";
import { Button } from "@/components/ui/button";
import { RestrictedTooltip } from "@/components/ui/restricted-tooltip";
import { usePermissions } from "@/features/authorization/permissions/use-permissions";
import { PERMISSION_KEYS } from "@/features/authorization/permissions/permission-keys";
import { withPermissionRequiredTooltip } from "@/features/authorization/permissions/withPermissionRequiredTooltip";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getErrorMessage } from "@/lib/errors";

interface DeploymentInfoData {
  deviceId: string;
  deploymentId?: string | null;
  success: boolean;
}

interface DeviceDeployment {
  deployment_id: number;
  deployment_name: string;
  rule_name?: string;
  desired_version_id: number;
  desired_version: number;
  state?: string;
  last_triggered_at?: string;
  last_run_id?: string;
  versions: { id: number; version: number; change_note: string }[];
}

const ACTIVE_STATES = new Set(["PENDING", "QUEUED", "DISPATCHING", "SUBMITTED"]);
const STEPS = ["Queued", "Sent to IoT Hub", "Applied on device"];
const RESULT_VISIBLE_MS = 15 * 60 * 1000;

const isActive = (state?: string) => Boolean(state) && ACTIVE_STATES.has(state!.toUpperCase());
const stepOf = (state?: string) => {
  const value = state?.toUpperCase();
  if (value === "SUBMITTED") return 1;
  if (value === "APPLIED") return 2;
  return 0;
};
const runLink = (runId: string) => `/deployments/executions?runId=${encodeURIComponent(runId)}`;

const GuardedButton = withPermissionRequiredTooltip(Button);

/** Link to the (platform-wide) execution page; greyed out without platform.config.read. */
function RunLink({ runId, className, children }: { runId: string; className: string; children: string }) {
  const { hasPermission, noPermissionsMessage } = usePermissions({ permissionKey: PERMISSION_KEYS.PLATFORM_CONFIG_READ });
  if (hasPermission) return <Link to={runLink(runId)} className={className}>{children}</Link>;
  return (
    <RestrictedTooltip show message={noPermissionsMessage}>
      <span aria-disabled="true" className="shrink-0 cursor-not-allowed text-sm font-medium text-muted-foreground opacity-60">{children}</span>
    </RestrictedTooltip>
  );
}

function useDeviceDeployments(deviceId: string) {
  return useQuery<DeviceDeployment[]>({
    queryKey: ["device-deployments", deviceId],
    queryFn: () => edgeConfigApi.getDeviceDeployments(deviceId),
    enabled: Boolean(deviceId),
    refetchInterval: (query) => (query.state.data?.some((item) => isActive(item.state)) ? 3000 : 30000),
  });
}

/** The deployment that was triggered most recently, i.e. the one currently on (or going to) the device. */
function currentDeployment(items: DeviceDeployment[]) {
  return items.reduce<DeviceDeployment | undefined>((latest, item) => {
    if (!latest) return item;
    return (item.last_triggered_at ?? "") > (latest.last_triggered_at ?? "") ? item : latest;
  }, undefined);
}

function StateBadge({ state }: { state?: string }) {
  const value = state?.toUpperCase();
  if (!value) return null;
  if (isActive(value)) {
    return (
      <Badge color={BadgeColor.Blue} className="items-center gap-1.5">
        <span className="h-2 w-2 animate-pulse rounded-full bg-blue-600" />
        {value === "QUEUED" || value === "PENDING" ? "Queued" : "In progress"}
      </Badge>
    );
  }
  if (value === "APPLIED") return <Badge color={BadgeColor.Green}>Applied</Badge>;
  if (value === "FAILED") return <Badge color={BadgeColor.Red}>Failed</Badge>;
  return <Badge color={BadgeColor.Yellow}>{value.charAt(0) + value.slice(1).toLowerCase()}</Badge>;
}

/** Prominent banner: shows that a rollout is running, and its outcome right after it finished. */
function DeploymentBanner({ current, now }: { current?: DeviceDeployment; now: number }) {
  if (!current) return null;
  const state = current.state?.toUpperCase();
  const label = `${current.deployment_name} v${current.desired_version}`;
  const detailsLink = current.last_run_id && (
    <RunLink runId={current.last_run_id} className="shrink-0 text-sm font-medium underline-offset-2 hover:underline">
      Show details
    </RunLink>
  );

  if (isActive(state)) {
    const step = stepOf(state);
    return (
      <div role="status" aria-live="polite" className="mb-4 rounded-lg border border-blue-300 bg-blue-50 p-4 text-blue-900 shadow-sm">
        <div className="flex items-center gap-3">
          <ArrowPathIcon className="h-7 w-7 shrink-0 animate-spin text-blue-600" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Deploying {label}</p>
            <p className="text-sm text-blue-800">{STEPS[step]}… this page updates automatically.</p>
          </div>
          {detailsLink}
        </div>
        <ol className="mt-4 grid grid-cols-3 gap-2">
          {STEPS.map((name, index) => (
            <li key={name}>
              <div className={`h-1.5 rounded-full ${index < step ? "bg-blue-600" : index === step ? "animate-pulse bg-blue-400" : "bg-blue-200"}`} />
              <p className={`mt-1 text-xs ${index === step ? "font-semibold" : "text-blue-700"}`}>{name}</p>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  if (state === "FAILED") {
    return (
      <div role="alert" className="mb-4 flex items-center gap-3 rounded-lg border border-red-300 bg-red-50 p-4 text-red-900 shadow-sm">
        <XCircleIcon className="h-7 w-7 shrink-0 text-red-600" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Deployment of {label} failed</p>
          <p className="text-sm text-red-800">Check the execution details and retry.</p>
        </div>
        {detailsLink}
      </div>
    );
  }

  const triggered = current.last_triggered_at ? new Date(current.last_triggered_at).getTime() : 0;
  if (state === "APPLIED" && now - triggered < RESULT_VISIBLE_MS) {
    return (
      <div role="status" className="mb-4 flex items-center gap-3 rounded-lg border border-green-300 bg-green-50 p-4 text-green-900 shadow-sm">
        <CheckCircleIcon className="h-7 w-7 shrink-0 text-green-600" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{label} was applied</p>
        </div>
        {detailsLink}
      </div>
    );
  }
  return null;
}

function SelectField({
  label,
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <div className={`relative ${className ?? ""}`}>
      <select
        aria-label={label}
        className="h-9 w-full appearance-none truncate rounded-md border bg-background pl-3 pr-9 text-sm font-normal"
        {...props}
      >
        {children}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}

/** Current deployment, its status and run link, plus choosing and deploying another targeted deployment/version. */
function DeploymentSelector({ deviceId, items, current }: { deviceId: string; items: DeviceDeployment[]; current: DeviceDeployment }) {
  const queryClient = useQueryClient();
  const [deploymentId, setDeploymentId] = useState<number | null>(null);
  const [versionId, setVersionId] = useState<number | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  const selected = items.find((item) => item.deployment_id === deploymentId) ?? current;
  const selectedVersion = selected.versions.find((version) => version.id === versionId) ?? selected.versions[0];

  const deploy = useMutation({
    mutationFn: (key: string) => edgeConfigApi.createDeviceDeploymentRun(deviceId, {
      deployment_version_id: selectedVersion.id,
      idempotency_key: key,
    }),
    onSuccess: async () => {
      toast.success(`Queued ${selected.deployment_name} v${selectedVersion.version} for this device`);
      setConfirmKey(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["device-deployments", deviceId] }),
        queryClient.invalidateQueries({ queryKey: ["deployment-history"] }),
        queryClient.invalidateQueries({ queryKey: ["deployment-runs"] }),
        queryClient.invalidateQueries({ queryKey: ["getDeploymentStatus", deviceId] }),
      ]);
    },
    onError: (error) => toast.error(`Could not deploy: ${getErrorMessage(error)}`),
  });

  if (!selectedVersion) return null;
  const busy = isActive(selected.state);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SelectField
        label="Targeted deployment"
        className="min-w-[16rem] flex-1 sm:max-w-sm"
        value={selected.deployment_id}
        onChange={(event) => { setDeploymentId(Number(event.target.value)); setVersionId(null); }}
      >
        {items.map((item) => (
          <option key={item.deployment_id} value={item.deployment_id}>
            {item.deployment_name} · v{item.desired_version}{item.deployment_id === current.deployment_id ? " (current)" : ""}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Deployment version"
        className="min-w-[9rem]"
        value={selectedVersion.id}
        onChange={(event) => setVersionId(Number(event.target.value))}
      >
        {selected.versions.map((version, index) => (
          <option key={version.id} value={version.id}>
            v{version.version}{version.id === selected.desired_version_id ? " (deployed)" : index === 0 ? " (latest)" : ""}
          </option>
        ))}
      </SelectField>
      <GuardedButton deviceId={deviceId} permissionKey={PERMISSION_KEYS.DEVICE_DEPLOYMENT_WRITE} size="sm" disabled={busy} onClick={() => setConfirmKey(crypto.randomUUID())}>Deploy</GuardedButton>
      <StateBadge state={selected.state} />
      {selected.last_run_id && (
        <RunLink runId={selected.last_run_id} className="text-sm font-medium text-blue-700 hover:underline">
          Show execution
        </RunLink>
      )}
      <Dialog open={confirmKey !== null} onOpenChange={(open) => { if (!open) setConfirmKey(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Deploy to this device</DialogTitle>
            <DialogDescription>
              {selected.deployment_name} v{selectedVersion.version} will be deployed to device {deviceId} only.
              {selected.rule_name ? ` It is targeted via the rule "${selected.rule_name}".` : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmKey(null)}>Cancel</Button>
            <Button disabled={deploy.isPending} onClick={() => confirmKey && deploy.mutate(confirmKey)}>
              {deploy.isPending ? "Deploying..." : "Deploy"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DeploymentRow({ info }: { info?: DeploymentInfoData | null }) {
  if (!info?.deploymentId) return <Badge color={BadgeColor.Gray}>None</Badge>;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge color={BadgeColor.Blue}>{info.deploymentId}</Badge>
      <Badge color={info.success ? BadgeColor.Green : BadgeColor.Yellow}>
        {info.success ? "Success" : "Pending"}
      </Badge>
    </div>
  );
}

export default function DeploymentInfo() {
  const { deviceId = "" } = useParams();

  const iotEdge = useQuery<DeploymentInfoData, AxiosError>({
    queryKey: ["getDeploymentStatus", deviceId],
    queryFn: () => edgeConfigApi.getDeploymentStatus(deviceId),
    refetchInterval: 30000, // Polling
  });
  const deployments = useDeviceDeployments(deviceId);
  const compose = useGetComposeDeploymentStatus(deviceId);

  const items = deployments.data ?? [];
  const current = currentDeployment(items);

  const tableData: DictionaryListEntries = {
    "IoTEdge-Deployment": current
      ? <DeploymentSelector key={deviceId} deviceId={deviceId} items={items} current={current} />
      : <DeploymentRow info={iotEdge.data} />,
    "Compose Deployment": <DeploymentRow info={compose.data} />,
  };

  const errorMessage = iotEdge.isError ? `${iotEdge.error.message}` : undefined;

  return (
    <div>
      <Heading processing={iotEdge.isFetching || compose.isFetching}>
        <InformationCircleIcon className="w-7 h-7 mr-1" />
        Module Deployment
      </Heading>
      <DeploymentBanner current={current} now={deployments.dataUpdatedAt} />
      <DictionaryList dictionary={tableData} processing={iotEdge.isPending} error={errorMessage} />
    </div>
  );
}
