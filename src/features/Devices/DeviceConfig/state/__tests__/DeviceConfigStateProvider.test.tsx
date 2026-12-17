import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "react-toastify";
import type { DeviceConfigChange } from "@/api/edgeConfig/deviceConfigState";
import { DeviceConfigStateProvider } from "../DeviceConfigStateProvider";
import { useDeviceConfigState } from "../context";
import { useSaveDeviceConfigSection } from "../useSectionForm";
import { APPLYING_POLL_INTERVAL_MS, deviceConfigRefetchInterval } from "../useDeviceConfigStateQuery";
import { change, makeState } from "./fixtures";

const NAT_DIRECTION = { fromInterface: "lan2", toInterface: "lan3", mode: "both" } as const;

const api = vi.hoisted(() => ({
  getDeviceConfigState: vi.fn(),
  putDeviceConfigDesiredLan: vi.fn(),
  putDeviceConfigDesiredNat: vi.fn(),
  putDeviceConfigDesiredPortForwarding: vi.fn(),
  postDeviceConfigActivate: vi.fn(),
  postDeviceConfigApplyNow: vi.fn(),
  getDeviceCmdStatus: vi.fn(),
}));
vi.mock("@/api/edgeConfig/edgeConfigApi", () => ({ edgeConfigApi: api, edgeConfigApiInstance: {} }));

const device = vi.hoisted(() => ({ connectionStatus: { iotEdgeRuntime: "Connected", iotHub: "Connected", sems: "Connected" } }));
vi.mock("@/generated/edge-administration/hooks/devices/useGetDevice", () => ({
  default: () => ({ data: { connectionStatus: device.connectionStatus } }),
}));
vi.mock("react-toastify", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

const httpError = (status: number, data: unknown) => Object.assign(new Error(`HTTP ${status}`), { isAxiosError: true, response: { status, data } });

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <DeviceConfigStateProvider deviceId="dev-1">{children}</DeviceConfigStateProvider>
    </QueryClientProvider>
  );
  const view = renderHook(() => ({ ctx: useDeviceConfigState(), nat: useSaveDeviceConfigSection("nat") }), { wrapper });
  return { ...view, queryClient };
}

const applyingState = () =>
  makeState("applying", {
    apply: { ...makeState().apply, status: "applying", phase: "waiting", written_at: "2026-01-01T11:55:00Z", next_poll_at: "2026-01-01T12:50:00Z" },
  });

describe("deviceConfigRefetchInterval", () => {
  const query = (state?: string) => ({ state: { data: state ? makeState(state as never) : undefined } }) as never;

  it("polls only while applying", () => {
    expect(deviceConfigRefetchInterval(query("applying"))).toBe(APPLYING_POLL_INTERVAL_MS);
    for (const state of ["up_to_date", "unapplied_changes", "failed", undefined]) {
      expect(deviceConfigRefetchInterval(query(state))).toBe(false);
    }
  });

  it("polls every 5-10 seconds", () => {
    expect(APPLYING_POLL_INTERVAL_MS).toBeGreaterThanOrEqual(5000);
    expect(APPLYING_POLL_INTERVAL_MS).toBeLessThanOrEqual(10000);
  });
});

