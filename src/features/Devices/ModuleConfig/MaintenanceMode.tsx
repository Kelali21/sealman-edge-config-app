import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Info, MoreVertical } from "lucide-react";
import { toast } from "react-toastify";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { edgeConfigApi } from "@/api/edgeConfig/edgeConfigApi";

type MaintenanceModeResponse = {
  device_id: string;
  maintenance_mode: boolean;
};

export default function MaintenanceMode({
  deviceId,
  canEdit,
  presentation = "menu",
}: {
  deviceId: string;
  canEdit: boolean;
  presentation?: "menu" | "detail";
}) {
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const modeQuery = useQuery({
    queryKey: ["device-maintenance-mode", deviceId],
    queryFn: () => edgeConfigApi.getDeviceMaintenanceMode(deviceId),
    enabled: Boolean(deviceId),
  });
  const mode = modeQuery.data as MaintenanceModeResponse | undefined;
  const updateMutation = useMutation({
    mutationFn: (maintenanceMode: boolean) =>
      edgeConfigApi.setDeviceMaintenanceMode(deviceId, maintenanceMode),
    onSuccess: async (_result, maintenanceMode) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["device-maintenance-mode", deviceId],
        }),
        queryClient.invalidateQueries({ queryKey: ["device-maintenance-modes"] }),
        queryClient.invalidateQueries({
          queryKey: ["deployment-target-rule-values"],
        }),
        queryClient.invalidateQueries({ queryKey: ["deployment-target-rules"] }),
      ]);
      setConfirmOpen(false);
      toast.success(
        maintenanceMode
          ? "Maintenance mode enabled"
          : "Maintenance mode disabled",
      );
    },
    onError: () => toast.error("Could not update maintenance mode"),
  });

  const nextMode = !mode?.maintenance_mode;
  const isOn = Boolean(mode?.maintenance_mode);
  const actionDisabled = !canEdit || modeQuery.isLoading || modeQuery.isError || updateMutation.isPending;
  const actionLabel = `Set maintenance mode ${isOn ? "OFF" : "ON"}`;
  const featureExplanation = "When enabled, this device will not receive automatic deployments. It can still receive single-device deployments initiated from the Maintenance Mode page.";
  const pageLink = `/deployments/maintenance-mode/${encodeURIComponent(deviceId)}`;

  return (
    <div className={cn(
      "flex items-center gap-2",
      presentation === "detail" && "flex-nowrap",
    )}>
      <TooltipProvider>
        {presentation === "detail" ? (
          <>
            <h1 className="whitespace-nowrap text-2xl font-semibold tracking-tight">
              Maintenance mode
              <span className="px-2 text-slate-400">·</span>
              <span className={isOn ? "text-amber-700" : "text-slate-500"}>
                {modeQuery.isLoading ? "…" : isOn ? "ON" : "OFF"}
              </span>
              <span className="px-2 text-slate-400">·</span>
              <Link
                to={`/devices/${encodeURIComponent(deviceId)}/applications`}
                className="text-inherit hover:underline"
              >
                {deviceId}
              </Link>
            </h1>
            <div className="flex shrink-0 items-center gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="Maintenance mode information"
                    className="rounded-full p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Info className="h-4 w-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  {featureExplanation}
                </TooltipContent>
              </Tooltip>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200"
                disabled={actionDisabled}
                onClick={() => setConfirmOpen(true)}
              >
                {updateMutation.isPending ? "Saving..." : actionLabel}
              </Button>
            </div>
          </>
        ) : (
          <>
            {isOn && (
              <span className="text-xs font-medium text-amber-700">
                Maintenance mode ON
              </span>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Device maintenance actions"
                  disabled={modeQuery.isLoading || modeQuery.isError}
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72">
                <DropdownMenuItem
                  disabled={actionDisabled}
                  onSelect={() => setConfirmOpen(true)}
                >
                  {updateMutation.isPending ? "Saving..." : actionLabel}
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to={pageLink}>Go to maintenance mode page</Link>
                </DropdownMenuItem>
                <div className="px-2 py-2 text-xs leading-relaxed text-muted-foreground">
                  {featureExplanation}
                </div>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </TooltipProvider>
      {modeQuery.isError && (
        <p role="alert" className="text-xs font-normal normal-case text-destructive">
          Could not load this device's maintenance mode.
        </p>
      )}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {nextMode ? "Set maintenance mode?" : "Turn maintenance mode off?"}
            </DialogTitle>
            <DialogDescription className={nextMode ? undefined : "text-amber-800"}>
              {nextMode
                ? `Enable maintenance mode for device ${deviceId}? It will not receive automatic deployments, but can still receive single-device deployments initiated from the Maintenance Mode page.`
                : "Turning maintenance mode OFF will schedule the original automatic deployment on the device (the previously running)."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={updateMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="bg-yellow-600 text-white hover:bg-yellow-700"
              onClick={() => updateMutation.mutate(nextMode)}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? "Saving..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
