import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GatewayVpnShortcut } from "./GatewayVpnShortcut";

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  disconnect: vi.fn(),
  serial: { id: 7 } as { id: number } | undefined,
  name: undefined as { id: number } | undefined,
  connection: undefined as { id: number; device?: { virtualIp?: string } } | undefined,
  copy: vi.fn(),
  authenticated: true,
  vpnConnected: true,
  locked: false,
  loading: false,
  error: false,
}));

vi.mock("@/features/Devices/Network/smart_ems/services/smartems/hooks", () => ({
  useGetVpnContainerClientBySerialNumber: () => ({ vpnContainerClient: mocks.serial, isLoading: mocks.loading }),
  useGetVpnContainerClientByName: () => ({ vpnContainerClient: mocks.name }),
  useGetConnectionByDeviceId: () => ({ connection: mocks.connection, isError: mocks.error, data: { user: { vpnConnected: mocks.vpnConnected } } }),
  useIsUserAuthenticated: () => ({ isAuthenticated: mocks.authenticated }),
}));
vi.mock("@/features/Devices/Network/smart_ems/hooks/useConnectEdgeDeviceToVpn", () => ({ useConnectEdgeDeviceToVpn: () => ({ connectToVpn: mocks.connect }) }));
vi.mock("@/features/Devices/Network/smart_ems/hooks/useDisconnectFromVpn", () => ({ useDisconnectFromVpn: () => ({ disconnectFromVpn: mocks.disconnect }) }));
vi.mock("@/features/Devices/Network/smart_ems/stores", () => ({ useVPNConnectionLock: () => mocks.locked }));
vi.mock("@/features/Devices/Network/smart_ems/hooks/useClipboardCopy", () => ({ useClipboardCopy: () => ({ copy: mocks.copy }) }));
vi.mock("@/features/authorization/permissions/use-permissions", () => ({ usePermissions: () => ({ hasPermission: true, noPermissionsMessage: undefined }) }));

describe("GatewayVpnShortcut", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.serial = { id: 7 };
    mocks.name = undefined;
    mocks.connection = undefined;
    mocks.authenticated = true;
    mocks.vpnConnected = true;
    mocks.locked = false;
    mocks.loading = false;
    mocks.error = false;
    mocks.copy.mockReset();
  });

  it("connects the resolved gateway and disconnects its active connection", () => {
    const { rerender } = render(<GatewayVpnShortcut deviceId="gateway" />);
    fireEvent.click(screen.getByRole("button", { name: "Connect edge gateway to VPN" }));
    expect(mocks.connect).toHaveBeenCalledWith(7);

    mocks.connection = { id: 12 };
    rerender(<GatewayVpnShortcut deviceId="gateway" />);
    fireEvent.click(screen.getByRole("button", { name: "Disconnect edge gateway from VPN" }));
    expect(mocks.disconnect).toHaveBeenCalledWith(12);
  });

  it("shows connection state, virtual IP, and copy action in the gateway row", () => {
    mocks.connection = { id: 12, device: { virtualIp: "10.8.0.5" } };
    render(<GatewayVpnShortcut deviceId="gateway" />);

    expect(screen.getByText("Connected")).toBeInTheDocument();
    expect(screen.getByText("10.8.0.5")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Copy gateway virtual IP" }));
    expect(mocks.copy).toHaveBeenCalledWith("10.8.0.5", "Virtual IP copied");
    expect(screen.getByRole("button", { name: "Disconnect edge gateway from VPN" })).toBeEnabled();
  });

  it("renders aligned status, virtual-IP, and action cells in table mode", () => {
    mocks.connection = { id: 12, device: { virtualIp: "10.8.0.5" } };
    render(<table><tbody><tr><td>Edge gateway</td><GatewayVpnShortcut deviceId="gateway" tableCells /></tr></tbody></table>);

    const row = screen.getByRole("row");
    expect(within(row).getAllByRole("cell")).toHaveLength(4);
    expect(within(row).getByText("Connected")).toBeInTheDocument();
    expect(within(row).getByText("Connected")).toHaveClass("text-xs", "font-semibold", "text-green-700");
    expect(within(row).getByText("Connected").querySelector("span")).toHaveClass("bg-green-600");
    expect(within(row).getByText("10.8.0.5")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Disconnect edge gateway from VPN" })).toBeEnabled();
    expect(within(row).getByRole("button", { name: "Disconnect edge gateway from VPN" })).toHaveClass("w-40", "justify-center");
  });

  it("uses plain muted text for the disconnected gateway table state", () => {
    render(<table><tbody><tr><td>Edge gateway</td><GatewayVpnShortcut deviceId="gateway" tableCells /></tr></tbody></table>);
    expect(screen.getByText("Not connected")).toHaveClass("text-xs", "font-semibold", "text-muted-foreground");
    expect(screen.getByText("Not connected").tagName).toBe("SPAN");
  });

  it("uses the same unavailable label as endpoint rows in table mode", () => {
    mocks.error = true;
    render(<table><tbody><tr><td>Edge gateway</td><GatewayVpnShortcut deviceId="gateway" tableCells /></tr></tbody></table>);
    expect(screen.getByText("VPN unavailable")).toBeInTheDocument();
    expect(screen.queryByText("VPN status unavailable")).not.toBeInTheDocument();
  });

  it("uses the name lookup when no serial-number container exists", () => {
    mocks.serial = undefined;
    mocks.name = { id: 8 };
    render(<GatewayVpnShortcut deviceId="gateway" />);
    fireEvent.click(screen.getByRole("button", { name: "Connect edge gateway to VPN" }));
    expect(mocks.connect).toHaveBeenCalledWith(8);
  });

  it("disables the action while loading, locked, unauthenticated, or unavailable", () => {
    mocks.loading = true;
    const { rerender } = render(<GatewayVpnShortcut deviceId="gateway" />);
    expect(screen.getByRole("button", { name: "Gateway VPN action pending" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Gateway VPN action pending" })).toHaveTextContent("Please wait");
    mocks.loading = false;
    mocks.locked = true;
    rerender(<GatewayVpnShortcut deviceId="gateway" />);
    expect(screen.getByRole("button", { name: "Gateway VPN action pending" })).toBeDisabled();
    mocks.locked = false;
    mocks.authenticated = false;
    rerender(<GatewayVpnShortcut deviceId="gateway" />);
    expect(screen.getByRole("button", { name: "Gateway VPN action unavailable" })).toBeDisabled();
    mocks.authenticated = true;
    mocks.vpnConnected = false;
    rerender(<GatewayVpnShortcut deviceId="gateway" />);
    expect(screen.getByRole("button", { name: "Gateway VPN action unavailable" })).toBeDisabled();
    mocks.vpnConnected = true;
    mocks.error = true;
    rerender(<GatewayVpnShortcut deviceId="gateway" />);
    expect(screen.getByRole("button", { name: "Gateway VPN action unavailable" })).toBeDisabled();
  });
});