import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Tooltip } from "./Tooltip";

describe("Tooltip", () => {
  it("uses its child button as the trigger without nesting interactive elements", () => {
    render(
      <Tooltip content="Connect to VPN">
        <button type="button" aria-label="Connect to VPN">Connect</button>
      </Tooltip>,
    );

    expect(screen.getAllByRole("button")).toHaveLength(1);
  });
});