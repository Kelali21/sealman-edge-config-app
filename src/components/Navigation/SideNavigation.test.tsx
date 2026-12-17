import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SideNavigation from "./SideNavigation";

const permissions = vi.hoisted(() => ({ grants: new Set<string>() }));

vi.mock("@/features/authorization/permissions/use-permissions", () => ({
  usePermissions: ({ permissionKey }: { permissionKey: string }) => ({
    hasPermission: permissions.grants.has(permissionKey),
    isLoading: false,
  }),
}));
vi.mock("@/features/Extensions/outlets/useNavContributions", () => ({ useNavContributions: () => [] }));
vi.mock("@/features/Extensions/outlets/useOutletUser", () => ({ useOutletUser: () => null }));

describe("configuration navigation permissions", () => {
  beforeEach(() => { permissions.grants.clear(); });

  it("shows each configuration section only for its own read permission", () => {
    permissions.grants.add("platform.config.read");
    const { rerender } = render(<MemoryRouter><SideNavigation /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Platform Configuration" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Asset Configuration" })).not.toBeInTheDocument();

    permissions.grants.clear();
    permissions.grants.add("platform.asset.config.read");
    rerender(<MemoryRouter><SideNavigation /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Asset Configuration" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Platform Configuration" })).not.toBeInTheDocument();
  });

  it.each([
    [[], false],
    [["platform.config.read"], false],
    [["platform.config.write"], false],
    [["platform.config.read", "platform.config.write"], true],
  ])("shows Deployments only with config read and write: %j", (grants, visible) => {
    grants.forEach((grant) => permissions.grants.add(grant));
    render(<MemoryRouter><SideNavigation /></MemoryRouter>);
    expect(screen.queryByRole("link", { name: "Deployments" }) !== null).toBe(visible);
  });
});