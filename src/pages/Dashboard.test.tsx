import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import Dashboard, { ConnectionStatusMini } from "./Dashboard";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  useQuery: vi.fn<() => {
    isError: boolean;
    error?: Error;
    data?: { iotEdgeRuntime: string; iotHub: string; sems: string; vpn: string };
  }>(() => ({ isError: true, error: new Error("sensitive backend details") })),
  matchesByDevice: new Map(),
  devices: [{
    deviceId: "device-1", iotEdgeRuntime: "Disconnected",
    deviceMetadata: { geoLocation: { value: "51, 6" }, description: { value: "long-description" } },
  }],
}));
vi.mock("react-router", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: mocks.useQuery,
}));
vi.mock("react-leaflet", () => ({
  MapContainer: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  TileLayer: () => null,
  Marker: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  Popup: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  Tooltip: ({ children }: React.PropsWithChildren) => <div role="tooltip">{children}</div>,
}));
vi.mock("@/generated/edge-administration/hooks/useGetDevices/useGetDevices", () => ({
  default: () => ({
    data: mocks.devices,
  }),
}));
vi.mock("../features/Devices/DeviceSearch/useDeviceSearch", () => ({
  default: () => ({ active: false, matchesByDevice: mocks.matchesByDevice }),
}));
vi.mock("../features/Devices/deviceStore", () => ({
  default: { use: { clearSearchFilters: () => vi.fn(), setGlobalFilter: () => vi.fn() } },
}));
vi.mock("../features/Devices/DevicesToolbar", () => ({ default: () => null }));
vi.mock("../features/Devices/DevicesByCountry", () => ({ default: () => null }));
vi.mock("../features/Devices/FilterDetails", () => ({ default: () => null }));

describe("dashboard device popup", () => {
  it("shows a concise status error and an action without a hover tooltip", async () => {
    render(<Dashboard />);
    expect(await screen.findByText("Could not retrieve connection status.")).toBeInTheDocument();
    expect(screen.queryByText(/sensitive backend details/)).not.toBeInTheDocument();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    expect(screen.getByText("long-description").parentElement).toHaveClass("[overflow-wrap:anywhere]");
    await userEvent.click(screen.getByRole("button", { name: "Open device" }));
    expect(mocks.navigate).toHaveBeenCalledWith("/devices/device-1");
  });

  it("displays connection chips with spacing and their status colors", () => {
    mocks.useQuery.mockReturnValueOnce({
      isError: false,
      data: { iotEdgeRuntime: "Connected", iotHub: "Disconnected", sems: "Connected", vpn: "Disconnected" },
    });
    render(<ConnectionStatusMini deviceId="device-1" />);
    const runtime = screen.getByText("Runtime");
    expect(runtime.parentElement).toHaveClass("flex", "flex-wrap", "gap-1.5");
    expect(runtime).toHaveClass("bg-green-50");
    expect(screen.getByText("IoTHub")).toHaveClass("bg-red-50");
    expect(screen.getByText("SmartEMS")).toBeInTheDocument();
    expect(screen.getByText("VPN")).toBeInTheDocument();
  });
});
