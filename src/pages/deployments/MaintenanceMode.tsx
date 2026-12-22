import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { ChevronRightIcon, CpuChipIcon } from "@heroicons/react/24/outline";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorState, LoadingState } from "@/components/ui/page-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { edgeConfigApi } from "@/api/edgeConfig/edgeConfigApi";
import useGetDevices from "@/generated/edge-administration/hooks/useGetDevices/useGetDevices";
import type { DeviceWithCountryData } from "@/generated/edge-administration/hooks/useGetDevices/useGetDevices.types";
import ModuleList from "@/features/Devices/ModuleConfig/ModuleList";
import DeploymentInfo from "@/features/Devices/ModuleConfig/DeploymentInfo";
import MaintenanceMode from "@/features/Devices/ModuleConfig/MaintenanceMode";
import { usePermissions } from "@/features/authorization/permissions/use-permissions";
import { PERMISSION_KEYS } from "@/features/authorization/permissions/permission-keys";

type DeviceMaintenanceMode = {
  device_id: string;
  device_type: string;
  metadata: Record<string, unknown>;
  maintenance_mode: boolean;
};

type MaintenanceFilter = "on" | "off" | "all";
type DeviceStatusFilter = "all" | "online" | "offline";

const EMPTY_MAINTENANCE_DEVICES: DeviceMaintenanceMode[] = [];
const EMPTY_FULL_DEVICES: DeviceWithCountryData[] = [];

function metadataValue(device: DeviceWithCountryData | undefined, key: string) {
  const value = device?.deviceMetadata[key]?.value;
  return value == null || value === "" ? undefined : String(value);
}

function plainMetadataValue(metadata: Record<string, unknown>, key: string) {
  const value = metadata[key];
  if (value == null || value === "") return undefined;
  if (typeof value === "object" && "value" in value) {
    const nestedValue = value.value;
    return nestedValue == null || nestedValue === "" ? undefined : String(nestedValue);
  }
  return String(value);
}

function maintenanceLocation(device: DeviceMaintenanceMode, fullDevice?: DeviceWithCountryData) {
  const city = metadataValue(fullDevice, "city") ?? plainMetadataValue(device.metadata, "city") ?? "";
  const countryCode = fullDevice?.countryCodeAlpha2
    ?? fullDevice?.countryCode
    ?? metadataValue(fullDevice, "countryCode")
    ?? plainMetadataValue(device.metadata, "country_code")
    ?? plainMetadataValue(device.metadata, "countryCode")
    ?? "";
  return { city: city || "—", countryCode: countryCode || "—" };
}

