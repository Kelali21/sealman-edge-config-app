import { useCallback, useMemo } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { edgeConfigApi } from "@/api/edgeConfig/edgeConfigApi";
import type { DeviceConfigSaveResponse, DeviceConfigSectionName } from "@/api/edgeConfig/deviceConfigState";
import { useDeviceConfigState } from "./context";
import { deviceConfigMessages as msg } from "./deviceConfigMessages";
import { desiredToForm, formToPayload, type SectionForms, type SectionPayloads } from "./sectionForms";
import { toState } from "./stateResponse";

/** The form of one tab: the user's unsaved edits if there are any, otherwise the saved (desired) values. */
export function useSectionForm<S extends DeviceConfigSectionName>(section: S) {
  const { config, getDraft, setDraft, isDirty } = useDeviceConfigState();
  const sectionState = config?.sections[section];
  if (!sectionState) throw new Error("useSectionForm needs a loaded device config state");

  const desiredForm = useMemo(() => desiredToForm(section, sectionState.desired as never), [section, sectionState.desired]);
  const draft = getDraft(section);

  const update = useCallback((change: (current: SectionForms[S]) => SectionForms[S]) => setDraft(section, change), [section, setDraft]);

  return {
    form: (draft ?? desiredForm) as SectionForms[S],
    desiredForm: desiredForm as SectionForms[S],
    changes: sectionState.changes,
    changed: sectionState.changed,
    isDirty: isDirty(section),
    update,
  };
}

function saveSection(section: DeviceConfigSectionName, deviceId: string, payload: SectionPayloads[DeviceConfigSectionName]) {
  switch (section) {
    case "lan":
      return edgeConfigApi.putDeviceConfigDesiredLan(deviceId, payload as SectionPayloads["lan"]);
    case "nat":
      return edgeConfigApi.putDeviceConfigDesiredNat(deviceId, payload as SectionPayloads["nat"]);
    case "port_forwarding":
      return edgeConfigApi.putDeviceConfigDesiredPortForwarding(deviceId, payload as SectionPayloads["port_forwarding"]);
    case "cellular":
      return edgeConfigApi.putDeviceConfigDesiredCellular(deviceId, (payload as SectionPayloads["cellular"]).interface);
    case "ntp":
      return edgeConfigApi.putDeviceConfigDesiredNtp(deviceId, payload as SectionPayloads["ntp"]);
  }
}

/**
 * Stores the tab's form as the desired config. The response replaces the shared state (no refetch); on a 400
 * the saved state and the user's edits stay as they are and the error is available on `error`.
 */
export function useSaveDeviceConfigSection<S extends DeviceConfigSectionName>(section: S) {
  const { deviceId, replaceState, clearDraft } = useDeviceConfigState();

  const mutation = useMutation<DeviceConfigSaveResponse, unknown, SectionForms[S]>({
    mutationFn: (form) => saveSection(section, deviceId, formToPayload(section, form)),
    meta: { skipGlobalInvalidate: true },
    onSuccess: async (response) => {
      await replaceState(toState(response));
      clearDraft(section);
      toast.success(msg.toast.saved);
    },
  });

  return { save: mutation.mutate, isSaving: mutation.isPending, error: mutation.error, reset: mutation.reset };
}
