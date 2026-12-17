import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MappedEndpoint } from "@/generated/edge-administration/hooks/network/usePostNetworkOverview";
import { VpnBulkAction } from "./VpnBulkAction";
import { useVPNConnectionLock } from "@/features/Devices/Network/smart_ems/stores";

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  disconnect: vi.fn(),
  invalidate: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  vpnConnected: true,
  connections: [] as { id: number; endpointDevice?: { id: number }; device?: { id: number } }[],
}));
vi.mock("react-toastify", () => ({ toast: { success: mocks.success, error: mocks.error } }));
vi.mock("@/features/Devices/Network/smart_ems/services/smartems/api", () => ({ openVpnConnectionByEndpointId: mocks.connect, closeVpnConnectionById: mocks.disconnect }));
vi.mock("@/features/Devices/Network/smart_ems/services/smartems/hooks", () => ({
  useGetVpnContainerClientBySerialNumber: () => ({ vpnContainerClient: {
    seenAt: "2025-01-02T00:00:00Z",
    endpointDevices: [
      { id: 1, physicalIp: "10.0.0.1", createdAt: "2025-01-01T00:00:00Z" },
      { id: 2, physicalIp: "10.0.0.2", createdAt: "2025-01-01T00:00:00Z" },
    ],
  } }),
  useGetVpnContainerClientByName: () => ({ vpnContainerClient: undefined }),
  useGetUserEndpointDeviceConnectionsQuery: () => ({ connections: mocks.connections, data: { user: { vpnConnected: mocks.vpnConnected } } }),
  useIsUserAuthenticated: () => ({ isAuthenticated: true }),
  useInvalidateConnections: () => ({ invalidate: mocks.invalidate }),
  isWaiting: (createdAt: Date, seenAt: Date) => createdAt >= seenAt,
}));

const endpoints = [
  { ip: "10.0.0.1", status: "online", source: "configured", ports: [] },
  { ip: "10.0.0.2", status: "online", source: "configured", ports: [] },
] satisfies MappedEndpoint[];

describe("VPN bulk action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.vpnConnected = true;
    mocks.connections = [];
    mocks.connect.mockResolvedValue(true);
    mocks.disconnect.mockResolvedValue(true);
    mocks.invalidate.mockResolvedValue(undefined);
    useVPNConnectionLock.getState().setIsConnectingOrDisconnecting(false);
  });

  it("connects remaining eligible endpoints when connections are mixed", async () => {
    mocks.connections = [{ id: 11, endpointDevice: { id: 1 } }];
    render(<VpnBulkAction deviceId="gateway" endpoints={endpoints} />);

    const connectAllButton = screen.getByRole("button", { name: "Connect all" });
    expect(connectAllButton).toHaveClass("w-40", "justify-center");
    fireEvent.click(connectAllButton);
    await waitFor(() => expect(mocks.invalidate).toHaveBeenCalled());
    expect(mocks.connect).toHaveBeenCalledTimes(1);
    expect(mocks.connect).toHaveBeenCalledWith(2);
    expect(mocks.disconnect).not.toHaveBeenCalled();
  });

  it("includes offline endpoints when Network Scan is disabled", async () => {
    const offlineEndpoints: MappedEndpoint[] = endpoints.map((endpoint) => ({ ...endpoint, status: "offline" }));
    render(<VpnBulkAction deviceId="gateway" endpoints={offlineEndpoints} networkScanEnabled={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Connect all" }));
    await waitFor(() => expect(mocks.invalidate).toHaveBeenCalled());
    expect(mocks.connect).toHaveBeenCalledTimes(2);
    expect(mocks.connect).toHaveBeenCalledWith(1);
    expect(mocks.connect).toHaveBeenCalledWith(2);
  });

  it("disconnects only connections belonging to this container, including offline endpoints", async () => {
    mocks.connections = [
      { id: 11, endpointDevice: { id: 1 } },
      { id: 12, endpointDevice: { id: 2 } },
      { id: 99, endpointDevice: { id: 999 } },
      { id: 100, device: { id: 1 } },
    ];
    render(<VpnBulkAction deviceId="gateway" endpoints={[{ ...endpoints[0], status: "offline" }]} />);

    fireEvent.click(screen.getByRole("button", { name: "Disconnect all" }));
    await waitFor(() => expect(mocks.invalidate).toHaveBeenCalled());
    expect(mocks.disconnect.mock.calls).toEqual([[11], [12]]);
    expect(mocks.connect).not.toHaveBeenCalled();
  });

  it("reports partial failures, refreshes status, and releases the lock", async () => {
    mocks.connect.mockRejectedValueOnce(new Error("failed"));
    render(<VpnBulkAction deviceId="gateway" endpoints={endpoints} />);

    fireEvent.click(screen.getByRole("button", { name: "Connect all" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Could not connect 1 endpoint(s)."));
    expect(mocks.connect).toHaveBeenCalledTimes(2);
    expect(mocks.invalidate).toHaveBeenCalled();
    expect(useVPNConnectionLock.getState().isConnectingOrDisconnecting).toBe(false);
  });

  it("disables connect when the workstation VPN or endpoint list is unavailable", () => {
    mocks.vpnConnected = false;
    const { rerender } = render(<VpnBulkAction deviceId="gateway" endpoints={endpoints} />);
    expect(screen.getByRole("button", { name: "Connect all" })).toBeDisabled();
    mocks.vpnConnected = true;
    rerender(<VpnBulkAction deviceId="gateway" endpoints={endpoints} disabled />);
    expect(screen.getByRole("button", { name: "Connect all" })).toBeDisabled();
  });

  it("shows Please wait while another VPN action holds the shared lock", () => {
    useVPNConnectionLock.getState().setIsConnectingOrDisconnecting(true);
    render(<VpnBulkAction deviceId="gateway" endpoints={endpoints} />);

    expect(screen.getByRole("button", { name: "Please wait" })).toBeDisabled();
  });
});