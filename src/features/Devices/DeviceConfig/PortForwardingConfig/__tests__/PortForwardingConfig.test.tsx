import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { render } from "@/utils/test-utils";
import PortForwardingConfig from "../PortForwardingConfig";
import PortForwardingRule from "../PortForwardingRule";
import { PortForwardingContext, type PortForwardingContextValue } from "../context";
import type { PortForwardingRule as Rule } from "../types";

const rule: Rule = {
  name: "vnc",
  interface: "lan1",
  protocol: "tcp",
  srcPort: 5900,
  destAddr: "192.168.1.20",
  destPort: 5901,
};

function makeContext(overrides: Partial<PortForwardingContextValue> = {}): PortForwardingContextValue {
  return {
    config: { rules: [rule] },
    desiredConfig: { rules: [rule] },
    changes: [],
    addRule: vi.fn(),
    updateRule: vi.fn(),
    deleteRule: vi.fn(),
    save: vi.fn(),
    isSaving: false,
    ...overrides,
  };
}

function renderRule(context = makeContext()) {
  render(
    <PortForwardingContext.Provider value={context}>
      <PortForwardingRule index={0} rule={rule} />
    </PortForwardingContext.Provider>,
  );
  return context;
}

describe("Port forwarding configuration", () => {
  it("adds a blank rule from the empty state", async () => {
    const user = userEvent.setup();
    const context = makeContext({ config: { rules: [] }, desiredConfig: { rules: [] } });
    render(
      <PortForwardingContext.Provider value={context}>
        <PortForwardingConfig />
      </PortForwardingContext.Provider>,
    );

    await user.click(screen.getByRole("button", { name: "Add a rule" }));

    expect(context.addRule).toHaveBeenCalledWith({
      name: "",
      interface: "",
      protocol: "tcp",
      srcPort: 0,
      destAddr: "",
      destPort: 0,
    });
  });

  it("updates the rule name", () => {
    const context = renderRule();

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "ssh_access" } });

    expect(context.updateRule).toHaveBeenLastCalledWith(0, { ...rule, name: "ssh_access" });
  });

  it("updates the selected interface", async () => {
    const user = userEvent.setup();
    const context = renderRule();

    await user.click(screen.getByRole("combobox", { name: "Interface" }));
    await user.click(screen.getByRole("option", { name: "LAN2" }));

    expect(context.updateRule).toHaveBeenLastCalledWith(0, { ...rule, interface: "lan2" });
  });

  it.each([
    ["Source Port", "6000", { srcPort: 6000 }],
    ["Destination IP", "192.168.1.21", { destAddr: "192.168.1.21" }],
    ["Destination Port", "6001", { destPort: 6001 }],
  ])("updates %s", (label, value, update) => {
    const context = renderRule();

    fireEvent.change(screen.getByLabelText(label), { target: { value } });

    expect(context.updateRule).toHaveBeenLastCalledWith(0, { ...rule, ...update });
  });

  it("deletes the selected rule", async () => {
    const user = userEvent.setup();
    const context = renderRule();

    await user.click(screen.getByRole("button", { name: "Delete rule" }));

    expect(context.deleteRule).toHaveBeenCalledWith(0);
  });
});