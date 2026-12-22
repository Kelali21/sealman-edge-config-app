import { useQuery } from "@tanstack/react-query";
import { edgeConfigApiInstance } from "@/api/edgeConfig/edgeConfigApi";

export interface DeviceUtilization {
  device_id: string;
  generated_at: string;
  stale_after_seconds: number;
  cpu: {
    usage_percent: number;
    measured_at: string;
    stale: boolean;
  };
  ram: {
    used_bytes?: number | null;
    total_bytes?: number | null;
    usage_percent: number;
    measured_at: string;
    stale: boolean;
  };
  disk: {
    used_bytes: number;
    total_bytes: number;
    usage_percent: number;
    measured_at: string;
    stale: boolean;
  };
}

export type ConnectionStatus = "online" | "offline" | "unknown";

export interface DeviceConnectionHistory {
  device_id: string;
  generated_at: string;
  online_threshold_seconds: number;
  measurement_interval_seconds: number;
  range: {
    start: string;
    end: string;
  };
  current_status: {
    status: ConnectionStatus;
    since: string;
    last_measured_at: string;
  };
  intervals: Array<{
    status: ConnectionStatus;
    start: string;
    end: string;
    duration_seconds: number;
  }>;
  summary: {
    online_seconds: number;
    offline_seconds: number;
    unknown_seconds: number;
  };
  disclaimer: string;
}

export type ConnectionHistoryRangeDays = 1 | 3 | 7;

export function useGetDeviceUtilization(deviceId: string) {
  return useQuery({
    queryKey: ["deviceUtilization", deviceId],
    queryFn: async () => {
      const { data } = await edgeConfigApiInstance.get<DeviceUtilization>(
        `/devices/${encodeURIComponent(deviceId)}/metrics/utilization`,
      );
      return data;
    },
    enabled: Boolean(deviceId),
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
}

export function useGetDeviceConnectionHistory(deviceId: string, days: ConnectionHistoryRangeDays) {
  return useQuery({
    queryKey: ["deviceConnectionHistory", deviceId, days],
    queryFn: async () => {
      const end = new Date();
      const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
      const { data } = await edgeConfigApiInstance.get<DeviceConnectionHistory>(
        `/devices/${encodeURIComponent(deviceId)}/metrics/connection-history`,
        { params: { start: start.toISOString(), end: end.toISOString() } },
      );
      return data;
    },
    enabled: Boolean(deviceId),
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
}
