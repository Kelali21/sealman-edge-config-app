import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { CorePermissionsEditor } from "./CorePermissionsEditor";

// What `GET /extensions/core-permissions` gives: the limit of the installation.
const GRANTABLE = [
  { name: "device.read", description: "Read devices" },
  { name: "module_config.template.read", description: "Read module configuration templates" },
];

function Harness({ initial, grantable = GRANTABLE }: { initial?: string[]; grantable?: typeof GRANTABLE }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <CorePermissionsEditor value={value} onChange={setValue} grantable={grantable} />
      <output data-testid="value">{JSON.stringify(value ?? null)}</output>
    </>
  );
}

const value = () => JSON.parse(screen.getByTestId("value").textContent ?? "null");

describe("core permissions editor", () => {
  it("offers the permissions that the installation permits, and leaves an empty list when the last one is turned off", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(value()).toBeNull();
    await user.click(screen.getByRole("switch", { name: /module_config\.template\.read/ }));
    await user.click(screen.getByRole("switch", { name: /device\.read/ }));
    expect(value()).toEqual(["device.read", "module_config.template.read"]);
    await user.click(screen.getByRole("switch", { name: /device\.read/ }));
    await user.click(screen.getByRole("switch", { name: /module_config\.template\.read/ }));
    expect(value()).toEqual([]);
  });

  it("shows a stored permission that the installation does not permit, so it can be removed", async () => {
    const user = userEvent.setup();
    render(<Harness initial={["device.delete"]} />);
    await user.click(screen.getByRole("switch", { name: /device\.delete/ }));
    expect(value()).toEqual([]);
  });

  it("says so when the installation permits no core permission", () => {
    render(<Harness grantable={[]} />);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByText(/EXTENSIONS_GRANTABLE_PERMISSIONS/)).toBeInTheDocument();
  });
});
