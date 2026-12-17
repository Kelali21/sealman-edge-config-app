import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UserInfo } from "./UserInfo";

vi.mock("../../hooks/useGetUserInfo", () => ({
  useGetUserInfo: () => ({ user: { email: "user@example.com", roles: ["technician", "very-long-role-name-without-spaces"] } }),
}));

describe("UserInfo", () => {
  it("renders only account information without role badges", () => {
    render(<UserInfo />);

    expect(screen.getByText("user@example.com")).toBeInTheDocument();
    expect(screen.queryByText("technician")).not.toBeInTheDocument();
    expect(screen.queryByText("very-long-role-name-without-spaces")).not.toBeInTheDocument();
  });
});