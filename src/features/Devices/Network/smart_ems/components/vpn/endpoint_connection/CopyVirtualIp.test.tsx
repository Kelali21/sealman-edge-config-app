import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CopyVirtualIp } from "./CopyVirtualIp";

const mocks = vi.hoisted(() => ({ copy: vi.fn() }));
vi.mock("../../../hooks", () => ({ useClipboardCopy: () => ({ copy: mocks.copy }) }));

describe("CopyVirtualIp", () => {
  it("copies the displayed IP without nested buttons", () => {
    render(<CopyVirtualIp virtualIp="10.8.0.23" />);

    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Copy virtual IP" }));
    expect(mocks.copy).toHaveBeenCalledWith("10.8.0.23");
  });

  it("uses distinct input IDs for multiple details", () => {
    render(<><CopyVirtualIp virtualIp="10.8.0.23" /><CopyVirtualIp virtualIp="10.8.0.24" /></>);

    const inputs = screen.getAllByLabelText("Virtual IP");
    expect(inputs[0].id).not.toBe(inputs[1].id);
  });
});