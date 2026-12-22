import { Link, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import type { ReactNode, SelectHTMLAttributes } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { toast } from "react-toastify";
import Badge, { BadgeColor } from "../../../components/Typography/Badge";
import { ArrowPathIcon, CheckCircleIcon, ChevronDownIcon, InformationCircleIcon, XCircleIcon } from "@heroicons/react/24/outline";
import { edgeConfigApi } from "../../../api/edgeConfig/edgeConfigApi";
import DictionaryList, { DictionaryListEntries } from "../../../components/Table/DictionaryList";
import { Button } from "@/components/ui/button";
import { RestrictedTooltip } from "@/components/ui/restricted-tooltip";
import { usePermissions } from "@/features/authorization/permissions/use-permissions";
import { PERMISSION_KEYS } from "@/features/authorization/permissions/permission-keys";
import { withPermissionRequiredTooltip } from "@/features/authorization/permissions/withPermissionRequiredTooltip";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getErrorMessage } from "@/lib/errors";
import MaintenanceMode from "./MaintenanceMode";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import Spinner from "@/components/Misc/Spinner";
import {
  DeploymentVersionEditorForm,
  type Deployment as DeploymentDefinition,
  type EdgeDefinition,
  type DeploymentVersion,
} from "@/pages/deployments/DeploymentVersionPages";

interface DeploymentInfoData {
  deviceId: string;
  deploymentId?: string | null;
  success: boolean;
}

interface DeviceDeployment {
  deployment_id: number;
  deployment_name: string;
  source?: string;
  latest_trigger_source?: string;
  original_automatic_deployment?: {
    deployment_id: number;
    deployment_name: string;
    desired_version_id: number;
    desired_version: number;
    state: string;
    last_triggered_at: string;
    last_run_id: string;
  } | null;
  rule_name?: string;
  desired_version_id: number;
  desired_version: number;
  state?: string;
  last_triggered_at?: string;
  last_run_id?: string;
  versions: { id: number; version: number; change_note: string }[];
}

