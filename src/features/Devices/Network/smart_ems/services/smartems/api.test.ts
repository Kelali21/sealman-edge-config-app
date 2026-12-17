import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  closeVpnConnectionById,
  openVpnConnectionByDeviceId,
  openVpnConnectionByEndpointId,
} from "./api";

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("./client", () => ({ client: { get: mocks.get } }));

describe("SMART EMS VPN connection API", () => {
  beforeEach(() => {
    mocks.get.mockReset();
  });

  it.each([
    ["opens a gateway connection", () => openVpnConnectionByDeviceId(7)],
    ["opens an endpoint connection", () => openVpnConnectionByEndpointId(7)],
    ["closes a connection", () => closeVpnConnectionById(7)],
  ])("rejects when it fails to %s", async (_label, request) => {
    mocks.get.mockResolvedValue({ status: 503 });

    await expect(request()).rejects.toThrow("failed with status 503");
  });

  it("returns success only for a successful response", async () => {
    mocks.get.mockResolvedValue({ status: 200 });

    await expect(openVpnConnectionByEndpointId(7)).resolves.toBe(true);
  });
});