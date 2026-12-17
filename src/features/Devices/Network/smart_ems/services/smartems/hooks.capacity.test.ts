import { describe, expect, it } from "vitest";
import { getVpnEndpointCapacity } from "./hooks";

describe("getVpnEndpointCapacity", () => {
  it("reserves one address from the CIDR capacity", () => {
    expect(getVpnEndpointCapacity(24)).toBe(255);
    expect(getVpnEndpointCapacity(26)).toBe(63);
    expect(getVpnEndpointCapacity(30)).toBe(3);
    expect(getVpnEndpointCapacity(32)).toBe(0);
  });

  it("returns no capacity for unknown or invalid CIDR values", () => {
    expect(getVpnEndpointCapacity(undefined)).toBeUndefined();
    expect(getVpnEndpointCapacity(33)).toBeUndefined();
  });
});
