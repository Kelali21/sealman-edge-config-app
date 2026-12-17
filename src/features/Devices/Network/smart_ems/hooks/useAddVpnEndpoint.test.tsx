import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAddVpnEndpoint } from "./useAddVpnEndpoint";

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/generated/edge-administration/api", () => ({
  client: { POST: mocks.post },
  ApiError: class ApiError extends Error { statusCode: number; constructor(message: string, statusCode: number) { super(message); this.statusCode = statusCode; } },
}));
vi.mock("react-toastify", () => ({
  toast: { success: mocks.success, error: mocks.error },
}));

describe("useAddVpnEndpoint", () => {
  let queryClient: QueryClient;
  let wrapper: ({ children }: PropsWithChildren) => React.JSX.Element;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.post.mockResolvedValue({ data: { name: "Existing (2)", physicalIp: "192.168.0.30", virtualIpHostPart: 3 } });
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    wrapper = ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  });

  it("posts the endpoint name and IP to the backend route", async () => {
    const { result } = renderHook(() => useAddVpnEndpoint(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ deviceId: "22006274", name: "Existing", physicalIp: "192.168.0.30" });
    });

    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/{device}/smartems/vpn/endpoints", {
      params: { path: { device: "22006274" } },
      body: { name: "Existing", physicalIp: "192.168.0.30" },
    }));
    expect(mocks.success).toHaveBeenCalledWith("Endpoint added to SMART EMS as Existing (2)");
  });

  it("records the successful add before invalidating SMART EMS queries", async () => {
    const onAdded = vi.fn();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries").mockImplementation(async () => {
      expect(onAdded).toHaveBeenCalledWith("22006274", "192.168.0.30");
    });
    const { result } = renderHook(() => useAddVpnEndpoint(onAdded), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ deviceId: "22006274", name: "Existing", physicalIp: "192.168.0.30" });
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["smartEms"] });
  });

  it("appends division-administrator guidance to a 409 conflict", async () => {
    const { ApiError } = await import("@/generated/edge-administration/api");
    mocks.post.mockRejectedValue(new ApiError("Endpoint IP address is already registered in the SMART EMS VPN container.", 409));
    const { result } = renderHook(() => useAddVpnEndpoint(), { wrapper });

    await act(async () => {
      await expect(result.current.mutateAsync({
        deviceId: "22006274",
        name: "Existing",
        physicalIp: "192.168.0.30",
      })).rejects.toThrow();
    });

    expect(mocks.error).toHaveBeenCalledWith(
      "Endpoint IP address is already registered in the SMART EMS VPN container. "
      + "Please contact your division administrator to request access to this endpoint.",
    );
  });
});