describe("DeviceConfigStateProvider", () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    Object.values(toast).forEach((fn) => (fn as ReturnType<typeof vi.fn>).mockReset());
    api.getDeviceCmdStatus.mockResolvedValue({ moduleStatus: "Connected" });
    device.connectionStatus = { iotEdgeRuntime: "Connected", iotHub: "Connected", sems: "Connected" };
  });
  afterEach(() => vi.useRealTimers());

  it("loads the state for the device once and exposes it", async () => {
    api.getDeviceConfigState.mockResolvedValue(makeState("up_to_date"));
    const { result } = setup();
    expect(result.current.ctx.isLoading).toBe(true);
    await waitFor(() => expect(result.current.ctx.config?.state).toBe("up_to_date"));
    expect(api.getDeviceConfigState).toHaveBeenCalledWith("dev-1", expect.anything());
  });

  it("exposes a failed first load as an error without a state", async () => {
    api.getDeviceConfigState.mockRejectedValue(httpError(404, { message: "Device not found" }));
    const { result } = setup();
    await waitFor(() => expect(result.current.ctx.isLoading).toBe(false));
    expect(result.current.ctx.config).toBeUndefined();
    expect(result.current.ctx.error).toBeTruthy();
  });

  describe("polling", () => {
    it("polls while applying and stops once the state is no longer applying", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      api.getDeviceConfigState.mockResolvedValue(applyingState());
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("applying"));
      expect(api.getDeviceConfigState).toHaveBeenCalledTimes(1);

      await act(() => vi.advanceTimersByTimeAsync(APPLYING_POLL_INTERVAL_MS + 100));
      expect(api.getDeviceConfigState).toHaveBeenCalledTimes(2);

      api.getDeviceConfigState.mockResolvedValue(makeState("up_to_date"));
      await act(() => vi.advanceTimersByTimeAsync(APPLYING_POLL_INTERVAL_MS + 100));
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("up_to_date"));
      const callsWhenDone = api.getDeviceConfigState.mock.calls.length;

      await act(() => vi.advanceTimersByTimeAsync(APPLYING_POLL_INTERVAL_MS * 3));
      expect(api.getDeviceConfigState).toHaveBeenCalledTimes(callsWhenDone);
    });

    it.each(["up_to_date", "unapplied_changes", "failed"] as const)("does not poll in state %s", async (state) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      api.getDeviceConfigState.mockResolvedValue(makeState(state));
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config?.state).toBe(state));
      await act(() => vi.advanceTimersByTimeAsync(APPLYING_POLL_INTERVAL_MS * 3));
      expect(api.getDeviceConfigState).toHaveBeenCalledTimes(1);
    });

    it("keeps the displayed state and reports a connection problem when a poll fails", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      api.getDeviceConfigState.mockResolvedValueOnce(applyingState());
      api.getDeviceConfigState.mockRejectedValue(new Error("Network Error"));
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("applying"));
      await act(() => vi.advanceTimersByTimeAsync(APPLYING_POLL_INTERVAL_MS + 100));
      await waitFor(() => expect(result.current.ctx.hasConnectionProblem).toBe(true));
      expect(result.current.ctx.config?.state).toBe("applying");
      expect(result.current.ctx.error).toBeUndefined();
    });

    it("toasts once when an applying config turned out to be applied", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      api.getDeviceConfigState.mockResolvedValueOnce(applyingState());
      api.getDeviceConfigState.mockResolvedValue(makeState("up_to_date"));
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("applying"));
      await act(() => vi.advanceTimersByTimeAsync(APPLYING_POLL_INTERVAL_MS + 100));
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("up_to_date"));
      expect(toast.success).toHaveBeenCalledWith("Configuration applied");
      expect(toast.success).toHaveBeenCalledTimes(1);
    });
  });

  describe("online/offline and cmd proxy", () => {
    it("is offline only when the header badge would say offline", async () => {
      api.getDeviceConfigState.mockResolvedValue(makeState("up_to_date"));
      device.connectionStatus = { iotEdgeRuntime: "Disconnected", iotHub: "Disconnected", sems: "Disconnected" };
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config).toBeDefined());
      expect(result.current.ctx.isOffline).toBe(true);
    });

    it("treats a 404 of the cmd proxy status as not available, without an error", async () => {
      api.getDeviceConfigState.mockResolvedValue(makeState("unapplied_changes"));
      api.getDeviceCmdStatus.mockRejectedValue(httpError(404, { message: "no module" }));
      const { result } = setup();
      await waitFor(() => expect(api.getDeviceCmdStatus).toHaveBeenCalled());
      expect(result.current.ctx.cmdProxyConnected).toBe(false);
      expect(toast.error).not.toHaveBeenCalled();
    });

    it("is connected only when the module status is Connected, and only asked while something can be applied", async () => {
      api.getDeviceConfigState.mockResolvedValue(makeState("up_to_date"));
      const idle = setup();
      await waitFor(() => expect(idle.result.current.ctx.config).toBeDefined());
      expect(api.getDeviceCmdStatus).not.toHaveBeenCalled();
      idle.unmount();

      api.getDeviceConfigState.mockResolvedValue(makeState("unapplied_changes"));
      const pending = setup();
      await waitFor(() => expect(pending.result.current.ctx.cmdProxyConnected).toBe(true));
    });

    it("notices cmd proxy becoming connected while waiting without a page reload", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      api.getDeviceConfigState.mockResolvedValue(applyingState());
      api.getDeviceCmdStatus.mockResolvedValue({ moduleStatus: "Disconnected" });
      const { result } = setup();
      await waitFor(() => expect(api.getDeviceCmdStatus).toHaveBeenCalledTimes(1));
      expect(result.current.ctx.cmdProxyConnected).toBe(false);
      api.getDeviceCmdStatus.mockResolvedValue({ moduleStatus: "Connected" });
      await act(() => vi.advanceTimersByTimeAsync(APPLYING_POLL_INTERVAL_MS + 100));
      await waitFor(() => expect(result.current.ctx.cmdProxyConnected).toBe(true));
    });
  });

  describe("activate", () => {
    it("replaces the state with the response (no refetch) and drops the extra response fields", async () => {
      api.getDeviceConfigState.mockResolvedValue(makeState("unapplied_changes"));
      api.postDeviceConfigActivate.mockResolvedValue({ ...applyingState(), apply_now_triggered: false, apply_now_error: null });
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("unapplied_changes"));

      await act(() => result.current.ctx.activate());

      expect(api.postDeviceConfigActivate).toHaveBeenCalledWith("dev-1", { applyNow: true });
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("applying"));
      expect(result.current.ctx.config).not.toHaveProperty("apply_now_triggered");
      expect(api.getDeviceConfigState).toHaveBeenCalledTimes(1);
    });

    it("warns when apply now could not be triggered but the config is still activated", async () => {
      api.getDeviceConfigState.mockResolvedValue(makeState("unapplied_changes"));
      api.postDeviceConfigActivate.mockResolvedValue({ ...applyingState(), apply_now_triggered: false, apply_now_error: "proxy unreachable" });
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config).toBeDefined());

      await act(() => result.current.ctx.activate({ applyNow: true }));

      expect(api.postDeviceConfigActivate).toHaveBeenCalledWith("dev-1", { applyNow: true });
      expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining("proxy unreachable"));
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("applying"));
    });

    it("acknowledges replacement with the latest saved changes without resetting the deadline", async () => {
      const waiting = applyingState();
      waiting.apply.has_newer_changes = true;
      api.getDeviceConfigState.mockResolvedValue(waiting);
      const replacement = applyingState();
      api.postDeviceConfigActivate.mockResolvedValue({
        ...replacement, replaced_waiting: true, apply_now_triggered: false, apply_now_error: null,
      });
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config).toBeDefined());
      await act(() => result.current.ctx.activate());
      expect(result.current.ctx.config?.apply.next_poll_at).toBe(waiting.apply.next_poll_at);
      await waitFor(() => expect(result.current.ctx.config?.apply.has_newer_changes).toBe(false));
      expect(result.current.ctx.config).not.toHaveProperty("replaced_waiting");
      expect(toast.info).toHaveBeenCalledWith(
        "Waiting configuration updated with your latest saved changes. The scheduled check time is unchanged.",
      );
    });

    it("409: shows a calm info message and refreshes the state instead of an error", async () => {
      api.getDeviceConfigState.mockResolvedValueOnce(makeState("unapplied_changes"));
      api.getDeviceConfigState.mockResolvedValue(applyingState());
      api.postDeviceConfigActivate.mockRejectedValue(httpError(409, { message: "already being applied" }));
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("unapplied_changes"));

      await act(() => result.current.ctx.activate());

      expect(toast.info).toHaveBeenCalledWith("already being applied");
      expect(toast.error).not.toHaveBeenCalled();
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("applying"));
    });

    it("write failure: shows the error, activates nothing and refreshes to the failed state", async () => {
      api.getDeviceConfigState.mockResolvedValueOnce(makeState("unapplied_changes"));
      api.getDeviceConfigState.mockResolvedValue(
        makeState("failed", {
          apply: { ...makeState().apply, status: "failed", last_attempt: { status: "failed", phase: "write", error: "SEMS 502", command_status: null, rolled_back: null, rollback_error: null, requested_at: null, finished_at: null } },
        }),
      );
      api.postDeviceConfigActivate.mockRejectedValue(httpError(502, { message: "SEMS 502" }));
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("unapplied_changes"));

      await act(() => result.current.ctx.activate());

      expect(toast.error).toHaveBeenCalledWith("Could not activate the configuration: SEMS 502");
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("failed"));
      expect(result.current.ctx.config?.apply.last_attempt?.phase).toBe("write");
    });
  });

  describe("apply now", () => {
    it("replaces the state with the response", async () => {
      api.getDeviceConfigState.mockResolvedValue(applyingState());
      api.postDeviceConfigApplyNow.mockResolvedValue(applyingState());
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config).toBeDefined());
      await act(() => result.current.ctx.applyNow());
      expect(api.postDeviceConfigApplyNow).toHaveBeenCalledWith("dev-1");
    });

    it("409: nothing is waiting, refreshes the state without an error toast", async () => {
      api.getDeviceConfigState.mockResolvedValueOnce(applyingState());
      api.getDeviceConfigState.mockResolvedValue(makeState("up_to_date"));
      api.postDeviceConfigApplyNow.mockRejectedValue(httpError(409, { message: "nothing waiting" }));
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("applying"));
      await act(() => result.current.ctx.applyNow());
      expect(toast.error).not.toHaveBeenCalled();
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("up_to_date"));
    });

    it("deduplicates rapid triggers and stays busy until the device command is pending", async () => {
      api.getDeviceConfigState.mockResolvedValue(applyingState());
      const triggered = applyingState();
      triggered.apply.trigger_requested = true;
      let finish!: (state: typeof triggered) => void;
      api.postDeviceConfigApplyNow.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config).toBeDefined());
      let first!: ReturnType<typeof result.current.ctx.applyNow>;
      act(() => {
        first = result.current.ctx.applyNow();
        void result.current.ctx.applyNow();
      });
      await waitFor(() => expect(api.postDeviceConfigApplyNow).toHaveBeenCalledTimes(1));
      await act(async () => { finish(triggered); await first; });
      await waitFor(() => expect(result.current.ctx.isApplyingNow).toBe(true));
      await act(() => result.current.ctx.applyNow());
      expect(api.postDeviceConfigApplyNow).toHaveBeenCalledTimes(1);

      const pending = applyingState();
      pending.apply.phase = "applying";
      pending.apply.command_status = "pending";
      pending.apply.trigger_requested = true;
      await act(() => result.current.ctx.replaceState(pending));
      await waitFor(() => expect(result.current.ctx.isApplyingNow).toBe(false));
      await act(() => result.current.ctx.applyNow());
      expect(api.postDeviceConfigApplyNow).toHaveBeenCalledTimes(1);
    });
  });

  describe("save", () => {
    const nameChange: DeviceConfigChange = change({ path: "nat_rules.0", change: "added", row_index: 0, row_key: "n1" });

    it("replaces the state with the save response, does not refetch and clears the local edits", async () => {
      api.getDeviceConfigState.mockResolvedValue(makeState("up_to_date"));
      const saved = { ...makeState("unapplied_changes", {}, { nat: [nameChange] }), saved_section: "nat" };
      api.putDeviceConfigDesiredNat.mockResolvedValue(saved);
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config).toBeDefined());

      act(() => result.current.ctx.setDraft("nat", (p) => ({ ...p, nat_enabled: true, nat_rules: [{ name: "n1", extIp: "1.1.1.1", intIp: "2.2.2.2", ...NAT_DIRECTION }] })));
      expect(result.current.ctx.isDirty("nat")).toBe(true);
      expect(result.current.ctx.hasUnsavedEdits).toBe(true);

      const form = result.current.ctx.getDraft("nat")!;
      await act(async () => result.current.nat.save(form));
      await waitFor(() => expect(result.current.ctx.config?.state).toBe("unapplied_changes"));

      expect(api.putDeviceConfigDesiredNat).toHaveBeenCalledWith("dev-1", { nat_enabled: true, nat_rules: [{ name: "n1", extIp: "1.1.1.1", intIp: "2.2.2.2", ...NAT_DIRECTION }] });
      expect(result.current.ctx.config).not.toHaveProperty("saved_section");
      expect(result.current.ctx.config?.changed_sections).toEqual(["nat"]);
      expect(result.current.ctx.hasUnsavedEdits).toBe(false);
      expect(api.getDeviceConfigState).toHaveBeenCalledTimes(1);
      expect(toast.success).toHaveBeenCalledWith("Saved. Click Activate Config to apply it to the device.");
    });

    it("400: exposes the error, keeps the saved state and the user's edits", async () => {
      api.getDeviceConfigState.mockResolvedValue(makeState("up_to_date"));
      api.putDeviceConfigDesiredNat.mockRejectedValue(
        httpError(400, { message: "Validation failed", errors: [{ location: "nat_rules.0.intIp", message: "not in LAN3" }] }),
      );
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config).toBeDefined());

      act(() => result.current.ctx.setDraft("nat", (p) => ({ ...p, nat_enabled: true, nat_rules: [{ name: "n1", extIp: "1.1.1.1", intIp: "9.9.9.9", ...NAT_DIRECTION }] })));
      const form = result.current.ctx.getDraft("nat")!;
      await act(async () => result.current.nat.save(form));
      await waitFor(() => expect(result.current.nat.error).toBeTruthy());

      expect(result.current.ctx.config?.state).toBe("up_to_date");
      expect(result.current.ctx.config?.sections.nat.desired.nat_rules).toEqual([]);
      expect(result.current.ctx.isDirty("nat")).toBe(true);
      expect(toast.success).not.toHaveBeenCalled();
    });

    it("drops the local edit once the values are back to the saved ones", async () => {
      api.getDeviceConfigState.mockResolvedValue(makeState("up_to_date"));
      const { result } = setup();
      await waitFor(() => expect(result.current.ctx.config).toBeDefined());
      act(() => result.current.ctx.setDraft("nat", (p) => ({ ...p, nat_rules: [{ name: "n1", extIp: "1.1.1.1", intIp: "2.2.2.2", ...NAT_DIRECTION }] })));
      expect(result.current.ctx.isDirty("nat")).toBe(true);
      act(() => result.current.ctx.setDraft("nat", (p) => ({ ...p, nat_rules: [] })));
      expect(result.current.ctx.isDirty("nat")).toBe(false);
      expect(result.current.ctx.getDraft("nat")).toBeUndefined();
    });
  });
});
