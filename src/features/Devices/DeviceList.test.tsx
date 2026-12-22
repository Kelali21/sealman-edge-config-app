import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DeviceList from "./DeviceList";

const mocks = vi.hoisted(() => ({
  getDeviceManagementPermissions: vi.fn(),
  getPermissions: vi.fn(),
  metadataFields: [] as [string, { label: string; type: string; show_in_list: boolean }][],
  devices: [
    { deviceId: "device-1", iotEdgeRuntime: "Connected", deviceMetadata: {} },
    { deviceId: "device-2", iotEdgeRuntime: "Disconnected", deviceMetadata: {} },
  ],
}));

vi.mock("@/auth", () => ({ useAuth: () => ({ isAuthenticated: true, user: { iss: "test", sub: "user-1" } }) }));
vi.mock("@/api/edgeConfig/edgeConfigApi", () => ({ edgeConfigApi: mocks }));
vi.mock("@/generated/edge-administration/hooks/device_types/useGetDeviceTypes", () => ({
  default: () => ({ data: [], refetch: vi.fn() }),
}));
vi.mock("@/generated/edge-administration/hooks/useGetDevices/useGetDevices", () => ({
  default: () => ({
    isLoading: false,
    isError: false,
    data: mocks.devices,
  }),
}));
vi.mock("@/features/PlatformTypes/useDeviceMetadataFields", () => ({ default: () => ({ fields: mocks.metadataFields }) }));
vi.mock("./DevicesHeader", () => ({ default: () => null, DeviceOnlineFilterStatus: { All: "ALL", Online: "ONLINE", Offline: "OFFLINE" } }));

describe("device list delete permissions", () => {
  beforeEach(() => {
    mocks.getDeviceManagementPermissions.mockReset().mockResolvedValue({ can_create: true, deletable_device_ids: ["device-1"] });
    mocks.getPermissions.mockReset();
    mocks.devices = [
      { deviceId: "device-1", iotEdgeRuntime: "Connected", deviceMetadata: {} },
      { deviceId: "device-2", iotEdgeRuntime: "Disconnected", deviceMetadata: {} },
    ];
    mocks.metadataFields = [];
  });

  it("uses one bulk response to enable only authorized delete buttons", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = render(<QueryClientProvider client={client}><MemoryRouter><DeviceList /></MemoryRouter></QueryClientProvider>);

    await waitFor(() => expect(screen.getByRole("button", { name: "Delete device device-1" })).toBeEnabled());
    expect(screen.getByRole("button", { name: "Add Device" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Delete device device-2" })).toBeDisabled();
    expect(mocks.getDeviceManagementPermissions).toHaveBeenCalledTimes(1);
    expect(mocks.getDeviceManagementPermissions).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(mocks.getPermissions).not.toHaveBeenCalled();

    view.unmount();
    client.clear();
  });

  it("allows creation on an empty device list", async () => {
    mocks.devices = [];
    mocks.getDeviceManagementPermissions.mockResolvedValue({ can_create: true, deletable_device_ids: [] });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = render(<QueryClientProvider client={client}><MemoryRouter><DeviceList /></MemoryRouter></QueryClientProvider>);

    await waitFor(() => expect(screen.getByRole("button", { name: "Add Device" })).toBeEnabled());
    expect(mocks.getDeviceManagementPermissions).toHaveBeenCalledTimes(1);
    expect(mocks.getDeviceManagementPermissions).toHaveBeenCalledWith(expect.any(AbortSignal));

    view.unmount();
    client.clear();
  });

  it("sorts arbitrary metadata columns as well as the standard columns", async () => {
    mocks.metadataFields = [["description", { label: "Description", type: "string", show_in_list: true }]];
    mocks.devices = [
      { deviceId: "device-1", iotEdgeRuntime: "Connected", deviceMetadata: { description: { value: "Zulu" } } },
      { deviceId: "device-2", iotEdgeRuntime: "Disconnected", deviceMetadata: { description: { value: "Alpha" } } },
    ];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><MemoryRouter><DeviceList /></MemoryRouter></QueryClientProvider>);

    const descriptionSort = screen.getByRole("button", { name: "Description" });
    expect(screen.getByRole("button", { name: "Device-ID" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Status" })).toBeInTheDocument();
    await userEvent.click(descriptionSort);

    const rows = screen.getAllByRole("row");
    expect(rows[1]).toHaveTextContent("device-2");
    expect(rows[2]).toHaveTextContent("device-1");
    client.clear();
  });
});