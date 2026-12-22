import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { focusManager, onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import VpnPage from "./VpnPage";
import { queryClient } from "@/config/queryConfig";

const mocks = vi.hoisted(() => ({
  user: "user-a",
  get: vi.fn(),
  endpointTypes: [] as { type_id: string; mapping: Record<string, string> }[],
  smartEmsAuthenticated: true,
  deviceSemsStatus: undefined as string | undefined,
  networkScanEnabled: true as boolean | undefined,
  vpnConnected: false,
  vpnLoading: false,
  vpnError: false,
  certificateLoading: false,
  certificateError: false,
  hasCertificate: true,
  download: vi.fn(),
}));
vi.mock("@/auth", () => ({ useAuth: () => ({ isAuthenticated: true, user: { sub: mocks.user } }) }));
vi.mock("@/generated/edge-administration/api", () => ({ client: { GET: mocks.get } }));
vi.mock("@/generated/edge-administration/hooks/devices/useGetDevice", () => ({ default: () => ({ data: mocks.deviceSemsStatus === undefined ? undefined : { connectionStatus: { sems: mocks.deviceSemsStatus } } }) }));
vi.mock("@/features/PlatformFunctions/platformFunctionsApi", () => ({ useNetworkScanEnabled: () => mocks.networkScanEnabled }));
vi.mock("@/generated/edge-administration/hooks/endpoint_types/useGetEndpointTypes", () => ({ default: () => ({ data: mocks.endpointTypes }) }));
vi.mock("@/features/Devices/Network/smart_ems/services/smartems/hooks", () => ({
  useGetUserVpnConnectionStatus: () => ({ user: { vpnConnected: mocks.vpnConnected }, isLoading: mocks.vpnLoading, isError: mocks.vpnError }),
  useIsUserAuthenticated: () => ({ isAuthenticated: mocks.smartEmsAuthenticated, isLoading: false }),
  useListUserCertificate: () => ({ data: mocks.hasCertificate ? { useableCertificates: [{ certificate: { hasCertificate: true, certificateType: { certificateCategory: "technicianVpn" }, certificateValidTo: "2100-01-01T00:00:00Z" } }] } : { useableCertificates: [] }, isLoading: mocks.certificateLoading, isError: mocks.certificateError }),
  useGetVpnContainerClientBySerialNumber: () => ({ vpnContainerClient: { endpointDevices: [], virtualSubnetCidr: 26 } }),
  useGetVpnContainerClientByName: () => ({ vpnContainerClient: undefined }),
  getVpnEndpointCapacity: (cidr?: number) => cidr ? 2 ** (32 - cidr) - 1 : undefined,
}));
vi.mock("@/features/Devices/Network/smart_ems/layouts/Authorization", () => ({ Authorization: () => <div>Prerequisite 1: SMART EMS Authorization</div> }));
vi.mock("@/features/Devices/Network/smart_ems/components/session/SessionTimer", () => ({ SessionTimer: () => <span data-testid="session-timer">13 min</span> }));
vi.mock("@/features/Devices/Network/smart_ems/components/config/DownloadCertificate", () => ({ DownloadOpenVPNConfiguration: () => <button onClick={mocks.download}>Download OpenVPN configuration</button> }));
vi.mock("./VpnBulkAction", () => ({ VpnBulkAction: ({ deviceId }: { deviceId: string }) => <span>Bulk VPN: {deviceId}</span> }));
vi.mock("./GatewayVpnShortcut", () => ({ GatewayVpnShortcut: ({ deviceId, tableCells }: { deviceId: string; tableCells?: boolean }) => tableCells
  ? <><td>Not connected</td><td>—</td><td><span>Gateway shortcut: {deviceId}</span></td></>
  : <span>Gateway shortcut: {deviceId}</span> }));
vi.mock("@/features/Devices/Network/smart_ems/layouts/VpnShortcut", () => ({
  SmartEmsVpnShortcut: ({ endpointPhysicalIp, vpnContainerName, status, showConnectionDetails, tableCells, networkScanEnabled = true }: { endpointPhysicalIp: string; vpnContainerName: string; status: string; showConnectionDetails: boolean; tableCells?: boolean; networkScanEnabled?: boolean }) => tableCells
    ? <><td><span data-testid={`vpn-shortcut-${endpointPhysicalIp}`} data-row-details={showConnectionDetails}>{`${vpnContainerName}:${status}`}</span></td><td>—</td><td><button aria-label={`Connect ${endpointPhysicalIp}`} disabled={networkScanEnabled && status !== "online"}>Connect</button></td></>
    : <span data-testid={`vpn-shortcut-${endpointPhysicalIp}`} data-row-details={showConnectionDetails}>{`${vpnContainerName}:${status}`}</span>,
}));
describe("VPN endpoint access", () => {
  let client: QueryClient;
  const tree = (deviceId = "device-a") => <QueryClientProvider client={client}><VpnPage deviceId={deviceId} /></QueryClientProvider>;
  const flush = async (ms = 50) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.user = "user-a";
    mocks.endpointTypes = [];
    mocks.smartEmsAuthenticated = true;
    mocks.deviceSemsStatus = undefined;
    mocks.networkScanEnabled = true;
    mocks.vpnConnected = false;
    mocks.vpnLoading = false;
    mocks.vpnError = false;
    mocks.certificateLoading = false;
    mocks.certificateError = false;
    mocks.hasCertificate = true;
    mocks.download.mockReset();
    mocks.get.mockReset().mockResolvedValue({ data: { endpoints: [{ ip: "10.0.0.1", status: "online", source: "configured", endpoint_id: "one" }] } });
    client = new QueryClient({ defaultOptions: queryClient.getDefaultOptions() });
  });
  afterEach(() => { client.clear(); vi.useRealTimers(); });

  it("hides stale endpoints on 403 without hiding gateway controls or retrying automatically", async () => {
    mocks.deviceSemsStatus = "Connected";
    render(tree());
    await flush();
    expect(screen.getByText("10.0.0.1")).toBeInTheDocument();
    expect(screen.getByTestId("vpn-shortcut-10.0.0.1")).toHaveTextContent("device-a:online");
    expect(screen.getByTestId("vpn-shortcut-10.0.0.1")).toHaveAttribute("data-row-details", "true");
    mocks.get.mockRejectedValue(Object.assign(new Error("Denied"), { statusCode: 403 }));
    await act(async () => { await client.invalidateQueries(); });
    await flush();
    expect(screen.getByText("Not permitted")).toBeInTheDocument();
    expect(screen.queryByText("10.0.0.1")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("edge-gateway-row")).getByText("Online")).toBeInTheDocument();
    expect(screen.getByText("Connect computer to SEMS VPN")).toBeVisible();
    expect(screen.getByText("Prerequisite 1: SMART EMS Authorization")).toBeInTheDocument();
    const calls = mocks.get.mock.calls.length;
    await act(async () => {
      focusManager.setFocused(false); focusManager.setFocused(true);
      onlineManager.setOnline(false); onlineManager.setOnline(true);
      await client.invalidateQueries();
    });
    await flush(15000);
    expect(mocks.get).toHaveBeenCalledTimes(calls);
    mocks.get.mockResolvedValue({ data: { endpoints: [] } });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await flush();
    expect(screen.queryByText("Not permitted")).not.toBeInTheDocument();
    expect(screen.getByText("No endpoints with an IP address available.")).toBeInTheDocument();
  });

  it("does not reuse another account/device's cached endpoints", async () => {
    const { rerender } = render(tree());
    await flush();
    mocks.user = "user-b";
    mocks.get.mockImplementation(() => new Promise(() => {}));
    rerender(tree("device-b"));
    await flush();
    expect(screen.queryByText("10.0.0.1")).not.toBeInTheDocument();
    expect(screen.getByText("Connect computer to SEMS VPN")).toBeInTheDocument();
  });

  it("offers the existing configuration download when the computer VPN is disconnected", async () => {
    render(tree());
    await flush();
    expect(screen.getByText("Connect computer to SEMS VPN")).toBeVisible();
    const downloadButton = within(screen.getByTestId("gateway-panel")).getByRole("button", { name: "Download OpenVPN configuration" });
    expect(downloadButton.parentElement).toHaveClass("justify-end");
    fireEvent.click(downloadButton);
    expect(mocks.download).toHaveBeenCalledOnce();
    expect(screen.getByTestId("vpn-shortcut-10.0.0.1")).toHaveAttribute("data-row-details", "true");
    expect(screen.queryByRole("button", { name: /View/ })).not.toBeInTheDocument();
  });

  it("disables the configuration download when there is no valid technician certificate", async () => {
    mocks.hasCertificate = false;
    render(tree());
    await flush();

    const panel = screen.getByTestId("gateway-panel");
    const downloadButton = within(panel).getByRole("button", { name: "Download OpenVPN configuration" });
    expect(downloadButton).toBeDisabled();
    expect(downloadButton.parentElement).toHaveClass("justify-end");
    expect(within(panel).getByText(/valid technician certificate/)).toBeInTheDocument();
  });

  it("disables the configuration download if the certificate check fails", async () => {
    mocks.certificateError = true;
    render(tree());
    await flush();

    const panel = screen.getByTestId("gateway-panel");
    expect(within(panel).getByRole("button", { name: "Download OpenVPN configuration" })).toBeDisabled();
    expect(within(panel).getByText("Could not check the VPN certificate.")).toBeInTheDocument();
  });

  it("shows the user's computer VPN status without a session timer or gateway dependency", async () => {
    const { rerender } = render(tree());
    await flush();
    const panel = screen.getByTestId("gateway-panel");
    expect(within(panel).getByTestId("vpn-prerequisite-diagram").querySelectorAll("svg")).toHaveLength(3);
    expect(within(panel).getByRole("status")).toHaveTextContent("Your computer is not connected to the SEMS VPN. Connect using your OpenVPN client to access the gateway and endpoints. If needed, download and import your configuration first.");
    expect(within(panel).getByRole("button", { name: "Download OpenVPN configuration" })).toBeInTheDocument();
    mocks.vpnConnected = true;
    rerender(tree());
    expect(within(panel).getByRole("status")).toHaveTextContent("Your computer is connected.");
    expect(within(panel).queryByRole("button", { name: "Download OpenVPN configuration" })).not.toBeInTheDocument();
    mocks.vpnError = true;
    rerender(tree());
    expect(within(panel).getByRole("status")).toHaveTextContent("Connection status unavailable.");
    expect(within(panel).queryByRole("button", { name: "Download OpenVPN configuration" })).not.toBeInTheDocument();
    mocks.vpnError = false;
    mocks.vpnLoading = true;
    rerender(tree());
    expect(within(panel).getByRole("status")).toHaveTextContent("Checking connection...");
    mocks.smartEmsAuthenticated = false;
    rerender(tree());
    expect(within(panel).getByRole("status")).toHaveTextContent("Authorize SMART EMS");
    expect(within(panel).queryByText(/gateway|session/i)).not.toBeInTheDocument();
  });

  it("places the bulk control in the endpoint section, separate from the gateway", async () => {
    render(tree());
    await flush();
    const gateway = screen.getByTestId("edge-gateway-row");
    const endpoints = screen.getByRole("region", { name: "Endpoints" });
    expect(within(gateway).getByText("Gateway shortcut: device-a")).toBeInTheDocument();
    expect(within(gateway).queryByText("Bulk VPN: device-a")).not.toBeInTheDocument();
    expect(within(endpoints).getByText("Bulk VPN: device-a")).toBeInTheDocument();
    expect(screen.getByTestId("vpn-bulk-action-alignment")).toHaveClass("mr-3");
    expect(within(endpoints).getByText("10.0.0.1")).toBeInTheDocument();
  });

  it("renders the gateway and endpoints in separate titled tables", async () => {
    render(tree());
    await flush();

    const device = screen.getByRole("region", { name: "Device" });
    const endpoints = screen.getByRole("region", { name: "Endpoints" });
    expect(within(device).getByRole("table")).toBeInTheDocument();
    expect(within(device).getByRole("columnheader", { name: "Device" })).toBeInTheDocument();
    expect(within(device).getByRole("columnheader", { name: "Online status" })).toBeInTheDocument();
    expect(within(device).getByTestId("edge-gateway-row")).toBeInTheDocument();
    expect(within(device).queryByTestId("vpn-shortcut-10.0.0.1")).not.toBeInTheDocument();
    expect(within(endpoints).getByRole("table")).toBeInTheDocument();
    expect(within(endpoints).getByRole("columnheader", { name: "Endpoints" })).toBeInTheDocument();
    expect(within(endpoints).getByRole("columnheader", { name: "Online status" })).toBeInTheDocument();
    expect(within(endpoints).getByTestId("vpn-shortcut-10.0.0.1")).toBeInTheDocument();
    const tables = screen.getAllByRole("table");
    expect(tables).toHaveLength(2);
    expect(tables[0]).toHaveClass("table-fixed");
    expect(tables[1]).toHaveClass("table-fixed");
    const widths = (table: HTMLElement) => Array.from(table.querySelectorAll("col"), (column) => (column as HTMLTableColElement).style.width);
    expect(widths(tables[0])).toEqual(["32%", "12%", "18%", "21%", "17%"]);
    expect(widths(tables[1])).toEqual(widths(tables[0]));
  });

  it("shows endpoint slot usage from the VPN container CIDR", async () => {
    render(tree());
    await flush();
    expect(screen.getByText("0 of 63 SEMS endpoint device slots used")).toBeInTheDocument();
  });

  it("hides online-status columns when Network Scan is disabled but keeps offline Connect available", async () => {
    mocks.networkScanEnabled = false;
    mocks.vpnConnected = true;
    mocks.get.mockResolvedValue({ data: { endpoints: [
      { ip: "10.0.0.1", status: "offline", source: "configured", endpoint_id: "one" },
    ] } });
    render(tree());
    await flush();

    const tables = screen.getAllByRole("table");
    expect(tables).toHaveLength(2);
    for (const table of tables) {
      expect(within(table).queryByRole("columnheader", { name: "Online status" })).not.toBeInTheDocument();
    }
    expect(within(screen.getByTestId("edge-gateway-row")).getAllByRole("cell")).toHaveLength(4);
    expect(within(screen.getAllByRole("row").find((row) => row.textContent?.includes("device-a:offline"))!).getByRole("button", { name: "Connect 10.0.0.1" })).toBeEnabled();
  });

  it.each([
    { sems: "Connected", scannedStatus: "offline", expected: "Online" },
    { sems: "Disconnected", scannedStatus: "online", expected: "Offline" },
    { sems: "Unknown", scannedStatus: "online", expected: "Unknown" },
    { sems: undefined, scannedStatus: "online", expected: "Unknown" },
  ])("uses SEMS status $sems for the Device table", async ({ sems, scannedStatus, expected }) => {
    mocks.deviceSemsStatus = sems;
    mocks.get.mockResolvedValue({ data: { endpoints: [
      { ip: "192.168.0.185", type_label: "Edge Gateway", status: scannedStatus, source: "configured", endpoint_id: "edge-gateway" },
    ] } });
    render(tree());
    await flush();

    const gateway = screen.getByTestId("edge-gateway-row");
    expect(within(gateway).getByText(expected)).toBeInTheDocument();
  });

  it("shows text-only Online/Offline labels in the online-status column", async () => {
    mocks.get.mockResolvedValue({ data: { endpoints: [
      { ip: "10.0.0.1", status: "online", source: "configured", endpoint_id: "one" },
      { ip: "10.0.0.2", status: "offline", source: "configured", endpoint_id: "two" },
      { ip: "10.0.0.3", status: "unknown", source: "configured", endpoint_id: "three" },
    ] } });
    render(tree());
    await flush();
    const endpoints = screen.getByRole("region", { name: "Endpoints" });
    expect(within(endpoints).getByText("Online")).toBeInTheDocument();
    expect(within(endpoints).getByText("Offline")).toBeInTheDocument();
    expect(within(endpoints).getByText("Unknown")).toBeInTheDocument();
    expect(within(endpoints).queryByRole("button", { name: "Connection status: Online" })).not.toBeInTheDocument();
    expect(within(endpoints).queryByRole("button", { name: "Connection status: Offline" })).not.toBeInTheDocument();
    expect(within(endpoints).queryByRole("button", { name: "Connection status: Unknown" })).not.toBeInTheDocument();
    const onlineRow = within(endpoints).getByText("Online").closest("tr");
    const onlineCells = within(onlineRow!).getAllByRole("cell");
    expect(onlineCells).toHaveLength(5);
    expect(onlineCells[0]).toHaveTextContent("Unidentified");
    expect(onlineCells[1]).toHaveTextContent("Online");
  });

  it.each([
    { name: undefined, expected: "Pump" },
    { name: "Boiler", expected: "Boiler" },
    { name: "10.0.0.1", expected: "10.0.0.1" },
  ])("shows the IP once in the endpoint row for name $name", async ({ name, expected }) => {
    mocks.endpointTypes = [{ type_id: "pump", mapping: { label: "name" } }];
    mocks.get.mockResolvedValue({ data: { endpoints: [{
      ip: "10.0.0.1", type_id: "pump", type_label: "Pump", status: "online", source: "configured", endpoint_id: "one",
      endpoint_data: name ? { label: { value: name } } : {},
    }] } });
    render(tree());
    await flush();
    const endpoints = screen.getByRole("region", { name: "Endpoints" });
    const row = within(endpoints).getAllByRole("row").find((candidate) => candidate.textContent?.includes(expected));
    expect(row).toBeDefined();
    expect(row?.textContent?.match(/10\.0\.0\.1/g)).toHaveLength(1);
    expect(within(row!).getByText(expected)).toBeInTheDocument();
    expect(within(row!).getByTestId("vpn-shortcut-10.0.0.1")).toHaveAttribute("data-row-details", "true");
  });

  it("shows endpoint rows and reflects refreshed scan status", async () => {
    mocks.get.mockResolvedValue({ data: { endpoints: [
      { ip: "10.0.0.1", status: "online", source: "configured", endpoint_id: "one" },
      { ip: "10.0.0.2", status: "offline", source: "configured", endpoint_id: "two" },
    ] } });
    render(tree());
    await flush();
    expect(screen.getByTestId("vpn-shortcut-10.0.0.2")).toHaveTextContent("device-a:offline");
    expect(screen.getByTestId("vpn-shortcut-10.0.0.1")).toHaveTextContent("device-a:online");

    mocks.get.mockResolvedValue({ data: { endpoints: [
      { ip: "10.0.0.1", status: "offline", source: "configured", endpoint_id: "one" },
    ] } });
    await act(async () => { await client.invalidateQueries(); });
    await flush();
    expect(screen.getByTestId("vpn-shortcut-10.0.0.1")).toHaveTextContent("device-a:offline");
  });

  it.each([
    { authenticated: false, vpnConnected: false },
    { authenticated: true, vpnConnected: false },
    { authenticated: true, vpnConnected: true },
  ])("keeps prerequisites above the VPN table (authenticated=$authenticated, vpnConnected=$vpnConnected)", async ({ authenticated, vpnConnected }) => {
    mocks.smartEmsAuthenticated = authenticated;
    mocks.vpnConnected = vpnConnected;
    render(tree());
    await flush();
    const prerequisites = screen.getByRole("region", { name: "Prerequisites" });
    const vpn = screen.getByTestId("vpn-section");
    expect(prerequisites.compareDocumentPosition(vpn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("groups authorization and computer VPN prerequisites side by side responsively", async () => {
    render(tree());
    await flush();
    const authorization = screen.getByTestId("authorization-panel");
    const gateway = screen.getByTestId("gateway-panel");
    expect(authorization.parentElement).toHaveClass("grid-cols-1", "sm:grid-cols-2");
    expect(gateway.parentElement).toBe(authorization.parentElement);
    expect(screen.getByTestId("vpn-section")).not.toHaveClass("col-span-2");
  });

  it("places the session timer at the top-right of prerequisite 1", async () => {
    render(tree());
    await flush();

    const header = screen.getByTestId("prerequisite-one-header");
    const timer = screen.getByTestId("prerequisite-one-session-timer");
    expect(header).toHaveClass("justify-between");
    expect(header).toContainElement(timer);
    expect(timer).toContainElement(screen.getByTestId("session-timer"));
    expect(within(timer).getByText("Session")).toBeInTheDocument();
    expect(within(screen.getByTestId("authorization-panel")).getByTestId("session-timer")).toBeInTheDocument();
  });
});
