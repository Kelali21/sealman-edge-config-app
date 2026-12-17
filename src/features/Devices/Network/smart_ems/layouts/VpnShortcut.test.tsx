import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SmartEmsVpnShortcut } from "./VpnShortcut";
import { useVPNConnectionLock } from "../stores";

const mocks = vi.hoisted(() => ({
  isLoading: false,
  isError: false,
  connectionError: false,
  authenticated: true,
  vpnConnected: true,
  vpnContainerClient: { seenAt: "2025-01-02T00:00:00.000Z", virtualSubnetCidr: 26, endpointDevices: [] } as { seenAt: string; virtualSubnetCidr?: number; endpointDevices: unknown[] } | undefined,
  endpointDevice: { id: 7, createdAt: "2025-01-01T00:00:00.000Z" } as { id: number; createdAt: string } | undefined,
  connection: undefined as { id: number; endpointDevice: { virtualIp: string } } | undefined,
  copy: vi.fn(),
  addMutate: vi.fn(),
  addMutateAsync: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock("../services/smartems/hooks", () => ({
  useGetVpnContainerClientByName: () => ({
    vpnContainerClient: mocks.vpnContainerClient,
    isLoading: mocks.isLoading,
    isError: mocks.isError,
    refetch: mocks.refetch,
  }),
  useGetVpnContainerClientBySerialNumber: () => ({ vpnContainerClient: undefined, refetch: mocks.refetch }),
  useGetVPNContainerEndpointDevices: () => ({ endpointDevices: [] }),
  useGetEndpointByIp: () => mocks.endpointDevice,
  useGetConnectionByEndpointDeviceId: () => ({ connection: mocks.connection, isError: mocks.connectionError, data: { user: { vpnConnected: mocks.vpnConnected } } }),
  useIsUserAuthenticated: () => ({ isAuthenticated: mocks.authenticated, isLoading: false }),
  isWaiting: (createdAt: Date, seenAt: Date) => createdAt.getTime() >= seenAt.getTime(),
  getVpnEndpointCapacity: (cidr?: number) => cidr ? 2 ** (32 - cidr) - 1 : undefined,
}));
vi.mock("../hooks/useClipboardCopy", () => ({ useClipboardCopy: () => ({ copy: mocks.copy }) }));
vi.mock("@/features/authorization/permissions/use-permissions", () => ({ usePermissions: () => ({ hasPermission: true, noPermissionsMessage: undefined }) }));
vi.mock("@/features/authorization/permissions/use-permissions", () => ({ usePermissions: () => ({ hasPermission: true, noPermissionsMessage: undefined }) }));
vi.mock("../hooks/useAddVpnEndpoint", () => ({ useAddVpnEndpoint: (onAdded: (deviceId: string, physicalIp: string) => void) => ({ mutate: mocks.addMutate, mutateAsync: async (variables: { deviceId: string; physicalIp: string }) => { const result = await mocks.addMutateAsync(variables); onAdded(variables.deviceId, variables.physicalIp); return result; }, isPending: false }) }));
vi.mock("../components/vpn/endpoint_device_shortcuts/Wait", () => ({ Wait: () => <span>Wait control</span> }));
vi.mock("../components/vpn/endpoint_device_shortcuts/Connect", () => ({ Connect: ({ disabled }: { disabled?: boolean }) => <button disabled={disabled}>Connect</button> }));
vi.mock("../components/vpn/endpoint_device_shortcuts/Disconnect", () => ({ Disconnect: () => <button aria-label="Disconnect from VPN">Disconnect</button> }));
vi.mock("../components/vpn/endpoint_device_shortcuts/Loading", () => ({ LoadingShortcut: () => <span>Loading shortcut</span> }));
vi.mock("../components/vpn/endpoint_device_shortcuts/NoContainer", () => ({ NoVpnContainerClient: () => <span>No container control</span> }));
vi.mock("../components/vpn/endpoint_device_shortcuts/Alert", () => ({ NotInContainer: () => <span>Not registered control</span> }));

describe("SmartEmsVpnShortcut status text", () => {
  beforeEach(() => {
    useVPNConnectionLock.getState().setIsConnectingOrDisconnecting(false);
    window.sessionStorage.clear();
    mocks.isLoading = false;
    mocks.isError = false;
    mocks.connectionError = false;
    mocks.authenticated = true;
    mocks.vpnConnected = true;
    mocks.vpnContainerClient = { seenAt: "2025-01-02T00:00:00.000Z", virtualSubnetCidr: 26, endpointDevices: [] };
    mocks.endpointDevice = { id: 7, createdAt: "2025-01-01T00:00:00.000Z" };
    mocks.connection = undefined;
    mocks.copy.mockReset();
    mocks.addMutate.mockReset();
    mocks.addMutateAsync.mockReset().mockResolvedValue({ name: "Test endpoint", physicalIp: "10.0.0.1", virtualIpHostPart: 1 });
    mocks.refetch.mockReset();
  });

  const renderShortcut = (status = "online") => render(
    <SmartEmsVpnShortcut endpointPhysicalIp="10.0.0.1" vpnContainerName="gateway-1" status={status} showStatusText />,
  );

  it("explains when an endpoint is offline", () => {
    renderShortcut("offline");
    expect(screen.getByRole("status")).toHaveTextContent("Offline");
  });

  it("explains when no VPN container is available", () => {
    mocks.vpnContainerClient = undefined;
    renderShortcut();
    expect(screen.getByRole("status")).toHaveTextContent("VPN container unavailable");
  });

  it("shows the same please-wait action while VPN status is loading", () => {
    mocks.isLoading = true;
    render(<SmartEmsVpnShortcut endpointPhysicalIp="10.0.0.1" vpnContainerName="gateway-1" status="online" showConnectionDetails />);

    expect(screen.getByRole("button", { name: "Please wait" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Please wait" })).toHaveTextContent("Please wait");
  });

  it("shows when an endpoint is not registered in the SEMS VPN container", () => {
    mocks.endpointDevice = undefined;
    render(<SmartEmsVpnShortcut endpointPhysicalIp="10.0.0.1" vpnContainerName="gateway-1" status="online" showConnectionDetails />);

    expect(screen.getByText("Endpoint is not registered in the SMART EMS VPN container.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add SEMS endpoint device" })).toBeEnabled();
  });

  it("does not claim registration is missing without SMART EMS authorization", () => {
    mocks.endpointDevice = undefined;
    mocks.authenticated = false;
    render(<SmartEmsVpnShortcut endpointPhysicalIp="10.0.0.1" vpnContainerName="gateway-1" status="online" showConnectionDetails />);

    expect(screen.getByText("Authorize SMART EMS to check endpoint availability.")).toBeInTheDocument();
    expect(screen.queryByText("Endpoint is not registered in the SMART EMS VPN container.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add SEMS endpoint device" })).not.toBeInTheDocument();
  });

  it("explains when VPN availability could not be checked", () => {
    mocks.connectionError = true;
    renderShortcut();
    expect(screen.getByRole("status")).toHaveTextContent("VPN availability could not be checked");
  });

  it("shows and copies the virtual IP for a connected endpoint", () => {
    mocks.connection = { id: 12, endpointDevice: { virtualIp: "10.8.0.23" } };
    renderShortcut();

    expect(screen.getByText("Connected")).toBeInTheDocument();
    expect(screen.getByText("10.8.0.23")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Disconnect from VPN" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Copy virtual IP" }));
    expect(mocks.copy).toHaveBeenCalledWith("10.8.0.23", "Virtual IP copied");
  });

  it("shows connected state and virtual-IP actions when rendered in row mode", () => {
    mocks.connection = { id: 12, endpointDevice: { virtualIp: "10.8.0.23" } };
    render(<SmartEmsVpnShortcut endpointPhysicalIp="10.0.0.1" vpnContainerName="gateway-1" status="online" showConnectionDetails />);
    expect(screen.getByText("Connected")).toBeInTheDocument();
    expect(screen.getByText("10.8.0.23")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Disconnect from VPN" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy virtual IP" })).toBeInTheDocument();
  });

  it("renders aligned status, virtual-IP, and action cells in table mode", () => {
    mocks.connection = { id: 12, endpointDevice: { virtualIp: "10.8.0.23" } };
    render(
      <table><tbody><tr>
        <td>Endpoint</td>
        <SmartEmsVpnShortcut endpointPhysicalIp="10.0.0.1" vpnContainerName="gateway-1" status="online" showConnectionDetails tableCells />
      </tr></tbody></table>,
    );

    const row = screen.getByRole("row");
    expect(within(row).getAllByRole("cell")).toHaveLength(4);
    expect(within(row).getByText("Connected")).toBeInTheDocument();
    expect(within(row).getByText("Connected")).toHaveClass("text-xs", "font-semibold", "text-green-700");
    expect(within(row).getByText("Connected").querySelector("span")).toHaveClass("h-1.5", "w-1.5", "rounded-full", "bg-green-600");
    expect(within(row).getByText("10.8.0.23")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Disconnect from VPN" })).toBeInTheDocument();
  });

  it("uses plain muted text for the disconnected endpoint state", () => {
    render(
      <table><tbody><tr>
        <td>Endpoint</td>
        <SmartEmsVpnShortcut endpointPhysicalIp="10.0.0.1" vpnContainerName="gateway-1" status="online" showConnectionDetails tableCells />
      </tr></tbody></table>,
    );
    expect(screen.getByText("Not connected")).toHaveClass("text-xs", "font-semibold", "text-muted-foreground");
    expect(screen.getByText("Not connected").tagName).toBe("SPAN");
  });

  it("shows VPN disconnected separately from endpoint offline state and omits connect", () => {
    render(<SmartEmsVpnShortcut endpointPhysicalIp="10.0.0.1" vpnContainerName="gateway-1" status="offline" showConnectionDetails />);

    expect(screen.getByText("Not connected")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Connect to VPN" })).not.toBeInTheDocument();
  });

  it("allows Connect for an offline endpoint when Network Scan is disabled", () => {
    render(<SmartEmsVpnShortcut endpointPhysicalIp="10.0.0.1" vpnContainerName="gateway-1" status="offline" networkScanEnabled={false} showConnectionDetails tableCells />);

    expect(screen.getByRole("button", { name: "Connect" })).toBeEnabled();
    expect(screen.getByText("Not connected")).toBeInTheDocument();
  });

  it("shows Please wait on the offline endpoint Connect action while the shared lock is held", () => {
    useVPNConnectionLock.getState().setIsConnectingOrDisconnecting(true);
    render(<SmartEmsVpnShortcut endpointPhysicalIp="10.0.0.1" vpnContainerName="gateway-1" status="offline" showConnectionDetails tableCells />);

    expect(screen.getByRole("button", { name: "Please wait" })).toBeDisabled();
  });

  it("offers to add an endpoint that is missing from the SMART EMS container", async () => {
    mocks.endpointDevice = undefined;
    render(<SmartEmsVpnShortcut endpointPhysicalIp="192.168.0.30" endpointName="Test endpoint" vpnContainerName="gateway-1" status="online" showConnectionDetails />);

    expect(screen.getByText("Endpoint is not registered in the SMART EMS VPN container.")).toBeInTheDocument();
    const addButton = screen.getByRole("button", { name: "Add SEMS endpoint device" });
    fireEvent.click(addButton);
    await vi.waitFor(() => expect(mocks.addMutateAsync).toHaveBeenCalledWith({
      deviceId: "gateway-1",
      name: "Test endpoint",
      physicalIp: "192.168.0.30",
    }));
    expect(mocks.addMutate).not.toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(screen.getByText(/SEMS refresh in|Reload the page/)).toBeInTheDocument();
    });
  });

  it("keeps the post-add countdown when the endpoint appears and across remounts until SEMS refreshes", async () => {
    mocks.endpointDevice = undefined;
    mocks.vpnContainerClient = { seenAt: new Date(Date.now() - 60_000).toISOString(), virtualSubnetCidr: 26, endpointDevices: [] };
    const shortcut = <SmartEmsVpnShortcut endpointPhysicalIp="192.168.0.30" endpointName="Test endpoint" vpnContainerName="gateway-1" status="offline" showConnectionDetails />;
    const view = render(shortcut);

    fireEvent.click(screen.getByRole("button", { name: "Add SEMS endpoint device" }));
    await screen.findByText(/SEMS refresh in 4:00|SEMS refresh in 3:59/);
    expect(screen.getByRole("button", { name: "Connect" })).toBeDisabled();
    fireEvent.focus(screen.getByLabelText("Connect is unavailable until the VPN container refreshes its SEMS configuration."));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Connect is unavailable until the VPN container refreshes its SEMS configuration.");
    mocks.endpointDevice = { id: 8, createdAt: new Date().toISOString() };
    view.rerender(<SmartEmsVpnShortcut endpointPhysicalIp="192.168.0.30" endpointName="Test endpoint" vpnContainerName="gateway-1" status="offline" showConnectionDetails />);
    expect(screen.getByText(/SEMS refresh in/)).toBeInTheDocument();

    view.unmount();
    const remount = render(shortcut);
    expect(screen.getByText(/SEMS refresh in/)).toBeInTheDocument();
    mocks.vpnContainerClient = { seenAt: new Date(Date.now() + 1_000).toISOString(), virtualSubnetCidr: 26, endpointDevices: [{ id: 8 }] };
    remount.rerender(<SmartEmsVpnShortcut endpointPhysicalIp="192.168.0.30" endpointName="Test endpoint" vpnContainerName="gateway-1" status="online" showConnectionDetails />);
    expect(screen.queryByText(/SEMS refresh in/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect" })).toBeInTheDocument();
    expect(window.sessionStorage.length).toBe(0);
  });

  it("keeps the expired pending state after remount", () => {
    mocks.endpointDevice = undefined;
    const key = `smartems-vpn-refresh:${JSON.stringify(["gateway-1", "192.168.0.30"])}`;
    window.sessionStorage.setItem(key, String(Date.now() - 301_000));
    const shortcut = <SmartEmsVpnShortcut endpointPhysicalIp="192.168.0.30" vpnContainerName="gateway-1" status="online" showConnectionDetails />;
    const view = render(shortcut);
    expect(screen.getByText("Reload the page to connect")).toBeInTheDocument();
    view.unmount();
    render(shortcut);
    expect(screen.getByText("Reload the page to connect")).toBeInTheDocument();
  });

  it("reports an unavailable refresh time when seenAt is invalid", () => {
    mocks.endpointDevice = undefined;
    mocks.vpnContainerClient = { seenAt: "invalid", virtualSubnetCidr: 26, endpointDevices: [] };
    window.sessionStorage.setItem(`smartems-vpn-refresh:${JSON.stringify(["gateway-1", "192.168.0.30"])}`, String(Date.now()));
    render(<SmartEmsVpnShortcut endpointPhysicalIp="192.168.0.30" vpnContainerName="gateway-1" status="online" showConnectionDetails />);

    expect(screen.getByText("SEMS refresh time unavailable")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect" })).toBeDisabled();
  });

  it("shows the registration countdown for an offline endpoint without saved state", () => {
    mocks.endpointDevice = { id: 8, createdAt: new Date().toISOString() };
    mocks.vpnContainerClient = { seenAt: new Date(Date.now() - 60_000).toISOString(), virtualSubnetCidr: 26, endpointDevices: [] };
    render(<SmartEmsVpnShortcut endpointPhysicalIp="192.168.0.30" vpnContainerName="gateway-1" status="offline" showConnectionDetails />);
    expect(screen.getByText(/SEMS refresh in/)).toBeInTheDocument();
  });

  it("counts down from the container's last seen time", () => {
    vi.useFakeTimers();
    try {
      const now = new Date("2025-01-02T00:03:00.000Z");
      vi.setSystemTime(now);
      mocks.endpointDevice = { id: 8, createdAt: "2025-01-02T00:02:30.000Z" };
      mocks.vpnContainerClient = { seenAt: "2025-01-02T00:00:00.000Z", virtualSubnetCidr: 26, endpointDevices: [] };
      const view = render(<SmartEmsVpnShortcut endpointPhysicalIp="192.168.0.30" vpnContainerName="gateway-1" status="online" showConnectionDetails />);
      expect(screen.getByText("Estimated SEMS refresh in 2:00")).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(10_000));
      expect(screen.getByText("Estimated SEMS refresh in 1:50")).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(110_000));
      expect(screen.getByText("Reload the page to connect")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Connect" })).toBeDisabled();
      view.unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it("refreshes the container periodically while the endpoint awaits SEMS", () => {
    vi.useFakeTimers();
    try {
      mocks.endpointDevice = { id: 8, createdAt: new Date().toISOString() };
      const view = render(<SmartEmsVpnShortcut endpointPhysicalIp="192.168.0.30" vpnContainerName="gateway-1" status="offline" showConnectionDetails />);
      act(() => vi.advanceTimersByTime(30_000));
      expect(mocks.refetch).toHaveBeenCalledTimes(2);
      view.unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the refresh wait and Connect explanation on hover", async () => {
    mocks.endpointDevice = { id: 7, createdAt: "2025-01-02T00:00:00.000Z" };
    mocks.vpnContainerClient = { seenAt: "2025-01-01T00:00:00.000Z", virtualSubnetCidr: 26, endpointDevices: [{ id: 7 }] };
    render(<SmartEmsVpnShortcut endpointPhysicalIp="10.0.0.1" endpointName="Test endpoint" vpnContainerName="gateway-1" status="online" showConnectionDetails />);

    expect(screen.getByText("Waiting for refresh")).toBeInTheDocument();
    expect(screen.getByText("Reload the page to connect")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect" })).toBeDisabled();
    fireEvent.pointerMove(screen.getByLabelText("Connect is unavailable until the VPN container refreshes its SEMS configuration."), { pointerType: "mouse" });
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Connect is unavailable until the VPN container refreshes its SEMS configuration.");
  });

  it("disables Add SEMS endpoint device when the subnet is full", () => {
    mocks.endpointDevice = undefined;
    mocks.vpnContainerClient = {
      seenAt: "2025-01-02T00:00:00.000Z",
      virtualSubnetCidr: 26,
      endpointDevices: new Array(63).fill({ id: 1 }),
    };
    render(<SmartEmsVpnShortcut endpointPhysicalIp="192.168.0.30" endpointName="New endpoint" vpnContainerName="gateway-1" status="online" showConnectionDetails />);

    expect(screen.getByRole("button", { name: "Add SEMS endpoint device" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add SEMS endpoint device" })).toHaveAttribute("title", "SEMS endpoint device limit reached (63/63).");
  });

  it.each([
    [26, 62, true],
    [32, 0, false],
  ])("uses the available endpoint slots for /%i", (cidr, usedSlots, canAdd) => {
    mocks.endpointDevice = undefined;
    mocks.vpnContainerClient = {
      seenAt: "2025-01-02T00:00:00.000Z",
      virtualSubnetCidr: cidr,
      endpointDevices: new Array(usedSlots).fill({ id: 1 }),
    };
    render(<SmartEmsVpnShortcut endpointPhysicalIp="192.168.0.30" vpnContainerName="gateway-1" status="online" showConnectionDetails />);

    expect(screen.getByRole("button", { name: "Add SEMS endpoint device" })).toHaveProperty("disabled", !canAdd);
  });

  it("shows VPN disconnected beside the connect action for an online endpoint", () => {
    render(<SmartEmsVpnShortcut endpointPhysicalIp="10.0.0.1" vpnContainerName="gateway-1" status="online" showConnectionDetails />);

    expect(screen.getByText("Not connected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect" })).toBeInTheDocument();
  });

  it.each([
    [false, true],
    [true, false],
  ])("disables row Connect unless SMART EMS login and user VPN are active", (authenticated, vpnConnected) => {
    mocks.authenticated = authenticated;
    mocks.vpnConnected = vpnConnected;
    render(<SmartEmsVpnShortcut endpointPhysicalIp="10.0.0.1" vpnContainerName="gateway-1" status="online" showConnectionDetails />);

    expect(screen.getByRole("button", { name: "Connect" })).toBeDisabled();
  });

  it("indicates when a connected endpoint has no virtual IP", () => {
    mocks.connection = { id: 12, endpointDevice: { virtualIp: "" } };
    renderShortcut();

    expect(screen.getByText("Unavailable")).toBeInTheDocument();
  });

  it("keeps disconnect available when a connected endpoint goes offline", () => {
    mocks.connection = { id: 12, endpointDevice: { virtualIp: "10.8.0.23" } };
    renderShortcut("offline");
    expect(screen.getByRole("button", { name: "Disconnect from VPN" })).toBeInTheDocument();
  });
});