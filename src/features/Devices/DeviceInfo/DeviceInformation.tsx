import type { ReactNode } from "react";
import Badge, { BadgeColor } from "@/components/Typography/Badge";
import { ErrorState, InlineAlert, LoadingState } from "@/components/ui/page-state";
import DevicePanel from "../DevicePanel";
import DeviceMonitoring from "./DeviceMonitoring";
import { formatMetadataValue } from "@/features/PlatformTypes/FieldValueInput";
import useGetDeviceMetadata from "@/generated/edge-administration/hooks/device_metadata/useGetDeviceMetadata";
import useGetDeviceTypes from "@/generated/edge-administration/hooks/device_types/useGetDeviceTypes";
import type { components } from "@/generated/edge-administration/types";
import { getErrorMessage } from "@/lib/errors";

type DeviceDetailResponse = components["schemas"]["DeviceDetailResponse"];

export interface DeviceInformationProps {
  data?: DeviceDetailResponse;
  isPending: boolean;
  isError: boolean;
  error?: unknown;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(120px,1fr)_1.5fr] items-center gap-3 border-b border-slate-100 px-1 py-2.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function DeviceFacts({ data }: { data: DeviceDetailResponse }) {
  const metadataQuery = useGetDeviceMetadata(data.deviceId);
  const typesQuery = useGetDeviceTypes();
  const typeId = metadataQuery.data?.typeId;
  const typeLabel = typesQuery.data?.find((type) => type.type_id === typeId)?.label ?? typeId;
  const metadata = Object.entries(data.deviceMetadata ?? {})
    .filter(([, entry]) => entry.value !== null && entry.value !== undefined && entry.value !== "")
    .sort(([a, first], [b, second]) => (first.field?.label ?? a).localeCompare(second.field?.label ?? b));

  return (
    <>
      <DevicePanel title="Device Hardware">
        {(metadataQuery.isError || typesQuery.isError) && (
          <InlineAlert className="mb-3">
            Could not load the device type: {getErrorMessage(metadataQuery.isError ? metadataQuery.error : typesQuery.error)}
          </InlineAlert>
        )}
        <dl className="grid grid-cols-1 gap-x-7 sm:grid-cols-2">
          <Fact label="Device Type">
            {typeLabel ? <Badge className="max-w-full whitespace-normal break-all">{typeLabel}</Badge> : metadataQuery.isPending ? "Loading..." : "Unavailable"}
          </Fact>
          <Fact label="Last Seen At (SEMS)">
            <Badge>{data.lastSeenAt ? new Date(data.lastSeenAt).toLocaleString() : "Unknown"}</Badge>
          </Fact>
          {data.hardwareVersion && <Fact label="Hardware Version"><Badge className="max-w-full whitespace-normal break-all">{data.hardwareVersion}</Badge></Fact>}
          {data.firmwareVersion && <Fact label="Firmware Version"><Badge className="max-w-full whitespace-normal break-all">{data.firmwareVersion}</Badge></Fact>}
          <Fact label="Cellular"><Badge color={data.cellular ? BadgeColor.Green : BadgeColor.Blue}>{data.cellular ? "Yes" : "No"}</Badge></Fact>
        </dl>
      </DevicePanel>
      {metadata.length > 0 && (
        <DevicePanel title="Device Specific">
          <dl className="grid grid-cols-1 gap-x-7 sm:grid-cols-2">
            {metadata.map(([key, entry]) => (
              <Fact key={key} label={entry.field?.label ?? key}>
                {formatMetadataValue(entry.value, entry.field ?? { type: "string" })}
              </Fact>
            ))}
          </dl>
        </DevicePanel>
      )}
    </>
  );
}

export default function DeviceInformation({ data, isPending, isError, error }: DeviceInformationProps) {
  return (
    <div className="space-y-4">
      {isPending || isError || !data ? (
        <DevicePanel title="Device Hardware">
          {isPending ? <LoadingState label="Loading device information..." /> :
            isError ? <ErrorState title="Could not load device information" message={getErrorMessage(error)} /> :
            <ErrorState title="Device information unavailable" />}
        </DevicePanel>
      ) : <DeviceFacts data={data} />}
      {data && <DeviceMonitoring deviceId={data.deviceId} />}
    </div>
  );
}
