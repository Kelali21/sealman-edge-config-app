import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DeviceConfig from "./DeviceConfig";
import SecurityInformation from "../DeviceInfo/Security/SecurityInformation";
import { isDevicePasswordEnabled } from "@/config/devicePassword";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { change, makeState } from "./state/__tests__/fixtures";

vi.mock("@/api/edgeConfig/edgeConfigApi", () => ({
  edgeConfigApi: { getDeviceConfigState: vi.fn().mockImplementation(async () => makeState()) },
}));
vi.mock("@/generated/edge-administration/hooks/devices/useGetDevice", () => ({ default: () => ({ data: undefined }) }));

vi.mock("./DeviceIpSetup", () => ({ default: () => <div>Network interfaces</div> }));
vi.mock("./DeviceCellularConfig", () => ({ Cellular: () => null }));
vi.mock("./ActivateConfigButton", () => ({ ActivateConfigButton: () => null }));
it("hides Security navigation and blocks its direct route with the actual opt-in environment flag disabled", () => {
  expect(isDevicePasswordEnabled()).toBe(false);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["deviceConfigState", "eg-1"], makeState());
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/devices/eg-1/device-config/security"]}>
        <Routes><Route path="/devices/:deviceId/device-config/*" element={<DeviceConfig />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(screen.queryByRole("link", { name: "Security" })).not.toBeInTheDocument();
  expect(screen.queryByText("Device Security")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Network Interfaces" })).toBeInTheDocument();
});

it("does not mount password querying on a direct Security render with the actual flag disabled", () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("No network allowed in this test."));
  try {
    render(
      <MemoryRouter initialEntries={["/devices/eg-1/device-config/security"]}>
        <Routes><Route path="/devices/:deviceId/device-config/security" element={<SecurityInformation />} /></Routes>
      </MemoryRouter>,
    );
    expect(screen.queryByText("Device Security")).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    fetch.mockRestore();
  }
});

it("marks Network Interfaces when only cellular has saved unapplied changes", () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["deviceConfigState", "eg-1"], makeState("unapplied_changes", {}, {
    cellular: [change({ path: "interface.apn", change: "modified", field: "apn" })],
  }));
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/devices/eg-1/device-config/security"]}>
        <Routes><Route path="/devices/:deviceId/device-config/*" element={<DeviceConfig />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(screen.getByRole("link", { name: /Network Interfaces/ })).toContainElement(screen.getByTestId("tab-changes-lan"));
});