export default function MaintenanceModePage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<MaintenanceFilter>("all");
  const [statusFilter, setStatusFilter] = useState<DeviceStatusFilter>("all");
  const devicesQuery = useQuery({
    queryKey: ["device-maintenance-modes"],
    queryFn: edgeConfigApi.getDeviceMaintenanceModes,
  });
  const fullDevicesQuery = useGetDevices();
  const devices = (devicesQuery.data ?? EMPTY_MAINTENANCE_DEVICES) as DeviceMaintenanceMode[];
  const fullDevices = fullDevicesQuery.data ?? EMPTY_FULL_DEVICES;
  const fullDevicesById = useMemo(
    () => new Map(fullDevices.map((device) => [device.deviceId, device])),
    [fullDevices],
  );
  const visibleDevices = useMemo(() => {
    const query = search.trim().toLowerCase();
    return devices
      .filter((device) => filter === "all" || device.maintenance_mode === (filter === "on"))
      .filter((device) => {
        const fullDevice = fullDevicesById.get(device.device_id);
        const status = fullDevice?.deviceStatus === "Connected"
          ? "online"
          : fullDevice?.deviceStatus === "Disconnected" ? "offline" : "unknown";
        if (statusFilter !== "all" && status !== statusFilter) return false;
        const { city, countryCode } = maintenanceLocation(device, fullDevice);
        return !query || [
          device.device_id,
          device.device_type,
          city,
          countryCode,
          plainMetadataValue(device.metadata, "description") ?? "",
        ].some((value) => value.toLowerCase().includes(query));
      })
      .sort((left, right) => {
        const leftOnline = fullDevicesById.get(left.device_id)?.deviceStatus === "Connected";
        const rightOnline = fullDevicesById.get(right.device_id)?.deviceStatus === "Connected";
        return Number(rightOnline) - Number(leftOnline)
          || Number(right.maintenance_mode) - Number(left.maintenance_mode)
          || left.device_id.localeCompare(right.device_id);
      });
  }, [devices, filter, fullDevicesById, search, statusFilter]);
  const onlineCount = devices.filter(
    (device) => fullDevicesById.get(device.device_id)?.deviceStatus === "Connected",
  ).length;
  const offlineCount = devices.filter(
    (device) => fullDevicesById.get(device.device_id)?.deviceStatus === "Disconnected",
  ).length;
  const openDevice = (deviceId: string) => {
    navigate(`/deployments/maintenance-mode/${encodeURIComponent(deviceId)}`);
  };

  if (devicesQuery.isLoading || fullDevicesQuery.isLoading) {
    return <LoadingState label="Loading maintenance mode devices..." />;
  }
  if (devicesQuery.isError || fullDevicesQuery.isError) {
    return (
      <ErrorState
        title="Could not load maintenance mode devices"
        message="Check your connection and permissions, then try again."
        onRetry={() => { void devicesQuery.refetch(); void fullDevicesQuery.refetch(); }}
      />
    );
  }

  return (
    <div className="@container w-full space-y-4 p-4">
      <section className="space-y-3 rounded-xl border bg-background px-4 py-3 shadow-xs" aria-label="Devices controls">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-tight">Devices</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">Maintenance mode overview</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              aria-pressed={statusFilter === "all"}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${statusFilter === "all" ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
            >
              {devices.length} Devices
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === "online" ? "all" : "online")}
              aria-pressed={statusFilter === "online"}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${statusFilter === "online" ? "border-green-500 bg-green-50 text-green-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
            >
              <span className="h-2 w-2 rounded-full bg-green-500" />
              {onlineCount} Online
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === "offline" ? "all" : "offline")}
              aria-pressed={statusFilter === "offline"}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${statusFilter === "offline" ? "border-red-500 bg-red-50 text-red-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
            >
              <span className="h-2 w-2 rounded-full bg-red-500" />
              {offlineCount} Offline
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-56 flex-1 sm:max-w-md">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search devices"
              aria-label="Search maintenance mode devices"
            />
          </div>
          <Select value={filter} onValueChange={(value) => setFilter(value as MaintenanceFilter)}>
            <SelectTrigger className="w-full sm:w-48" aria-label="Filter by maintenance mode">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All maintenance modes</SelectItem>
              <SelectItem value="on">Maintenance mode on</SelectItem>
              <SelectItem value="off">Maintenance mode off</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </section>

      <div className="hidden @2xl:block overflow-hidden rounded-xl border bg-white shadow-xs">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow className="hover:bg-transparent">
              {["Status", "Device-ID", "Device type", "City", "Country code", "Description", "Maintenance mode", ""].map((heading) => (
                <TableHead key={heading || "action"} className="h-10 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {heading}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleDevices.map((device) => {
              const fullDevice = fullDevicesById.get(device.device_id);
              const { city, countryCode } = maintenanceLocation(device, fullDevice);
              const deviceStatus = fullDevice?.deviceStatus === "Connected"
                ? "Online"
                : fullDevice?.deviceStatus === "Disconnected" ? "Offline" : "Unknown";
              return (
                <TableRow
                  key={device.device_id}
                  className="group cursor-pointer hover:bg-slate-50"
                  role="link"
                  tabIndex={0}
                  aria-label={`View maintenance details for ${device.device_id}`}
                  onClick={() => openDevice(device.device_id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openDevice(device.device_id);
                    }
                  }}
                >
                  <TableCell className="py-3">
                    <span className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 text-xs font-medium ${deviceStatus === "Online" ? "border-green-200 bg-green-50 text-green-700" : deviceStatus === "Offline" ? "border-red-200 bg-red-50 text-red-700" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
                      <span className={`relative inline-flex h-2 w-2 rounded-full ${deviceStatus === "Online" ? "bg-green-500" : deviceStatus === "Offline" ? "bg-red-500" : "bg-slate-400"}`} />
                      {deviceStatus}
                    </span>
                  </TableCell>
                  <TableCell className="py-3">
                    <span className="inline-flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500 group-hover:bg-blue-100 group-hover:text-blue-700">
                        <CpuChipIcon className="h-4 w-4" />
                      </span>
                      <span className="font-semibold tracking-tight">{device.device_id}</span>
                    </span>
                  </TableCell>
                  <TableCell className="py-3">{device.device_type}</TableCell>
                  <TableCell className="py-3">{city}</TableCell>
                  <TableCell className="py-3">{countryCode}</TableCell>
                  <TableCell className="py-3">{plainMetadataValue(device.metadata, "description") ?? "—"}</TableCell>
                  <TableCell className="py-3">
                    {device.maintenance_mode
                      ? <Badge variant="outline" className="border-yellow-300 bg-yellow-50 text-yellow-900">On</Badge>
                      : <Badge variant="outline">Off</Badge>}
                  </TableCell>
                  <TableCell className="py-3 text-right">
                    <ChevronRightIcon className="ml-auto h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </TableCell>
                </TableRow>
              );
            })}
            {!visibleDevices.length && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={8} className="py-12 text-center text-muted-foreground">
                  {devices.length ? "No devices match the current filter." : "No visible devices are available."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="block space-y-3 @2xl:hidden">
        {visibleDevices.map((device) => {
          const fullDevice = fullDevicesById.get(device.device_id);
          const { city, countryCode } = maintenanceLocation(device, fullDevice);
          const deviceStatus = fullDevice?.deviceStatus === "Connected"
            ? "Online"
            : fullDevice?.deviceStatus === "Disconnected" ? "Offline" : "Unknown";
          return (
            <button
              type="button"
              key={device.device_id}
              onClick={() => openDevice(device.device_id)}
              className="w-full rounded-lg border bg-background p-3 text-left shadow-xs transition-colors hover:bg-slate-50"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ${deviceStatus === "Online" ? "border-green-200 bg-green-50 text-green-700" : deviceStatus === "Offline" ? "border-red-200 bg-red-50 text-red-700" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
                      <span className={`h-2 w-2 rounded-full ${deviceStatus === "Online" ? "bg-green-500" : deviceStatus === "Offline" ? "bg-red-500" : "bg-slate-400"}`} />
                      {deviceStatus}
                    </span>
                    {device.maintenance_mode
                      ? <Badge variant="outline" className="border-yellow-300 bg-yellow-50 text-yellow-900">Maintenance ON</Badge>
                      : <Badge variant="outline">Maintenance OFF</Badge>}
                  </div>
                  <div className="mt-2 flex items-center gap-2 font-semibold tracking-tight">
                    <CpuChipIcon className="h-4 w-4 shrink-0 text-slate-500" />
                    <span className="truncate">{device.device_id}</span>
                  </div>
                  <div className="mt-1 truncate text-sm text-muted-foreground">
                    {[device.device_type, city !== "—" && city, countryCode !== "—" && countryCode].filter(Boolean).join(" · ")}
                  </div>
                  <div className="mt-1 truncate text-sm text-muted-foreground">
                    {plainMetadataValue(device.metadata, "description") ?? "—"}
                  </div>
                </div>
                <ChevronRightIcon className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
              </div>
            </button>
          );
        })}
        {!visibleDevices.length && (
          <div className="rounded-lg border bg-background py-12 text-center text-sm text-muted-foreground">
            {devices.length ? "No devices match the current filter." : "No visible devices are available."}
          </div>
        )}
      </div>
    </div>
  );
}

export function MaintenanceModeDevicePage() {
  const { deviceId = "" } = useParams();
  const { hasPermission: canEdit } = usePermissions({
    deviceId,
    permissionKey: PERMISSION_KEYS.DEVICE_METADATA_WRITE,
  });

  return (
    <div className="space-y-5 p-1">
      <MaintenanceMode
        deviceId={deviceId}
        canEdit={canEdit}
        presentation="detail"
      />
      <DeploymentInfo canEdit={canEdit} maintenancePage />
      <ModuleList />
    </div>
  );
}
