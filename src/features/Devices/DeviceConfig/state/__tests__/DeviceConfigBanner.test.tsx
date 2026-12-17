import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DeviceConfigState } from "@/api/edgeConfig/deviceConfigState";
import DeviceConfigBanner from "../DeviceConfigBanner";
import { makeState } from "./fixtures";

const permission = vi.hoisted(() => ({ hasPermission: true }));
vi.mock("@/features/authorization/permissions/use-permissions", () => ({
  usePermissions: () => ({ hasPermission: permission.hasPermission, noPermissionsMessage: "no permission" }),
}));

const NOW = new Date("2026-01-01T12:00:00Z");

function renderBanner(config: DeviceConfigState, props: Partial<React.ComponentProps<typeof DeviceConfigBanner>> = {}) {
  const handlers = { onRetry: vi.fn(), onApplyNow: vi.fn() };
  render(
    <DeviceConfigBanner
      config={config}
      deviceId="dev-1"
      isOffline={false}
      canApplyNow={false}
      isRetrying={false}
      isApplyingNow={false}
      {...handlers}
      {...props}
    />,
  );
  return handlers;
}

const applying = (overrides: Partial<DeviceConfigState["apply"]> = {}) =>
  makeState("applying", {
    apply: {
      status: "applying",
      phase: "waiting",
      command_status: null,
      trigger_requested: false,
      requested_at: "2026-01-01T11:50:00Z",
      written_at: "2026-01-01T11:55:00Z",
      last_seen_at: "2026-01-01T11:50:00Z",
      poll_interval_seconds: 3600,
      next_poll_at: "2026-01-01T12:50:00Z",
      has_newer_changes: false,
      last_attempt: null,
      ...overrides,
    },
  });

