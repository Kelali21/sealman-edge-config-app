import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Connect } from "./Connect";

const mocks = vi.hoisted(() => ({ connect: vi.fn() }));
vi.mock("../../../stores", () => ({ useVPNConnectionLock: () => false }));
vi.mock("../../../hooks", () => ({ useConnectToVpn: () => ({ connectToVpn: mocks.connect }) }));

describe("Endpoint VPN connect", () => {
  it("positions the action at the bottom and connects the endpoint", () => {
    render(<Connect endpointDeviceId={7} />);

    const button = screen.getByRole("button", { name: "Connect to VPN" });
    expect(button.parentElement).toHaveClass("mt-auto");
    expect(button.parentElement?.parentElement).toHaveClass("flex", "grow", "flex-col");
    fireEvent.click(button);
    expect(mocks.connect).toHaveBeenCalledWith(7);
  });
});