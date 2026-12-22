import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import AppHeader from "./AppHeader";

vi.mock("@/auth", () => ({ useAuth: () => ({ user: { name: "Test User" } }) }));
vi.mock("@/features/Appearance/appearanceStore", () => ({ useActiveBranding: () => ({}) }));
vi.mock("../Auth/SignOutButton", () => ({ default: () => null }));

describe("AppHeader", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses configured URLs for documentation and help links", () => {
    vi.stubGlobal("import_meta_env", {
      VITE_DOCS_URL: "https://docs.example.test/",
      VITE_HELP_URL: "https://help.example.test/",
    });
    render(<MemoryRouter><AppHeader /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Docs" })).toHaveAttribute("href", "https://docs.example.test/");
    expect(screen.getByRole("link", { name: "Help" })).toHaveAttribute("href", "https://help.example.test/");
    for (const name of ["Docs", "Help"]) {
      expect(screen.getByRole("link", { name })).toHaveAttribute("target", "_blank");
      expect(screen.getByRole("link", { name })).toHaveAttribute("rel", "noopener noreferrer");
    }
  });
});