describe("DeviceConfigBanner", () => {
  beforeEach(() => {
    permission.hasPermission = true;
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  it.each([
    ["up_to_date", "device-config-banner-up-to-date", "All synced up"],
    ["unapplied_changes", "device-config-banner-unapplied", "You have unapplied changes."],
    ["applying", "device-config-banner-waiting", "Waiting for the device to start applying"],
    ["failed", "device-config-banner-failed", "Configuration activation failed"],
  ] as const)("shows exactly one primary banner for %s", (state, testId, text) => {
    renderBanner(makeState(state));
    expect(screen.getByTestId(testId)).toHaveTextContent(text);
    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("shows the newer-changes line only while applying and when the server says so", () => {
    renderBanner(applying({ has_newer_changes: true, phase: "applying" }));
    expect(screen.getByText("You have newer saved changes that are not part of this activation.")).toBeInTheDocument();
  });

  it("omits the newer-changes line otherwise", () => {
    renderBanner(applying());
    expect(screen.queryByText(/newer saved changes/)).not.toBeInTheDocument();
  });

  describe("offline strip", () => {
    it.each(["unapplied_changes", "applying"] as const)("is shown in addition to the primary banner for %s", (state) => {
      renderBanner(makeState(state, state === "applying" ? applying() : {}), { isOffline: true });
      expect(screen.getByTestId("device-config-banner-offline")).toHaveTextContent(
        "The device is offline. Changes will be applied once the device comes back online.",
      );
      expect(screen.getAllByRole("status")).toHaveLength(2);
    });

    it.each(["up_to_date", "failed"] as const)("is not shown for %s", (state) => {
      renderBanner(makeState(state), { isOffline: true });
      expect(screen.queryByTestId("device-config-banner-offline")).not.toBeInTheDocument();
    });

    it("is not shown while the device is online", () => {
      renderBanner(makeState("unapplied_changes"));
      expect(screen.queryByTestId("device-config-banner-offline")).not.toBeInTheDocument();
    });

    it("replaces the countdown while the device is offline", () => {
      renderBanner(applying(), { isOffline: true });
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    });
  });

  describe("failed", () => {
    const failed = (phase: "write" | "device" | null, extra = {}) =>
      makeState("failed", {
        apply: {
          ...makeState().apply,
          status: "failed",
          last_attempt: {
            status: "failed",
            phase,
            error: "boom",
            command_status: "error",
            rolled_back: true,
            rollback_error: null,
            requested_at: null,
            finished_at: null,
            ...extra,
          },
        },
      });

    it("explains a write failure", () => {
      renderBanner(failed("write"));
      expect(screen.getByText("The configuration could not be written to the device management system. Nothing was activated.")).toBeInTheDocument();
    });

    it("explains a device failure and puts the error and rollback problems into the details", () => {
      renderBanner(failed("device", { rolled_back: false, rollback_error: "sems down" }));
      expect(screen.getByText("The device could not apply the configuration. Restoration of the previous configuration could not be confirmed.")).toBeInTheDocument();
      expect(screen.getByText("boom")).toBeInTheDocument();
      expect(screen.getByText("Device command status: error")).toBeInTheDocument();
      expect(screen.getByText("The previous configuration could not be confirmed as restored.")).toBeInTheDocument();
      expect(screen.getByText("Rollback error: sems down")).toBeInTheDocument();
    });

    it("calls onRetry when Retry is clicked", async () => {
      const { onRetry } = renderBanner(failed("device"));
      await userEvent.click(screen.getByRole("button", { name: "Retry" }));
      expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it("disables Retry without write permission", () => {
      permission.hasPermission = false;
      renderBanner(failed("device"));
      expect(screen.getByRole("button", { name: "Retry" })).toBeDisabled();
    });

    it("disables Retry while a retry is in flight", () => {
      renderBanner(failed("device"), { isRetrying: true });
      expect(screen.getByRole("button", { name: "Retry" })).toBeDisabled();
    });
  });

  describe("countdown", () => {
    it("shows the time left until the device contacts SEMS next with a progress bar", () => {
      renderBanner(applying());
      expect(screen.getByText("Next scheduled device check in about 50 min")).toBeInTheDocument();
      expect(screen.getByRole("progressbar")).toBeInTheDocument();
    });

    it("keeps waiting instead of erroring once the device is late", () => {
      renderBanner(applying({ next_poll_at: "2026-01-01T11:59:00Z" }));
      expect(screen.getByText("Waiting for the device to check in. Applying has not started yet.")).toBeInTheDocument();
      expect(screen.getByTestId("device-config-banner-waiting")).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(60000));
      expect(screen.queryByText(/Next scheduled device check/)).not.toBeInTheDocument();
    });

    it("only waits, without a countdown, when the server has no time for the next contact", () => {
      renderBanner(applying({ last_seen_at: null, next_poll_at: null }));
      expect(screen.getByText("Waiting for the device to check in. Applying has not started yet.")).toBeInTheDocument();
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    });

    it("removes the countdown once the command is pending, even with a future poll time", () => {
      renderBanner(applying({ phase: "applying", command_status: "pending" }));
      expect(screen.getByTestId("device-config-banner-applying")).toHaveTextContent("The device command is pending.");
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
      expect(screen.queryByText(/Next scheduled device check/)).not.toBeInTheDocument();
    });

    it("explains how newer saved changes replace the waiting configuration", () => {
      renderBanner(applying({ has_newer_changes: true }));
      expect(screen.getByText(/Click Activate Config again to replace the waiting configuration without restarting the timer/)).toBeInTheDocument();
    });
  });

  describe("Apply now", () => {
    it("is shown while applying when the cmd proxy is connected and triggers the action", async () => {
      const { onApplyNow } = renderBanner(applying(), { canApplyNow: true });
      await userEvent.click(screen.getByRole("button", { name: "Apply now" }));
      expect(onApplyNow).toHaveBeenCalledTimes(1);
    });

    it("is not shown while applying when the cmd proxy is not connected", () => {
      renderBanner(applying(), { canApplyNow: false });
      expect(screen.queryByRole("button", { name: "Apply now" })).not.toBeInTheDocument();
    });

    it("shows a busy disabled action until the requested command becomes pending", async () => {
      const { onApplyNow } = renderBanner(applying({ trigger_requested: true }), { canApplyNow: true, isApplyingNow: true });
      const button = screen.getByRole("button", { name: "Waiting for device..." });
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute("aria-busy", "true");
      await userEvent.dblClick(button);
      expect(onApplyNow).not.toHaveBeenCalled();
    });

    it("keeps the banner action disabled once the command is pending", async () => {
      const { onApplyNow } = renderBanner(applying({ phase: "applying", command_status: "pending" }), { canApplyNow: true });
      const button = screen.getByRole("button", { name: "Apply now" });
      expect(button).toBeDisabled();
      await userEvent.click(button);
      expect(onApplyNow).not.toHaveBeenCalled();
    });

    it.each(["up_to_date", "unapplied_changes", "failed"] as const)("is not shown in state %s", (state) => {
      renderBanner(makeState(state), { canApplyNow: true });
      expect(screen.queryByRole("button", { name: "Apply now" })).not.toBeInTheDocument();
    });
  });

  it("shows a subtle note when refreshing failed but the old state is still displayed", () => {
    renderBanner(makeState("up_to_date"), { hasConnectionProblem: true });
    expect(screen.getByText("Connection problem, retrying...")).toBeInTheDocument();
    expect(screen.getByTestId("device-config-banner-up-to-date")).toBeInTheDocument();
  });
});