interface MaintenanceDeploymentCopy {
  deployment_id: number;
  deployment_name: string;
  description: string | null;
  version: DeploymentVersion;
  modified_deployment_applied: boolean;
  current_changes_not_applied: boolean;
  last_applied_execution: {
    run_id: string;
    content_hash: string;
    triggered_at: string;
  } | null;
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

function MaintenanceModeActionTooltip({
  show,
  children,
}: {
  show: boolean;
  children: ReactNode;
}) {
  if (!show) return children;
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} className="inline-flex">
            {children}
          </span>
        </TooltipTrigger>
        <TooltipContent>Set maintenance mode ON first</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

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

function MaintenanceDeploymentManager({
  deviceId,
  items,
}: {
  deviceId: string;
  items: DeviceDeployment[];
}) {
  const queryClient = useQueryClient();
  const [isEditingMaintenanceDeployment, setIsEditingMaintenanceDeployment] = useState(false);
  const [maintenanceModeError, setMaintenanceModeError] = useState(false);
  const [submittedRunId, setSubmittedRunId] = useState<string | null>(null);

  const maintenanceMode = useQuery<{ maintenance_mode: boolean }>({
    queryKey: ["device-maintenance-mode", deviceId],
    queryFn: () => edgeConfigApi.getDeviceMaintenanceMode(deviceId),
    enabled: Boolean(deviceId),
    refetchInterval: 5000,
  });

  const maintenanceCopy = useQuery<MaintenanceDeploymentCopy>({
    queryKey: ["maintenance-deployment", deviceId],
    queryFn: () => edgeConfigApi.ensureMaintenanceDeployment(deviceId),
    enabled: Boolean(deviceId),
    refetchInterval: (query) => {
      const deploymentId = query.state.data?.deployment_id;
      const current = items.find((item) => item.deployment_id === deploymentId);
      return isActive(current?.state) ? 3000 : false;
    },
  });
  const { refetch: refetchMaintenanceCopy } = maintenanceCopy;
  const runtimeDefaults = useQuery({
    queryKey: ["deployment-iotedge-runtime-defaults"],
    queryFn: edgeConfigApi.getDeploymentIotEdgeRuntimeDefaults,
    enabled: Boolean(maintenanceCopy.data),
  });

  const automaticDeployment = items.find(
    (item) => item.original_automatic_deployment,
  )?.original_automatic_deployment;
  const copy = maintenanceCopy.data;
  const maintenanceDeployment = copy
    ? items.find((item) => item.deployment_id === copy.deployment_id)
    : undefined;
  const runtime = runtimeDefaults.data as EdgeDefinition["runtime"] | undefined;

  useEffect(() => {
    if (maintenanceDeployment?.state?.toUpperCase() === "APPLIED") {
      void refetchMaintenanceCopy();
    }
  }, [refetchMaintenanceCopy, maintenanceDeployment?.last_run_id, maintenanceDeployment?.state]);

  const deploy = useMutation<{ id: string }>({
    mutationFn: () => edgeConfigApi.createMaintenanceDeviceDeploymentRun(deviceId, {
      deployment_version_id: copy!.version.id,
      idempotency_key: crypto.randomUUID(),
    }),
    onSuccess: async (run) => {
      setSubmittedRunId(run.id);
      toast.success(`Queued ${copy?.deployment_name} v${copy?.version.version} for this device`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["device-deployments", deviceId] }),
        queryClient.invalidateQueries({ queryKey: ["maintenance-deployment", deviceId] }),
        queryClient.invalidateQueries({ queryKey: ["deployment-history"] }),
        queryClient.invalidateQueries({ queryKey: ["deployment-runs"] }),
        queryClient.invalidateQueries({ queryKey: ["getModules", deviceId] }),
        queryClient.invalidateQueries({ queryKey: ["getConfigStatus", deviceId] }),
      ]);
    },
    onError: (error) => toast.error(`Could not deploy: ${getErrorMessage(error)}`),
  });

  const handleDeploy = () => {
    if (!copy) return;
    if (maintenanceMode.data?.maintenance_mode !== true) {
      setMaintenanceModeError(true);
      if (maintenanceMode.data?.maintenance_mode === false) {
        toast.info("Set maintenance mode ON first.");
      } else {
        toast.error("Could not verify maintenance mode. Try again when the device status is available.");
      }
      return;
    }
    setMaintenanceModeError(false);
    deploy.mutate();
  };
  const currentExecutionIsActive = isActive(maintenanceDeployment?.state);
  const isLocallyQueued = Boolean(
    submittedRunId && maintenanceDeployment?.last_run_id !== submittedRunId,
  );
  const currentExecutionRunId = isLocallyQueued
    ? submittedRunId
    : maintenanceDeployment?.last_run_id;
  const currentExecutionState = isLocallyQueued
    ? "QUEUED"
    : maintenanceDeployment?.state;
  const maintenanceModeEnabled = maintenanceMode.data?.maintenance_mode === true;

  return (
    <div className="space-y-4 py-4">
      <h3 className="text-base font-semibold text-slate-900">IoTEdge-Deployment</h3>
      <div className="grid gap-3 rounded-md border border-slate-200 p-3 lg:grid-cols-[12rem_minmax(0,1fr)] lg:items-center">
        <p className="text-sm font-medium text-slate-700">Original automatic deployment</p>
        {automaticDeployment ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <span className="font-medium">{automaticDeployment.deployment_name}</span>
            <span>v{automaticDeployment.desired_version}</span>
            <StateBadge state={automaticDeployment.state} />
            {automaticDeployment.last_run_id ? (
              <RunLink runId={automaticDeployment.last_run_id} className="text-sm font-medium text-blue-700 hover:underline">
                Show execution
              </RunLink>
            ) : <span className="text-muted-foreground">No execution</span>}
          </div>
        ) : <p className="text-sm text-muted-foreground">No automatic deployment found.</p>}
      </div>

      <section className="space-y-4 rounded-md border border-blue-200 bg-blue-50/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h4 className="text-sm font-semibold uppercase tracking-wide text-blue-900">
            MAINTENANCE DEPLOYMENT INFO
          </h4>
          <div className="flex items-center gap-2">
            {copy && !isEditingMaintenanceDeployment && (
              <MaintenanceModeActionTooltip show={!maintenanceModeEnabled}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!copy}
                  aria-disabled={!maintenanceModeEnabled}
                  className={!maintenanceModeEnabled ? "cursor-not-allowed opacity-50" : undefined}
                  onClick={() => {
                    if (!maintenanceModeEnabled) {
                      toast.info("Set maintenance mode ON first.");
                      return;
                    }
                    setIsEditingMaintenanceDeployment(true);
                  }}
                >
                  Edit
                </Button>
              </MaintenanceModeActionTooltip>
            )}
            <MaintenanceModeActionTooltip show={!maintenanceModeEnabled}>
              <GuardedButton
                deviceId={deviceId}
                permissionKey={PERMISSION_KEYS.DEVICE_DEPLOYMENT_WRITE}
                size="sm"
                disabled={!copy || deploy.isPending || currentExecutionIsActive}
                aria-disabled={!maintenanceModeEnabled}
                className={!maintenanceModeEnabled ? "cursor-not-allowed opacity-50" : undefined}
                onClick={handleDeploy}
              >
                {deploy.isPending ? "Deploying..." : "Deploy"}
              </GuardedButton>
            </MaintenanceModeActionTooltip>
          </div>
        </div>
        {maintenanceCopy.isLoading ? (
          <p className="text-sm text-muted-foreground">Preparing a copy of the original automatic deployment…</p>
        ) : maintenanceCopy.isError ? (
          <p role="alert" className="text-sm text-red-700">
            {automaticDeployment
              ? `Could not prepare the maintenance deployment: ${getErrorMessage(maintenanceCopy.error)}`
              : "No original automatic deployment is available to copy for this device."}
          </p>
        ) : copy && runtimeDefaults.isError ? (
          <p role="alert" className="text-sm text-red-700">
            Could not load IoT Edge runtime defaults: {getErrorMessage(runtimeDefaults.error)}
          </p>
        ) : copy && runtime ? (
          <>
            <div className="flex flex-wrap items-center gap-3 text-sm text-blue-950">
              <span className="font-medium">{copy.deployment_name} · v{copy.version.version}</span>
              {currentExecutionIsActive || isLocallyQueued ? (
                <>
                  <StateBadge state={currentExecutionState} />
                  {currentExecutionRunId && (
                    <RunLink runId={currentExecutionRunId} className="font-medium text-blue-800 hover:underline">
                      Show execution
                    </RunLink>
                  )}
                </>
              ) : copy.current_changes_not_applied ? (
                <span className="font-medium text-amber-800">
                  Current changes are not applied
                </span>
              ) : copy.last_applied_execution ? (
                <>
                  <span className="font-medium text-emerald-800">
                    {copy.modified_deployment_applied
                      ? "Modified maintenance deployment applied"
                      : "Maintenance deployment applied"}
                  </span>
                  <RunLink runId={copy.last_applied_execution.run_id} className="font-medium text-blue-800 hover:underline">
                    Show execution
                  </RunLink>
                </>
              ) : (
                <span className="text-muted-foreground">
                  No maintenance deployment applied in this session
                </span>
              )}
            </div>
            {isEditingMaintenanceDeployment && (
              <DeploymentVersionEditorForm
                key={`${deviceId}-${copy.version.id}`}
                id={copy.deployment_id}
                deployment={{
                  id: copy.deployment_id,
                  name: copy.deployment_name,
                  deployment_type: "IOTEDGE",
                  description: copy.description,
                  created_at: copy.version.created_at,
                  latest_version: copy.version.version,
                  version_count: 1,
                } satisfies DeploymentDefinition}
                versions={[copy.version]}
                defaultImages={{
                  agent: runtime.edge_agent.image,
                  hub: runtime.edge_hub.image,
                }}
                maintenanceDeviceId={deviceId}
                onMaintenanceSaved={() => setIsEditingMaintenanceDeployment(false)}
                onMaintenanceCancel={() => setIsEditingMaintenanceDeployment(false)}
              />
            )}
          </>
        ) : null}
      </section>

      {maintenanceModeError && maintenanceMode.data?.maintenance_mode !== true && (
        <p role="alert" className="text-sm text-red-700">
          {maintenanceMode.data?.maintenance_mode === false
            ? "Maintenance mode must be ON before you can deploy. Use the Set maintenance mode button above."
            : "Maintenance mode could not be verified. Please try again when the device status is available."}
        </p>
      )}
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

