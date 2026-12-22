import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Teams from "./Teams";
import Roles from "./Roles";
import Scopes from "./Scopes";
import Users from "./Users";

const permissions = vi.hoisted(() => ({ canWrite: false }));
vi.mock("@/features/authorization/permissions/use-permissions", () => ({
  usePermissions: ({ permissionKey }: { permissionKey: string }) => ({
    hasPermission: permissionKey === "platform.authorization.read" || permissions.canWrite,
  }),
}));
vi.mock("@/api/edgeConfig/edgeConfigApiHooks", () => ({
  edgeConfigApiHooks: {
    useGetTeams: () => ({ data: [{ id: "1", name: "Team A", roles: [], scope: null, user_count: 0 }] }),
    useGetRoles: () => ({ data: [{ id: "1", name: "Role A", actions: [] }] }),
    useGetScopes: () => ({ data: [{ id: "1", name: "Scope A", attr: {}, access_rule: "", team_usage_count: 0 }] }),
    useGetUsers: () => ({ data: [{ id: "2", preferred_username: "user", is_admin: false, is_new: false, teams: [] }] }),
    useGetCurrentUser: () => ({ data: { id: "1", is_admin: false } }),
  },
}));
vi.mock("./TeamDeleteDialog", () => ({ TeamDeleteDialog: () => null }));
vi.mock("./TeamEditDialog", () => ({ TeamEditDialog: () => null }));
vi.mock("./TeamMembersDialog", () => ({ TeamMembersDialog: () => null }));
vi.mock("./RoleDeleteDialog", () => ({ RoleDeleteDialog: () => null }));
vi.mock("./RoleEditDialog", () => ({ RoleEditDialog: () => null }));
vi.mock("./ScopeDeleteDialog", () => ({ ScopeDeleteDialog: () => null }));
vi.mock("./ScopeEditDialog", () => ({ ScopeEditDialog: () => null }));
vi.mock("./UserTeamsDialog", () => ({ UserTeamsDialog: () => null }));
vi.mock("./UserDetailsDialog", () => ({ UserDetailsDialog: () => null }));
vi.mock("./UserAdminDialog", () => ({ UserAdminDialog: () => null }));

describe("authorization action permissions", () => {
  it.each([
    [Teams, ["New team", "Edit team Team A", "Manage members of Team A", "Delete team Team A"]],
    [Roles, ["New role", "Edit role Role A", "Delete role Role A"]],
    [Scopes, ["New scope", "Edit scope Scope A", "Delete scope Scope A"]],
    [Users, ["Manage teams for user", "Make administrator user"]],
  ])("keeps unavailable actions visible and disabled", (Component, names) => {
    permissions.canWrite = false;
    render(<Component />);
    names.forEach((name) => expect(screen.getByRole("button", { name })).toBeDisabled());
  });

  it("enables actions when write permission is granted", () => {
    permissions.canWrite = true;
    render(<Teams />);
    expect(screen.getByRole("button", { name: "New team" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Edit team Team A" })).toBeEnabled();
  });
});
