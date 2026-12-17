import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SmartEMSVpnCard } from "./SmartEmsVPNCard";

const mocks = vi.hoisted(() => ({
  endpointId: undefined as number | undefined,
  connection: undefined as { id: number; endpointDevice: { virtualIp: string } } | undefined,
  connectionLoading: false,
  connectionError: false,
}));

vi.mock("../services/smartems/hooks", () => ({
  useIsUserAuthenticated: () => ({ isAuthenticated: true, isLoading: false }),
  useGetVpnContainerClientBySerialNumber: () => ({ vpnContainerClient: {
    seenAt: "2025-01-02T00:00:00Z",
    endpointDevices: [{ id: 7, physicalIp: "10.0.0.1", virtualIp: "10.8.0.10", createdAt: "2025-01-01T00:00:00Z" }],
  } }),
  useGetVpnContainerClientByName: () => ({ vpnContainerClient: undefined }),
  useGetUserVpnConnectionStatus: () => ({ user: { vpnConnected: true } }),
  useGetConnectionByEndpointDeviceId: (id: number | undefined) => {
    mocks.endpointId = id;
    return { connection: mocks.connection, isLoading: mocks.connectionLoading, isError: mocks.connectionError };
  },
  isWaiting: () => false,
}));
vi.mock("../components/vpn/topology/Topology", () => ({ Topology: () => <div>Topology</div> }));
vi.mock("../components/session/SessionTimer", () => ({ SessionTimer: () => null }));
vi.mock("../components/config/SmartEmsSettingsButton", () => ({ SmartEmsSettingsButton: () => null, SmartEmsSettingsButtonIcon: () => <button>Settings</button> }));
vi.mock("../components/vpn/endpoint_connection/CopyVirtualIp", () => ({ CopyVirtualIp: ({ virtualIp }: { virtualIp?: string }) => <span>Virtual IP: {virtualIp}</span> }));
vi.mock("../components/vpn/endpoint_connection/Diconnect", () => ({ Disconnect: ({ connectionId }: { connectionId: number }) => <button>Disconnect {connectionId}</button> }));
vi.mock("../components/vpn/endpoint_connection/Connect", () => ({ Connect: ({ endpointDeviceId }: { endpointDeviceId: number }) => <button>Connect {endpointDeviceId}</button> }));

describe("Smart EMS endpoint VPN details", () => {
  beforeEach(() => {
    mocks.endpointId = undefined;
    mocks.connection = undefined;
    mocks.connectionLoading = false;
    mocks.connectionError = false;
  });

  it("uses the endpoint in a serial-number container", () => {
    render(<SmartEMSVpnCard edgeGatewayId="gateway" endpoint={{ ip: "10.0.0.1", status: "online" }} />);

    expect(mocks.endpointId).toBe(7);
    expect(screen.getByRole("button", { name: "Connect 7" })).toBeInTheDocument();
  });

  it("shows the connection's virtual IP and disconnect action when the endpoint is offline", () => {
    mocks.connection = { id: 12, endpointDevice: { virtualIp: "10.8.0.23" } };
    render(<SmartEMSVpnCard edgeGatewayId="gateway" endpoint={{ ip: "10.0.0.1", status: "offline" }} />);

    expect(screen.getByText("Virtual IP: 10.8.0.23")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Disconnect 12" }).parentElement).toHaveClass("mt-auto");
  });

  it("can hide the settings icon while keeping it by default in other views", () => {
    const { rerender } = render(<SmartEMSVpnCard edgeGatewayId="gateway" endpoint={{ ip: "10.0.0.1", status: "online" }} />);
    expect(screen.getByRole("button", { name: "Settings" })).toBeInTheDocument();
    rerender(<SmartEMSVpnCard edgeGatewayId="gateway" endpoint={{ ip: "10.0.0.1", status: "online" }} showSettingsIcon={false} />);
    expect(screen.queryByRole("button", { name: "Settings" })).not.toBeInTheDocument();
  });

  it("does not offer connect while connection status is loading or has failed", () => {
    mocks.connectionLoading = true;
    const { rerender } = render(<SmartEMSVpnCard edgeGatewayId="gateway" title="Pump (10.0.0.1)" endpoint={{ ip: "10.0.0.1", status: "online" }} />);
    expect(screen.getByText("Pump (10.0.0.1)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Connect 7" })).not.toBeInTheDocument();

    mocks.connectionLoading = false;
    mocks.connectionError = true;
    rerender(<SmartEMSVpnCard edgeGatewayId="gateway" title="Pump (10.0.0.1)" endpoint={{ ip: "10.0.0.1", status: "online" }} />);
    expect(screen.getByText("Pump (10.0.0.1)")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load VPN connection details");
    expect(screen.queryByRole("button", { name: "Connect 7" })).not.toBeInTheDocument();
  });

  it("keeps the dynamic panel read-only while showing topology and explanatory information", () => {
    mocks.connection = { id: 12, endpointDevice: { virtualIp: "10.8.0.23" } };
    render(<SmartEMSVpnCard edgeGatewayId="gateway" title="Pump" endpoint={{ ip: "10.0.0.1", status: "online" }} showSettingsIcon={false} readOnly />);

    expect(screen.getByText("Topology")).toBeInTheDocument();
    expect(screen.getByText("Your computer")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Connect/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Disconnect/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Settings" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "VPN connection information" })).not.toBeInTheDocument();
  });

  it("does not render a connect action in read-only mode", () => {
    render(<SmartEMSVpnCard edgeGatewayId="gateway" endpoint={{ ip: "10.0.0.1", status: "online" }} showSettingsIcon={false} readOnly />);

    expect(screen.getByText("Topology")).toBeInTheDocument();
    expect(screen.getByText("Your computer")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Connect/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Disconnect/ })).not.toBeInTheDocument();
  });
});