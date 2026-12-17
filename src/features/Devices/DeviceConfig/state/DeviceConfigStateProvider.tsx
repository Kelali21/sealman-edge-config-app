import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { edgeConfigApi } from "@/api/edgeConfig/edgeConfigApi";
import type {
  DeviceConfigActivateResponse,
  DeviceConfigSectionName,
  DeviceConfigState,
  DeviceConfigStatus,
} from "@/api/edgeConfig/deviceConfigState";
import { DEVICE_CONFIG_SECTIONS } from "@/api/edgeConfig/deviceConfigState";
import useGetDevice from "@/generated/edge-administration/hooks/devices/useGetDevice";
import { getHttpStatus } from "@/lib/errors";
import { backendMessage, errorText, toState } from "./stateResponse";
import { overallState } from "../../deviceConnectionState";
import { DeviceConfigStateContext, type ActivateOptions, type DeviceConfigStateContextValue } from "./context";
import { deviceConfigMessages as msg } from "./deviceConfigMessages";
import { desiredToForm, isFormDifferentFromDesired, type SectionForms } from "./sectionForms";
import { deviceConfigStateKey, useCmdProxyStatus, useDeviceConfigStateQuery } from "./useDeviceConfigStateQuery";

type Drafts = { [S in DeviceConfigSectionName]?: SectionForms[S] };

/**
 * One DeviceConfigState per device for the whole Device Config section: shared by the tabs, the banner and the
 * Activate button. Polls while the device is applying.
 */
