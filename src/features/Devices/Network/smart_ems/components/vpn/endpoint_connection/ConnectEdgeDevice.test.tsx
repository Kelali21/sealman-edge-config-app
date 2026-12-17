import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConnectEdgeDevice } from "./ConnectEdgeDevice";

const mocks = vi.hoisted(() => ({ connect: vi.fn() }));
vi.mock("../../../stores", () => ({ useVPNConnectionLock: () => false }));
vi.mock("../../../hooks/useConnectEdgeDeviceToVpn", () => ({ useConnectEdgeDeviceToVpn: () => ({ connectToVpn: mocks.connect }) }));

describe("ConnectEdgeDevice", () => {
  it("keeps the connect action at the bottom and connects the selected device", () => {
    render(<ConnectEdgeDevice deviceId={7} />);

    const button = screen.getByRole("button", { name: "Connect to Edge Device" });
    expect(button.parentElement).toHaveClass("mt-auto");
    expect(button.parentElement?.parentElement).toHaveClass("flex", "grow", "flex-col");
    fireEvent.click(button);
    expect(mocks.connect).toHaveBeenCalledWith(7);
  });
});