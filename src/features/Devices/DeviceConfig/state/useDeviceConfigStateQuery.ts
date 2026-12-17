import { useQuery, type Query } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { edgeConfigApi } from "@/api/edgeConfig/edgeConfigApi";
import type { DeviceConfigState } from "@/api/edgeConfig/deviceConfigState";
import { getHttpStatus } from "@/lib/errors";

export const APPLYING_POLL_INTERVAL_MS = 7000;

export const deviceConfigStateKey = (deviceId: string | undefined) => ["deviceConfigState", deviceId] as const;

/** Poll only while the device is applying; in every other state the interval is off. Hidden tabs do not poll (react-query default). */
export function deviceConfigRefetchInterval(query: Query<DeviceConfigState, AxiosError>): number | false {
  return query.state.data?.state === "applying" ? APPLYING_POLL_INTERVAL_MS : false;
}

export function useDeviceConfigStateQuery(deviceId: string) {
  return useQuery<DeviceConfigState, AxiosError>({
    queryKey: deviceConfigStateKey(deviceId),
    queryFn: ({ signal }) => edgeConfigApi.getDeviceConfigState(deviceId, signal),
    enabled: Boolean(deviceId),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: deviceConfigRefetchInterval,
    refetchIntervalInBackground: false,
  });
}

/** Module status of the cmd proxy; "NotDeployed" (404) is a normal answer, not an error. */
export function useCmdProxyStatus(deviceId: string, enabled: boolean) {
  return useQuery<string>({
    queryKey: ["deviceCmdProxyStatus", deviceId],
    enabled: enabled && Boolean(deviceId),
    staleTime: 0,
    refetchInterval: APPLYING_POLL_INTERVAL_MS,
    queryFn: async () => {
      try {
        const response = await edgeConfigApi.getDeviceCmdStatus(deviceId);
        return String(response?.moduleStatus ?? "Unknown");
      } catch (error) {
        if (getHttpStatus(error) === 404) return "NotDeployed";
        throw error;
      }
    },
  });
}