export function DeviceConfigStateProvider({ deviceId, children }: { deviceId: string; children: ReactNode }) {
  const queryClient = useQueryClient();
  const query = useDeviceConfigStateQuery(deviceId);
  const config = query.data;
  const configRef = useRef(config);
  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const device = useGetDevice(deviceId);
  const isOffline = overallState(device.data?.connectionStatus) === "offline";

  const needsCmdProxy = config?.state === "unapplied_changes" || config?.state === "applying";
  const cmdProxy = useCmdProxyStatus(deviceId, needsCmdProxy);
  const cmdProxyConnected = cmdProxy.data === "Connected";
  const refetchCmdProxy = cmdProxy.refetch;
  const activationInFlight = useRef(false);
  const triggerInFlight = useRef(false);

  const [drafts, setDrafts] = useState<Drafts>({});

  const replaceState = useCallback(
    async (state: DeviceConfigState) => {
      // A poll that started before this response must not overwrite it with older data.
      await queryClient.cancelQueries({ queryKey: deviceConfigStateKey(deviceId) });
      configRef.current = state;
      queryClient.setQueryData(deviceConfigStateKey(deviceId), state);
    },
    [queryClient, deviceId],
  );

  const refreshState = useCallback(
    () => queryClient.invalidateQueries({ queryKey: deviceConfigStateKey(deviceId) }),
    [queryClient, deviceId],
  );

  const activateMutation = useMutation<DeviceConfigActivateResponse, unknown, ActivateOptions | undefined>({
    mutationFn: (options) => edgeConfigApi.postDeviceConfigActivate(deviceId, options),
    meta: { skipGlobalInvalidate: true },
    onSuccess: async (response) => {
      await replaceState(toState(response));
      if (!response.apply_now_triggered && response.apply_now_error) {
        toast.warning(msg.toast.applyNowFailed(response.apply_now_error));
        if (response.replaced_waiting) toast.info(msg.toast.activationReplaced);
      } else {
        toast.info(response.replaced_waiting ? msg.toast.activationReplaced :
          response.apply.phase === "applying" ? msg.toast.activationApplying : msg.toast.activationStarted);
      }
    },
    onError: (error) => {
      if (getHttpStatus(error) === 409) {
        const alreadyApplying = configRef.current?.state === "applying";
        toast.info(
          backendMessage(error) ?? (alreadyApplying ? msg.toast.activateConflictApplying : msg.toast.activateConflictNothing),
        );
      } else {
        toast.error(msg.toast.activateFailed(errorText(error)));
      }
      void refreshState();
    },
  });

  const applyNowMutation = useMutation<DeviceConfigState, unknown, void>({
    mutationFn: () => edgeConfigApi.postDeviceConfigApplyNow(deviceId),
    meta: { skipGlobalInvalidate: true },
    onSuccess: (state) => replaceState(state),
    onError: (error) => {
      if (getHttpStatus(error) === 409) {
        toast.info(backendMessage(error) ?? msg.toast.applyNowConflict);
      } else {
        toast.error(msg.toast.applyNowFailedRequest(errorText(error)));
      }
      void refreshState();
    },
  });

  const { mutateAsync: activateAsync } = activateMutation;
  const { mutateAsync: applyNowAsync } = applyNowMutation;

  const activate = useCallback(
    async (options?: ActivateOptions) => {
      if (activationInFlight.current || triggerInFlight.current) return undefined;
      activationInFlight.current = true;
      try {
        return await activateAsync({ ...options, applyNow: true });
      } catch {
        return undefined; // reported by onError
      } finally {
        activationInFlight.current = false;
      }
    },
    [activateAsync],
  );

  const applyNow = useCallback(async () => {
    const apply = configRef.current?.apply;
    if (triggerInFlight.current || activationInFlight.current || apply?.trigger_requested || apply?.phase === "applying") return undefined;
    triggerInFlight.current = true;
    try {
      return await applyNowAsync();
    } catch {
      return undefined; // reported by onError
    } finally {
      triggerInFlight.current = false;
    }
  }, [applyNowAsync]);

  // The result of an activation arrives through polling; tell the user once when it succeeded.
  const previousStatus = useRef<DeviceConfigStatus | undefined>(undefined);
  const status = config?.state;
  useEffect(() => {
    const previous = previousStatus.current;
    previousStatus.current = status;
    if (previous === "applying" && (status === "up_to_date" || status === "unapplied_changes")) {
      toast.success(msg.toast.applied);
    }
    if (status === "applying" && previous !== "applying") {
      void refetchCmdProxy();
    }
  }, [status, refetchCmdProxy]);

  const getDraft = useCallback(<S extends DeviceConfigSectionName>(section: S) => drafts[section] as SectionForms[S] | undefined, [drafts]);

  const setDraft = useCallback(
    <S extends DeviceConfigSectionName>(section: S, update: (current: SectionForms[S]) => SectionForms[S]) => {
      setDrafts((prev) => {
        const desired = configRef.current?.sections[section].desired;
        if (!desired) return prev;
        const current = (prev[section] as SectionForms[S] | undefined) ?? desiredToForm(section, desired as never);
        const next = update(current);
        if (!isFormDifferentFromDesired(section, next, desired as never)) {
          // Back to the saved values: no longer an edit.
          const rest = { ...prev };
          delete rest[section];
          return rest;
        }
        return { ...prev, [section]: next };
      });
    },
    [],
  );

  const clearDraft = useCallback((section: DeviceConfigSectionName) => {
    setDrafts((prev) => {
      if (!(section in prev)) return prev;
      const next = { ...prev };
      delete next[section];
      return next;
    });
  }, []);

  const isDirty = useCallback(
    (section: DeviceConfigSectionName) => {
      const draft = drafts[section];
      if (!draft || !config) return false;
      return isFormDifferentFromDesired(section, draft as never, config.sections[section].desired as never);
    },
    [drafts, config],
  );

  const hasUnsavedEdits = useMemo(() => DEVICE_CONFIG_SECTIONS.some(isDirty), [isDirty]);

  const value: DeviceConfigStateContextValue = {
    deviceId,
    config,
    isLoading: query.isPending,
    error: config ? undefined : query.error,
    refetch: () => void query.refetch(),
    hasConnectionProblem: query.isError && config !== undefined,
    isOffline,
    cmdProxyConnected,
    activate,
    isActivating: activateMutation.isPending,
    applyNow,
    isApplyingNow: applyNowMutation.isPending || (config?.state === "applying" && config.apply.phase === "waiting" && config.apply.trigger_requested),
    replaceState,
    getDraft,
    setDraft,
    clearDraft,
    isDirty,
    hasUnsavedEdits,
  };

  return <DeviceConfigStateContext.Provider value={value}>{children}</DeviceConfigStateContext.Provider>;
}
