import { InlineAlert } from "@/components/ui/page-state";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { getValidationErrors } from "@/api/edgeConfig/deviceConfigState";
import { getErrorMessage } from "@/lib/errors";
import { deviceConfigMessages as msg } from "./deviceConfigMessages";
import { getRemovedRows } from "./deviceConfigChanges";
import type { DeviceConfigChange } from "@/api/edgeConfig/deviceConfigState";

/** Why a save failed (HTTP 400 business/schema errors included). The saved state is unchanged and the edits stay. */
export function SaveErrorAlert({ error }: { error: unknown }) {
  if (!error) return null;
  const details = getValidationErrors(error);
  return (
    <InlineAlert variant="error">
      <p>{msg.save.failed(getErrorMessage(error))}</p>
      {details.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {details.map((d, i) => (
            <li key={i}>{d.location ? `${d.location}: ${d.message}` : d.message}</li>
          ))}
        </ul>
      )}
    </InlineAlert>
  );
}

/** Rules that were removed in the saved config but are still on the device; they have no row to mark. */
export function RemovedRowsNote({ changes }: { changes: DeviceConfigChange[] }) {
  const { count, names } = getRemovedRows(changes);
  if (count === 0) return null;
  const note = (
    <p className="text-xs font-medium text-yellow-800" data-testid="removed-rows-note">
      {msg.changes.removedRules(count)}
    </p>
  );
  return (
    <TooltipProvider delayDuration={100}>
      <Tooltip>
        <TooltipTrigger asChild>
          <div tabIndex={0} className="w-fit rounded-md border border-yellow-300 bg-yellow-50 px-2 py-1">{note}</div>
        </TooltipTrigger>
        <TooltipContent>{names.join(", ")}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
