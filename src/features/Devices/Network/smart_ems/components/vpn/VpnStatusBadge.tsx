import { Badge } from "@/components/ui/badge";

export const VPN_STATUS_TEXT_CLASS = "text-xs font-semibold";

export function VpnStatusText({ status, connected = false }: { status: string; connected?: boolean }) {
  return connected ? (
    <span className={`inline-flex items-center gap-1.5 ${VPN_STATUS_TEXT_CLASS} text-green-700`}>
      <span className="h-1.5 w-1.5 rounded-full bg-green-600" aria-hidden="true" />
      {status}
    </span>
  ) : (
    <span className={`${VPN_STATUS_TEXT_CLASS} text-muted-foreground`}>{status}</span>
  );
}

export function VpnStatusBadge({ status, connected = false }: { status: string; connected?: boolean }) {
  return (
    <Badge
      variant="outline"
      className={`${VPN_STATUS_TEXT_CLASS} ${connected ? "border-green-300 bg-green-50 text-green-700" : "text-muted-foreground"}`}
    >
      {status}
    </Badge>
  );
}