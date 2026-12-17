import { useEffect, useState } from "react";
import type { MouseEvent } from "react";
import { InlineAlert } from "@/components/ui/page-state";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { edgeConfigApiHooks } from "@/api/edgeConfig/edgeConfigApiHooks";
import { getErrorMessage } from "@/lib/errors";
import type { components } from "@/generated/edge-administration/types";

type UserWithTeamsResponse = components["schemas"]["UserWithTeamsResponse"];

type UserAdminDialogProps = {
  user: UserWithTeamsResponse | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function UserAdminDialog({ user, open, onOpenChange }: UserAdminDialogProps) {
  const setUserAdminMutation = edgeConfigApiHooks.useSetUserAdmin();
  const [error, setError] = useState<string | null>(null);
  const revoke = Boolean(user?.admin_granted);

  useEffect(() => {
    if (!open) {
      setError(null);
    }
  }, [open]);

  const handleConfirm = async (event: MouseEvent) => {
    event.preventDefault();
    if (!user) {
      return;
    }

    setError(null);
    try {
      await setUserAdminMutation.mutateAsync({ userId: user.id, isAdmin: !revoke });
      onOpenChange(false);
    } catch (e: unknown) {
      setError(getErrorMessage(e));
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{revoke ? "Revoke administrator?" : "Make administrator?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {revoke ? (
              <>
                <span className="font-medium text-foreground">{user?.preferred_username}</span> will lose
                administrator rights granted in this application.
              </>
            ) : (
              <>
                <span className="font-medium text-foreground">{user?.preferred_username}</span> will bypass all
                team, role and scope restrictions and can appoint further administrators.
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {error && <InlineAlert>{error}</InlineAlert>}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={setUserAdminMutation.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={setUserAdminMutation.isPending}
            className={revoke ? "bg-red-600 text-white hover:bg-red-700" : undefined}
          >
            {setUserAdminMutation.isPending ? "Saving..." : revoke ? "Revoke" : "Make administrator"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
