import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Authorization } from "./Authorization";

const mocks = vi.hoisted(() => ({
  authenticated: true,
  loading: false,
  login: vi.fn(),
  logout: vi.fn(),
}));

vi.mock("../services/smartems/hooks", () => ({ useIsUserAuthenticated: () => ({ isAuthenticated: mocks.authenticated, isLoading: mocks.loading }) }));
vi.mock("../services/smartems/auth/useAuth", () => ({ useAuthRedirectHandler: vi.fn() }));
vi.mock("../components/config/Connect", () => ({ ConnectSmartEMS: () => <button onClick={mocks.login}>Authorize</button> }));
vi.mock("../components/config/Disconnect", () => ({ DisconnectSmartEMS: () => <button onClick={mocks.logout}>Disconnect SMART EMS</button> }));
vi.mock("../components/session/UserInfo", () => ({ UserInfo: () => <span>operator@example.com</span> }));
vi.mock("./SessionInfo", () => ({ SessionInfo: () => <span>Full session details</span> }));

describe("Authorization compact layout", () => {
  beforeEach(() => {
    mocks.authenticated = true;
    mocks.loading = false;
    vi.clearAllMocks();
  });

  it("keeps username, authorization status, and disconnect action on the same row", () => {
    render(<Authorization compact />);

    const detailsRow = screen.getByTestId("authorization-details-row");
    expect(detailsRow).toHaveClass("justify-between");
    expect(within(detailsRow).getByText("operator@example.com")).toBeInTheDocument();
    expect(within(detailsRow).getByText("Authorized")).toBeInTheDocument();
    expect(within(detailsRow).getByRole("button", { name: "Disconnect SMART EMS" })).toBeInTheDocument();
  });

  it("keeps authorization beside the action when the user is signed out", () => {
    mocks.authenticated = false;
    render(<Authorization compact />);

    const detailsRow = screen.getByTestId("authorization-details-row");
    expect(within(detailsRow).getByText("Unauthorized")).toBeInTheDocument();
    fireEvent.click(within(detailsRow).getByRole("button", { name: "Authorize" }));
    expect(mocks.login).toHaveBeenCalledOnce();
  });
});