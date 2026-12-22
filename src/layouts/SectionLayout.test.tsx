import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import SectionLayout from "./SectionLayout";

describe("section navigation", () => {
  it.each(["azure-iot-edge", "sealman-ems", "sems-compliance"])(
    "keeps Global Device Settings active for %s",
    (page) => {
      render(
        <MemoryRouter initialEntries={[`/settings/devices/${page}`]}>
          <Routes>
            <Route path="/settings" element={<SectionLayout tabs={[
              { label: "Global Device Settings", path: "devices" },
              { label: "UI-Styling", path: "appearance" },
            ]} />}>
              <Route path="devices/*" element={<div />} />
            </Route>
          </Routes>
        </MemoryRouter>,
      );
      expect(screen.getByRole("link", { name: "Global Device Settings" })).toHaveAttribute("aria-current", "page");
      expect(screen.getByRole("link", { name: "UI-Styling" })).not.toHaveAttribute("aria-current");
    },
  );
});
