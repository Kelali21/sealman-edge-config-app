import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { ApiError, client } from "@/generated/edge-administration/api";

interface AddVpnEndpointResult {
  name: string;
  physicalIp: string;
  virtualIpHostPart: number;
}

interface RawAddVpnEndpointClient {
  POST: (path: string, options: {
    params: { path: { device: string } };
    body: { name: string; physicalIp: string };
  }) => Promise<{ data?: AddVpnEndpointResult }>;
}

export function useAddVpnEndpoint(onAdded?: (deviceId: string, physicalIp: string) => void) {
  const queryClient = useQueryClient();
  const rawClient = client as unknown as RawAddVpnEndpointClient;

  const mutation = useMutation({
    mutationFn: async ({ deviceId, name, physicalIp }: { deviceId: string; name: string; physicalIp: string }) => {
      const response = await rawClient.POST("/{device}/smartems/vpn/endpoints", {
        params: { path: { device: deviceId } },
        body: { name, physicalIp },
      });
      return response.data;
    },
    onSuccess: async (result, variables) => {
      onAdded?.(variables.deviceId, variables.physicalIp);
      await queryClient.invalidateQueries({ queryKey: ["smartEms"] });
      toast.success(result ? `Endpoint added to SMART EMS as ${result.name}` : "Endpoint added to SMART EMS");
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : "Could not add endpoint to SMART EMS.";
      if (error instanceof ApiError && error.statusCode === 409) {
        toast.error(`${message} Please contact your division administrator to request access to this endpoint.`);
      } else {
        toast.error(message);
      }
    },
  });

  return mutation;
}
