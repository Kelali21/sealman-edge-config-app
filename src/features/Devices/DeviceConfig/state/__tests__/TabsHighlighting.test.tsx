import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DeviceConfigState } from "@/api/edgeConfig/deviceConfigState";
import DeviceIpSetup from "../../DeviceIpSetup";
import NetworkInterfaceTabs from "../../NetworkInterfaceTabs";
import DeviceNtpConfig from "../../NtpConfig/DeviceNtpConfig";
import { Cellular } from "../../DeviceCellularConfig";
import { ActivateConfigButton } from "../../ActivateConfigButton";
import PortForwardingConfig from "../../PortForwardingConfig/PortForwardingConfig";
import PortForwardingConfigProvider from "../../PortForwardingConfig/provider";
import { usePortForwardingConfig } from "../../PortForwardingConfig/useContext";
import DeviceNatConfigRulesProvider from "../../NatConfig/provider";
import NatRules from "../../NatConfig/NatRules";
import { DeviceConfigStateProvider } from "../DeviceConfigStateProvider";
import DeviceConfigStatusPanel, { DeviceConfigStateGate } from "../DeviceConfigStatusPanel";
import { change, makeState } from "./fixtures";

const api = vi.hoisted(() => ({
  getDeviceConfigState: vi.fn(), getDeviceCmdStatus: vi.fn(),
  putDeviceConfigDesiredPortForwarding: vi.fn(), putDeviceConfigDesiredCellular: vi.fn(), putDeviceConfigDesiredNtp: vi.fn(),
  postDeviceConfigActivate: vi.fn(),
}));
vi.mock("@/api/edgeConfig/edgeConfigApi", () => ({ edgeConfigApi: api, edgeConfigApiInstance: {} }));
vi.mock("@/generated/edge-administration/hooks/devices/useGetDevice", () => ({ default: () => ({ data: undefined }) }));
vi.mock("@/generated/edge-administration/hooks/useGetSmartEmsStatus", () => ({ default: () => ({ data: { deviceFirmwareVersion: "2.0.0" }, isLoading: false }) }));
vi.mock("@/features/authorization/permissions/use-permissions", () => ({ usePermissions: () => ({ hasPermission: true }) }));
vi.mock("react-toastify", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

function mount(state: DeviceConfigState | Error, children: ReactNode) {
  if (state instanceof Error) api.getDeviceConfigState.mockRejectedValue(state);
  else api.getDeviceConfigState.mockResolvedValue(state);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/devices/dev-1"]}>
        <Routes>
          <Route
            path="/devices/:deviceId"
            element={
              <DeviceConfigStateProvider deviceId="dev-1">
                <DeviceConfigStateGate>{children}</DeviceConfigStateGate>
              </DeviceConfigStateProvider>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const YELLOW = "bg-yellow-50";

describe("Device config tabs on server state", () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.getDeviceCmdStatus.mockResolvedValue({ moduleStatus: "Connected" });
  });

  describe("state gate", () => {
    it("shows a loading state, then the tab", async () => {
      mount(makeState("up_to_date"), <p>the tab</p>);
      expect(screen.getByText("Loading device configuration...")).toBeInTheDocument();
      expect(await screen.findByText("the tab")).toBeInTheDocument();
    });

    it("shows the backend message with a retry when the first load fails, and recovers on retry", async () => {
      mount(Object.assign(new Error("x"), { isAxiosError: true, response: { status: 400, data: { message: "Unsupported device template" } } }), <p>the tab</p>);
      expect(await screen.findByText("Unsupported device template")).toBeInTheDocument();
      expect(screen.queryByText("the tab")).not.toBeInTheDocument();

      api.getDeviceConfigState.mockResolvedValue(makeState("up_to_date"));
      await userEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(await screen.findByText("the tab")).toBeInTheDocument();
    });
  });

  describe("port forwarding", () => {
    const state = () =>
      makeState(
        "unapplied_changes",
        {},
        {
          port_forwarding: [
            change({ path: "rules.0.srcPort", change: "modified", field: "srcPort", row_index: 0, row_key: "web", old: 80, new: 81 }),
            change({ path: "rules.1", change: "added", row_index: 1, row_key: "ssh" }),
            change({ path: "rules.2", change: "removed", row_key: "gone", old: { name: "gone" } }),
          ],
        },
      );

    const withRules = (s: DeviceConfigState) => {
      s.sections.port_forwarding.desired = {
        rules: [
          { name: "web", interface: "lan1", protocol: "tcp", srcPort: 81, destAddr: "192.168.1.10", destPort: 8080 },
          { name: "ssh", interface: "lan2", protocol: "tcp", srcPort: 22, destAddr: "192.168.1.11", destPort: 22 },
        ],
      };
      return s;
    };

    it("marks the modified input, the whole added row, and notes removed rules", async () => {
      mount(withRules(state()), (
        <PortForwardingConfigProvider>
          <PortForwardingConfig />
        </PortForwardingConfigProvider>
      ));
      const srcPort = await screen.findByLabelText("Source Port", { selector: "#pf-srcPort-0" });
      expect(srcPort.className).toContain(YELLOW);
      expect(srcPort).toHaveAttribute("title", "Currently on device: 80");
      expect(document.querySelector("#pf-destPort-0")!.className).not.toContain(YELLOW);
      expect(document.querySelector("#pf-name-1")!.closest("[data-changed]")).not.toBeNull();
      expect(document.querySelector("#pf-name-0")!.closest("[data-changed]")).toBeNull();
      expect(screen.getByText("1 rule removed (not applied yet)")).toBeInTheDocument();
    });

    it("marks from server data only: typing an unsaved edit uses the distinct dirty style, not yellow", async () => {
      mount(makeState("up_to_date"), (
        <PortForwardingConfigProvider>
          <PortForwardingConfig />
        </PortForwardingConfigProvider>
      ));
      const destPort = await screen.findByLabelText("Destination Port");
      await userEvent.type(destPort, "1");
      expect(destPort.className).toContain("border-dashed");
      expect(destPort.className).not.toContain(YELLOW);
    });

    it("shows a rejected save (400) on the tab and keeps the edit", async () => {
      api.putDeviceConfigDesiredPortForwarding.mockRejectedValue(
        Object.assign(new Error("x"), { isAxiosError: true, response: { status: 400, data: { message: "Duplicate srcPort", errors: [{ location: "rules.0", message: "interface+srcPort must be unique" }] } } }),
      );
      mount(makeState("up_to_date"), (
        <PortForwardingConfigProvider>
          <PortForwardingConfig footer={<SaveButton />} />
        </PortForwardingConfigProvider>
      ));
      const destPort = await screen.findByLabelText("Destination Port");
      await userEvent.type(destPort, "1");
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
      expect(await screen.findByText(/Duplicate srcPort/)).toBeInTheDocument();
      expect(screen.getByText("rules.0: interface+srcPort must be unique")).toBeInTheDocument();
      await waitFor(() => expect(screen.getByLabelText("Destination Port")).toHaveValue(80801));
    });
  });

  describe("NAT", () => {
    it("marks the changed input and notes removed rules", async () => {
      const state = makeState("unapplied_changes", {}, {
        nat: [
          change({ path: "nat_rules.0.extIp", change: "modified", field: "extIp", row_index: 0, row_key: "n1", old: "1.1.1.1", new: "1.1.1.2" }),
          change({ path: "nat_rules.1", change: "removed", row_key: "n2" }),
          change({ path: "nat_rules.2", change: "removed", row_key: "n3" }),
        ],
      });
      state.sections.nat.desired = { nat_enabled: true, nat_rules: [{ name: "n1", extIp: "1.1.1.2", intIp: "10.0.0.5", fromInterface: "lan2", toInterface: "lan3", mode: "both" }] };
      mount(state, (
        <DeviceNatConfigRulesProvider deviceId="dev-1">
          <NatRules />
        </DeviceNatConfigRulesProvider>
      ));
      expect((await screen.findByLabelText("External IP")).className).toContain(YELLOW);
      expect(screen.getByLabelText("Internal IP").className).not.toContain(YELLOW);
      expect(screen.getByText("2 rules removed (not applied yet)")).toBeInTheDocument();
    });
  });

  describe("LAN", () => {
    it("marks the changed interface input, and the whole card when DHCP/static switched", async () => {
      const state = makeState("unapplied_changes", {}, {
        lan: [
          change({ path: "lan2.ip", change: "modified", field: "ip", old: "10.0.0.1", new: "10.0.0.2" }),
          change({ path: "lan3.dhcp", change: "modified", old: false, new: true }),
        ],
      });

      mount(state, <DeviceIpSetup />);
      const ip = await screen.findByLabelText(/IP address/, { selector: "#lan2-ip" });
      expect(ip.className).toContain(YELLOW);
      expect(ip).toHaveAttribute("title", "Currently on device: 10.0.0.1");
      expect(screen.getByRole("radiogroup", { name: "LAN3 IP configuration" }).closest("[data-changed]")).not.toBeNull();
      expect(screen.getByRole("radiogroup", { name: "LAN2 IP configuration" }).closest("[data-changed]")).toBeNull();
    });
  });

  describe("LAN interfaces", () => {
    it("offers a tab for every LAN interface of the device", async () => {
      mount(makeState(), <NetworkInterfaceTabs />);
      for (const name of [/LAN1/, /LAN2/, /LAN3/]) expect(await screen.findByRole("tab", { name })).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: /LAN1/ })).toHaveAttribute("aria-selected", "true");
    });

    it("has no LAN3 on a device which only has lan1 and lan2 (EG800)", async () => {
      mount(makeState("up_to_date", { lan_interfaces: ["lan1", "lan2"] }), <NetworkInterfaceTabs />);
      expect(await screen.findByRole("tab", { name: /LAN1/ })).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: /LAN2/ })).toBeInTheDocument();
      expect(screen.queryByRole("tab", { name: /LAN3/ })).not.toBeInTheDocument();
    });

    it("marks the tab of the interface with unapplied changes", async () => {
      const state = makeState("unapplied_changes", {}, {
        lan: [change({ path: "lan1.ip", change: "modified", field: "ip", old: "192.168.2.1", new: "10.1.1.1" })],
      });
      mount(state, <NetworkInterfaceTabs />);
      const lan1 = await screen.findByRole("tab", { name: /LAN1/ });
      expect(lan1.querySelector("[role='img']")).not.toBeNull();
      expect(screen.getByRole("tab", { name: /LAN2/ }).querySelector("[role='img']")).toBeNull();
    });
  });

  describe("NTP", () => {
    it("marks the changed input and shows the value on the device", async () => {
      const state = makeState("unapplied_changes", {}, {
        ntp: [change({ path: "ntp_server", change: "modified", field: "ntp_server", old: "", new: "ntp.example.com" })],
      });
      state.sections.ntp.desired = { ntp_server: "ntp.example.com", fallback_servers: "0.de.pool.ntp.org 1.de.pool.ntp.org" };
      mount(state, <DeviceNtpConfig />);
      const server = await screen.findByLabelText("NTP server");
      expect(server).toHaveValue("ntp.example.com");
      expect(server.className).toContain(YELLOW);
      expect(server).toHaveAttribute("title", "Currently on device: (empty)");
      expect(screen.getByLabelText("Fallback servers").className).not.toContain(YELLOW);
    });

    it("stores the edited servers as the desired config", async () => {
      const saved = makeState();
      saved.sections.ntp.desired.ntp_server = "ntp.example.com";
      api.putDeviceConfigDesiredNtp.mockResolvedValue({ ...saved, saved_section: "ntp" });
      mount(makeState(), <DeviceNtpConfig />);
      const server = await screen.findByLabelText("NTP server");
      await userEvent.type(server, "ntp.example.com");
      expect(server.className).toContain("border-dashed");
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(api.putDeviceConfigDesiredNtp).toHaveBeenCalledWith("dev-1", {
        ntp_server: "ntp.example.com",
        fallback_servers: "0.de.pool.ntp.org 1.de.pool.ntp.org",
      }));
    });

    it("shows a rejected save", async () => {
      api.putDeviceConfigDesiredNtp.mockRejectedValue(
        Object.assign(new Error("x"), { isAxiosError: true, response: { status: 400, data: { message: "Validation failed", errors: [{ location: "ntp_server", message: "ntp_server must be a host name or an IPv4 address" }] } } }),
      );
      mount(makeState(), <DeviceNtpConfig />);
      await userEvent.type(await screen.findByLabelText("NTP server"), "ntp.example.com");
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
      expect(await screen.findByText(/Validation failed/)).toBeInTheDocument();
      expect(screen.getByLabelText("NTP server")).toHaveValue("ntp.example.com");
    });

    it("shows the fallback servers one per line and saves them space separated", async () => {
      api.putDeviceConfigDesiredNtp.mockResolvedValue({ ...makeState(), saved_section: "ntp" });
      mount(makeState(), <DeviceNtpConfig />);
      const fallback = await screen.findByLabelText("Fallback servers");
      expect(fallback).toHaveValue("0.de.pool.ntp.org\n1.de.pool.ntp.org");

      await userEvent.clear(fallback);
      await userEvent.type(fallback, "a.example.com{enter}b.example.com{enter}");
      expect(fallback).toHaveValue("a.example.com\nb.example.com\n");
      await userEvent.click(screen.getByRole("button", { name: "Save" }));

      await waitFor(() => expect(api.putDeviceConfigDesiredNtp).toHaveBeenCalledWith("dev-1", { ntp_server: "", fallback_servers: "a.example.com b.example.com" }));
    });

    it("does not accept spaces", async () => {
      mount(makeState(), <DeviceNtpConfig />);
      const server = await screen.findByLabelText("NTP server");
      await userEvent.type(server, "ntp .example. com");
      expect(server).toHaveValue("ntp.example.com");

      const fallback = screen.getByLabelText("Fallback servers");
      await userEvent.clear(fallback);
      await userEvent.type(fallback, "a .example.com b");
      expect(fallback).toHaveValue("a.example.comb");
    });

    it("allows at most 4 fallback servers and blocks saving otherwise", async () => {
      mount(makeState(), <DeviceNtpConfig />);
      const fallback = await screen.findByLabelText("Fallback servers");
      await userEvent.clear(fallback);
      await userEvent.type(fallback, "a.example.com{enter}b.example.com{enter}c.example.com{enter}d.example.com{enter}e.example.com");

      expect(screen.getByText("At most 4 fallback servers are supported.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

      await userEvent.type(fallback, "{backspace}".repeat(14));
      expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    });

    it("blocks saving a value which is no host name", async () => {
      mount(makeState(), <DeviceNtpConfig />);
      await userEvent.type(await screen.findByLabelText("NTP server"), "bad_host");

      expect(screen.getByText("Enter a host name or an IPv4 address.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    });
  });

  describe("cellular", () => {
    it("requires another Activate click to include newer saved settings in a waiting activation", async () => {
      const waiting = makeState("applying");
      waiting.sections.cellular.desired.cellular = true;
      waiting.apply = {
        ...waiting.apply, status: "applying", phase: "waiting", next_poll_at: "2099-01-01T00:00:00Z",
      };
      const saved = structuredClone(waiting);
      saved.sections.cellular.desired.interface.apn = "new-apn";
      saved.sections.cellular.changed = true;
      saved.sections.cellular.changes = [change({ path: "interface.apn", field: "apn", change: "modified" })];
      saved.apply.has_newer_changes = true;
      api.putDeviceConfigDesiredCellular.mockResolvedValue({ ...saved, saved_section: "cellular" });
      const replacement = structuredClone(saved);
      replacement.apply.has_newer_changes = false;
      api.postDeviceConfigActivate.mockResolvedValue({
        ...replacement, replaced_waiting: true, apply_now_triggered: false, apply_now_error: null,
      });
      mount(waiting, <><ActivateConfigButton /><DeviceConfigStatusPanel /><Cellular /></>);
      const apn = await screen.findByLabelText("APN");
      const activate = screen.getByRole("button", { name: /Activate Config/ });
      expect(activate).toBeDisabled();
      await userEvent.type(apn, "new-apn");
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(activate).toBeEnabled());
      expect(api.postDeviceConfigActivate).not.toHaveBeenCalled();
      expect(screen.getByText(/Newer saved changes are not included yet/)).toBeInTheDocument();
      await userEvent.click(activate);
      await waitFor(() => expect(api.postDeviceConfigActivate).toHaveBeenCalledWith("dev-1", { applyNow: true }));
      await waitFor(() => expect(screen.queryByText(/Newer saved changes are not included yet/)).not.toBeInTheDocument());
      expect(activate).toBeDisabled();
      expect(apn).toHaveValue("new-apn");
    });

    it("marks saved unapplied fields and keeps unsaved edits distinct until saving", async () => {
      const state = makeState("unapplied_changes", {}, {
        cellular: [change({ path: "interface.apn", change: "modified", field: "apn", old: "old-apn", new: "new-apn" })],
      });
      state.sections.cellular.desired.cellular = true;
      state.sections.cellular.desired.interface.apn = "new-apn";
      const saved = structuredClone(state);
      saved.sections.cellular.desired.interface.username = "user";
      saved.sections.cellular.changes.push(change({ path: "interface.username", field: "username", change: "modified" }));
      api.putDeviceConfigDesiredCellular.mockResolvedValue({ ...saved, saved_section: "cellular" });
      mount(state, <Cellular />);
      const apn = await screen.findByLabelText("APN");
      expect(apn).toHaveValue("new-apn");
      expect(apn.className).toContain(YELLOW);
      expect(apn.closest("[data-changed]")).not.toBeNull();
      const username = screen.getByLabelText("Username");
      await userEvent.type(username, "user");
      expect(username.className).toContain("border-dashed");
      expect(username.className).not.toContain(YELLOW);
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(api.putDeviceConfigDesiredCellular).toHaveBeenCalledWith("dev-1", saved.sections.cellular.desired.interface));
      await waitFor(() => expect(username.className).toContain(YELLOW));
      expect(username.className).not.toContain("border-dashed");
    });

    it("does not offer a cellular form when the device has no modem", async () => {
      mount(makeState(), <Cellular />);
      expect(await screen.findByText("This device has no cellular interface.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    });
  });
});

function SaveButton() {
  const { save } = usePortForwardingConfig();
  return <button onClick={save}>Save</button>;
}
