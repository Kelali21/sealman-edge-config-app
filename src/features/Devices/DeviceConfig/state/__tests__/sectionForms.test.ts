import { describe, expect, it } from "vitest";
import { desiredToForm, formToPayload, isFormDifferentFromDesired, lanToForm, lanToPayload } from "../sectionForms";

describe("lan form", () => {
  it("holds the interfaces of the saved config, lan1 included", () => {
    const form = lanToForm({
      lan1: { dhcp: false, ip: "192.168.2.1", subnet: "24" },
      lan2: { dhcp: true },
    });

    expect(Object.keys(form)).toEqual(["lan1", "lan2"]);
  });

  it("does not invent an interface the device doesn't have (EG800 has no lan3)", () => {
    const payload = lanToPayload(lanToForm({ lan1: { dhcp: true }, lan2: { dhcp: true } }));

    expect(payload).toEqual({ lan1: { dhcp: true }, lan2: { dhcp: true } });
    expect(payload).not.toHaveProperty("lan3");
  });

  it("can switch lan1 to DHCP and back to a static address", () => {
    const desired = { lan1: { dhcp: false as const, ip: "192.168.2.1", subnet: "24" } };
    const dhcp = { lan1: { dhcp: true } };

    expect(isFormDifferentFromDesired("lan", dhcp, desired)).toBe(true);
    expect(lanToPayload(dhcp)).toEqual({ lan1: { dhcp: true } });
    expect(isFormDifferentFromDesired("lan", { lan1: { dhcp: false, ip: " 192.168.2.1 ", subnet: "24" } }, desired)).toBe(false);
  });
});

describe("ntp form", () => {
  const desired = { ntp_server: "", fallback_servers: "0.de.pool.ntp.org" };

  it("round-trips the saved config", () => {
    expect(formToPayload("ntp", desiredToForm("ntp", desired))).toEqual(desired);
  });

  it("is only different once an input changed", () => {
    expect(isFormDifferentFromDesired("ntp", { ...desired }, desired)).toBe(false);
    expect(isFormDifferentFromDesired("ntp", { ...desired, ntp_server: "ntp.example.com" }, desired)).toBe(true);
  });
});

describe("port forwarding and NAT forms", () => {
  it("keep the protocol and the direction of the rules", () => {
    const port = { rules: [{ name: "dns", interface: "lan1" as const, protocol: "both" as const, srcPort: 53, destAddr: "10.0.0.5", destPort: 53 }] };
    const nat = {
      nat_enabled: true,
      nat_rules: [{ name: "m", extIp: "10.0.0.5", intIp: "192.168.2.5", fromInterface: "lan2" as const, toInterface: "lan1" as const, mode: "snat" as const }],
    };

    expect(formToPayload("port_forwarding", desiredToForm("port_forwarding", port))).toEqual(port);
    expect(formToPayload("nat", desiredToForm("nat", nat))).toEqual(nat);
  });
});
