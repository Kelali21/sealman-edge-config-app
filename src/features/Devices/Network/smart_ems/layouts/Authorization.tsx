import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConnectSmartEMS } from "../components/config/Connect";
import { DisconnectSmartEMS } from "../components/config/Disconnect";
import { useAuthRedirectHandler } from "../services/smartems/auth/useAuth";
import { useIsUserAuthenticated } from "../services/smartems/hooks";
import { SessionInfo } from "./SessionInfo";
import { AuthorizedStatus } from "../components/config/AuthorizedStatus";
import { UserInfo } from "../components/session/UserInfo";

export function Authorization({ compact = false }: { compact?: boolean }) {
  const { isAuthenticated, isLoading } = useIsUserAuthenticated();
  useAuthRedirectHandler();

  if (compact) {
    return (
      <div className="min-w-0 space-y-1">
        <span className="text-sm font-medium">SMART EMS authorization</span>
        <div data-testid="authorization-details-row" className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            {isAuthenticated && !isLoading && <UserInfo />}
            <AuthorizedStatus isAuthenticated={isAuthenticated} isAuthenticating={isLoading} />
          </div>
          {!isLoading && (
            <div className="ml-auto shrink-0">
              {isAuthenticated ? <DisconnectSmartEMS /> : <ConnectSmartEMS />}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <Card className="flex min-w-0 flex-col h-full">
      <CardHeader>
        <CardTitle>Prerequisite 1: SMART EMS Authorization</CardTitle>
      </CardHeader>
      <CardContent className="grow space-y-4">
        <div className="space-y-2">
          <div className="flex justify-between">
            <p className="text-xl">SMART EMS</p>
            <AuthorizedStatus isAuthenticated={isAuthenticated} isAuthenticating={isLoading} />
          </div>
          <SessionInfo />
          {!isAuthenticated && <ConnectSmartEMS />}
          {isAuthenticated && <DisconnectSmartEMS />}
        </div>
      </CardContent>
    </Card>
  );
}