export default function DeploymentInfo({
  canEdit,
  maintenancePage = false,
}: {
  canEdit: boolean;
  maintenancePage?: boolean;
}) {
  const { deviceId = "" } = useParams();

  const iotEdge = useQuery<DeploymentInfoData, AxiosError>({
    queryKey: ["getDeploymentStatus", deviceId],
    queryFn: () => edgeConfigApi.getDeploymentStatus(deviceId),
    refetchInterval: 30000, // Polling
  });
  const deployments = useDeviceDeployments(deviceId);

  const items = deployments.data ?? [];
  const current = currentDeployment(items);

  const tableData: DictionaryListEntries = {
    "IoTEdge-Deployment": current
      ? <DeploymentSelector key={deviceId} deviceId={deviceId} items={items} current={current} />
      : <DeploymentRow info={iotEdge.data} />,
  };

  const errorMessage = iotEdge.isError ? `${iotEdge.error.message}` : undefined;
  const isFetching = iotEdge.isFetching || deployments.isFetching;

  return (
    <div>
      <div className="flex w-full items-center gap-2 border-b border-slate-100 px-1 pb-2 pt-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
        <div className="flex items-center gap-2">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <InformationCircleIcon className="h-4 w-4 text-slate-400" aria-label="Module deployment information" />
              </TooltipTrigger>
              <TooltipContent>
                Shows the deployment assigned to this device, its delivery status, and available deployment actions.
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <span>Module Deployment</span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Spinner className="h-6 w-6" processing={isFetching} />
          {deviceId && !maintenancePage && (
            <MaintenanceMode
              deviceId={deviceId}
              canEdit={canEdit}
            />
          )}
        </div>
      </div>
      {maintenancePage ? (
        deployments.isError
          ? <p role="alert" className="py-4 text-sm text-red-700">Could not load device deployments: {getErrorMessage(deployments.error)}</p>
          : <MaintenanceDeploymentManager deviceId={deviceId} items={items} />
      ) : (
        <>
          <DeploymentBanner current={current} now={deployments.dataUpdatedAt} />
          <DictionaryList dictionary={tableData} processing={iotEdge.isPending} error={errorMessage} />
        </>
      )}
    </div>
  );
}
