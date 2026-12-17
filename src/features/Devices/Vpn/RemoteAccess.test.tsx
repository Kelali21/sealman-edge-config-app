import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RemoteAccess from "./RemoteAccess";

const mocks = vi.hoisted(() => ({
  hasPermission: true,
  isLoading: false,
  noPermissionsMessage: "You don't have permission device.vpn.connect on device test-device.",
}));

vi.mock("@/features/authorization/permissions/use-permissions", () => ({
  usePermissions: () => ({
    hasPermission: mocks.hasPermission,
    isLoading: mocks.isLoading,
    noPermissionsMessage: mocks.noPermissionsMessage,
  }),
}));
vi.mock("./VpnPage", () => ({ default: () => <div>VPN page</div> }));

function renderRoute(path = "vpn") {
  return render(
    <MemoryRouter initialEntries={[`/devices/test-device/remote-access/${path}`]}>
      <Routes>
        <Route path="/devices/:deviceId/remote-access/*" element={<RemoteAccess />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("RemoteAccess VPN permission", () => {
  beforeEach(() => {
    mocks.hasPermission = true;
    mocks.isLoading = false;
  });

  it("renders the VPN section when the permission is granted", () => {
    renderRoute();
    expect(screen.getByText("VPN page")).toBeInTheDocument();
  });

  it("shows loading while permission is being resolved", () => {
    mocks.isLoading = true;
    renderRoute();
    expect(screen.getByText("Loading VPN access...")).toBeInTheDocument();
  });

  it("fails closed on the VPN route with the permission message", () => {
    mocks.hasPermission = false;
    renderRoute("vpn");
    expect(screen.getByText("Access Restricted")).toBeInTheDocument();
    expect(screen.getByText(mocks.noPermissionsMessage)).toBeInTheDocument();
  });

  it("does not gate WebVNC when the VPN permission is missing", () => {
    mocks.hasPermission = false;
    renderRoute("web-vnc");
    expect(screen.getByText("WebVNC")).toBeInTheDocument();
    expect(screen.queryByText("Access Restricted")).not.toBeInTheDocument();
  });
});
