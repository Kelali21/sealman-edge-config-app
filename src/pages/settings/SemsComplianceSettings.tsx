import { useQuery } from "@tanstack/react-query";
import { edgeConfigApi } from "@/api/edgeConfig/edgeConfigApi";
import PageTitle from "@/components/Typography/PageTitle";
import { Button } from "@/components/ui/button";
import { ErrorState, InlineAlert, LoadingState } from "@/components/ui/page-state";
import { getErrorMessage } from "@/lib/errors";

function Stat({ label, value, tone }: { label: string; value: number; tone?: "good" | "bad" }) {
  const color = tone === "good" ? "text-green-700" : tone === "bad" ? "text-red-700" : "";
  return (
    <div className="rounded-lg border bg-background px-6 py-4 shadow-xs">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`text-2xl font-semibold ${color}`}>{value}</p>
    </div>
  );
}

/** How many SEMS devices exist per device type and whether they use the platform template. */
export default function SemsComplianceSettings() {
  const query = useQuery({ queryKey: ["semsCompliance"], queryFn: edgeConfigApi.getSemsCompliance });

  if (query.isLoading) return <LoadingState label="Loading devices from SEMS..." />;
  if (query.isError || !query.data) {
    return <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />;
  }

  const data = query.data;
  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <PageTitle
          title="SEMS Compliance"
          description={`Devices currently in SEMS and whether they use the ${data.template_name}. Only devices with this template receive the global variables.`}
        />
        <Button variant="outline" size="sm" onClick={() => void query.refetch()} disabled={query.isFetching}>
          {query.isFetching ? "Refreshing..." : "Refresh"}
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Devices in SEMS" value={data.total} />
        <Stat label={`With ${data.template_name}`} value={data.with_template} tone="good" />
        <Stat
          label={`Without ${data.template_name}`}
          value={data.without_template}
          tone={data.without_template > 0 ? "bad" : "good"}
        />
      </div>

      {data.total > 0 &&
        (data.without_template === 0 ? (
          <InlineAlert variant="success">All devices in SEMS use the {data.template_name}.</InlineAlert>
        ) : (
          <InlineAlert variant="warning">
            {data.without_template} of {data.total} devices do not use the {data.template_name} and do not receive the
            global variables.
          </InlineAlert>
        ))}

      <div className="overflow-hidden rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Device type</th>
              <th className="px-4 py-2 text-right font-medium">Devices</th>
              <th className="px-4 py-2 text-right font-medium">With {data.template_name}</th>
              <th className="px-4 py-2 text-right font-medium">Without {data.template_name}</th>
            </tr>
          </thead>
          <tbody>
            {data.device_types.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                  No devices in SEMS.
                </td>
              </tr>
            ) : (
              data.device_types.map((type) => (
                <tr key={type.name} className="border-t">
                  <td className="px-4 py-2">{type.name}</td>
                  <td className="px-4 py-2 text-right">{type.total}</td>
                  <td className="px-4 py-2 text-right text-green-700">{type.with_template}</td>
                  <td className={`px-4 py-2 text-right ${type.without_template > 0 ? "text-red-700" : ""}`}>
                    {type.without_template}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
