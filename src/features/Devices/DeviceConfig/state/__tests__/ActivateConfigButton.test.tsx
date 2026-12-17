import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DeviceConfigStatus } from "@/api/edgeConfig/deviceConfigState";
import { ActivateConfigButton } from "../../ActivateConfigButton";
import { DeviceConfigStateContext, type DeviceConfigStateContextValue } from "../context";
import DeviceConfigStatusPanel from "../DeviceConfigStatusPanel";
import { makeState } from "./fixtures";

const permission = vi.hoisted(() => ({ hasPermission: true }));
vi.mock("@/features/authorization/permissions/use-permissions", () => ({
  usePermissions: () => ({ hasPermission: permission.hasPermission, noPermissionsMessage: "no permission" }),
}));

const activate = vi.fn();
const applyNow = vi.fn();

function renderWithState(state: DeviceConfigStatus, overrides: Partial<DeviceConfigStateContextValue> = {}, ui = <ActivateConfigButton />) {
  const value = {
    deviceId: "dev-1",
    config: makeState(state, state === "applying" ? { apply: { ...makeState().apply, status: "applying", phase: "waiting", next_poll_at: "2099-01-01T00:00:00Z", written_at: "2098-12-31T23:00:00Z" } } : {}),
    isLoading: false,
    error: undefined,
    refetch: vi.fn(),
    hasConnectionProblem: false,
    isOffline: false,
    cmdProxyConnected: false,
    activate,
    isActivating: false,
    applyNow,
    isApplyingNow: false,
    replaceState: vi.fn(),
    getDraft: vi.fn(),
    setDraft: vi.fn(),
    clearDraft: vi.fn(),
    isDirty: () => false,
    hasUnsavedEdits: false,
    ...overrides,
  } as DeviceConfigStateContextValue;
  return render(<DeviceConfigStateContext.Provider value={value}>{ui}</DeviceConfigStateContext.Provider>);
}

describe("ActivateConfigButton", () => {
  beforeEach(() => {
    permission.hasPermission = true;
    activate.mockReset().mockResolvedValue(undefined);
    applyNow.mockReset();
  });

  it.each([
    ["unapplied_changes", true],
    ["failed", true],
    ["up_to_date", false],
    ["applying", false],
  ] as const)("in state %s the button is enabled: %s", (state, enabled) => {
    renderWithState(state);
    const button = screen.getByRole("button", { name: /Activate Config/ });
    if (enabled) expect(button).toBeEnabled();
    else expect(button).toBeDisabled();
  });

  it.each(["unapplied_changes", "failed", "up_to_date", "applying"] as const)("shows the warning icon only for unapplied_changes (%s)", (state) => {
    renderWithState(state);
    const icon = screen.queryByRole("img", { name: "Unapplied changes" });
    if (state === "unapplied_changes") expect(icon).toBeInTheDocument();
    else expect(icon).not.toBeInTheDocument();
  });

  it("is disabled without write permission", () => {
    permission.hasPermission = false;
    renderWithState("unapplied_changes");
    expect(screen.getByRole("button", { name: /Activate Config/ })).toBeDisabled();
  });

  it("is disabled and busy while the request is in flight (no double clicks)", () => {
    renderWithState("unapplied_changes", { isActivating: true });
    const button = screen.getByRole("button", { name: /Activate Config/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  it("activates on click", async () => {
    renderWithState("unapplied_changes");
    await userEvent.click(screen.getByRole("button", { name: /Activate Config/ }));
    expect(activate).toHaveBeenCalledWith(undefined);
  });

  describe("unsaved edits", () => {
    it("asks first and does not activate when cancelled", async () => {
      renderWithState("unapplied_changes", { hasUnsavedEdits: true });
      await userEvent.click(screen.getByRole("button", { name: /Activate Config/ }));
      expect(screen.getByText("You have edits that are not saved. They will not be activated. Save them first or continue?")).toBeInTheDocument();
      expect(activate).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(activate).not.toHaveBeenCalled();
    });

    it("activates when the user continues anyway", async () => {
      renderWithState("unapplied_changes", { hasUnsavedEdits: true });
      await userEvent.click(screen.getByRole("button", { name: /Activate Config/ }));
      await userEvent.click(screen.getByRole("button", { name: "Activate anyway" }));
      expect(activate).toHaveBeenCalledTimes(1);
    });
  });

  describe("single activation action", () => {
    it("shows only one activation action even when cmd proxy is connected", async () => {
      renderWithState("unapplied_changes", { cmdProxyConnected: true });
      expect(screen.getAllByRole("button")).toHaveLength(1);
      await userEvent.click(screen.getByRole("button", { name: /Activate Config/ }));
      expect(activate).toHaveBeenCalledTimes(1);
    });

    it.each(["waiting", "applying"] as const)("allows replacing newer saved changes only while waiting (%s)", (phase) => {
      renderWithState("applying", {
        config: makeState("applying", { apply: { ...makeState().apply, status: "applying", phase, has_newer_changes: true } }),
      });
      const button = screen.getByRole("button", { name: /Activate Config/ });
      if (phase === "waiting") expect(button).toBeEnabled();
      else expect(button).toBeDisabled();
    });

    it("is not offered when the cmd proxy is not connected or in other states", () => {
      renderWithState("unapplied_changes", { cmdProxyConnected: false });
      expect(screen.queryByRole("button", { name: "Activate and apply now" })).not.toBeInTheDocument();
    });

    it("is not offered while applying", () => {
      renderWithState("applying", { cmdProxyConnected: true });
      expect(screen.queryByRole("button", { name: "Activate and apply now" })).not.toBeInTheDocument();
    });
  });
});

describe("DeviceConfigStatusPanel Apply now", () => {
  beforeEach(() => {
    permission.hasPermission = true;
    applyNow.mockReset();
  });

  it("shows Apply now while applying with the cmd proxy connected and calls applyNow", async () => {
    renderWithState("applying", { cmdProxyConnected: true }, <DeviceConfigStatusPanel />);
    await userEvent.click(screen.getByRole("button", { name: "Apply now" }));
    expect(applyNow).toHaveBeenCalledTimes(1);
  });

  it("does not show Apply now while applying when the cmd proxy is not connected", () => {
    renderWithState("applying", { cmdProxyConnected: false }, <DeviceConfigStatusPanel />);
    expect(screen.queryByRole("button", { name: "Apply now" })).not.toBeInTheDocument();
  });

  it("does not show Apply now when nothing is applying even if the cmd proxy is connected", () => {
    renderWithState("unapplied_changes", { cmdProxyConnected: true }, <DeviceConfigStatusPanel />);
    expect(screen.queryByRole("button", { name: "Apply now" })).not.toBeInTheDocument();
  });
});
