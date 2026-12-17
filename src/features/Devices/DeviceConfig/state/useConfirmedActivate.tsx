import { useCallback, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useDeviceConfigState, type ActivateOptions } from "./context";
import { deviceConfigMessages as msg } from "./deviceConfigMessages";

/**
 * Activate entry point shared by the header button and the banner Retry:
 * warns first when a tab has edits that are not saved (they would not be part of the activation).
 */
export function useConfirmedActivate() {
  const { activate, hasUnsavedEdits } = useDeviceConfigState();
  const [pending, setPending] = useState<ActivateOptions | null>(null);

  const request = useCallback(
    (options?: ActivateOptions) => {
      if (hasUnsavedEdits) {
        setPending(options ?? {});
        return;
      }
      void activate(options);
    },
    [activate, hasUnsavedEdits],
  );

  const dialog = (
    <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{msg.unsavedEditsDialog.title}</AlertDialogTitle>
          <AlertDialogDescription>{msg.unsavedEditsDialog.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{msg.actions.cancel}</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              const options = pending ?? undefined;
              setPending(null);
              void activate(options);
            }}
          >
            {msg.actions.activateAnyway}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { request, dialog };
}
