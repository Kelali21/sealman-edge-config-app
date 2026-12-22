import { useState } from "react";
import { InfoCircledIcon } from "@radix-ui/react-icons";
import { ErrorState, InlineAlert, LoadingState } from "@/components/ui/page-state";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CRITICAL_THRESHOLD, WARN_THRESHOLD, getUsageLevel } from "./usageLevel";
import DevicePanel from "../DevicePanel";
import { getErrorMessage } from "@/lib/errors";
import {
  useGetDeviceConnectionHistory,
  useGetDeviceUtilization,
  type ConnectionStatus,
  type ConnectionHistoryRangeDays,
  type DeviceConnectionHistory,
} from "./metricsApi";

const OFFLINE_AFTER_MS = 2 * 60 * 1000;
const USAGE_BAR_CLASS = { ok: "bg-green-500", warn: "bg-amber-500", critical: "bg-red-500" } as const;

const RANGES: { days: ConnectionHistoryRangeDays; label: string }[] = [
  { days: 1, label: "1 day" },
  { days: 3, label: "3 days" },
  { days: 7, label: "7 days" },
];

const STATUS_FILL: Record<ConnectionStatus, string> = {
  online: "fill-green-600",
  offline: "fill-red-600",
  unknown: "fill-slate-400",
};

const STATUS_LABEL: Record<ConnectionStatus, string> = {
  online: "Online",
  offline: "Offline",
  unknown: "Unknown",
};

function getDisplayIntervals(history: DeviceConnectionHistory) {
  const intervals = [...history.intervals]
    .map((interval) => ({
      ...interval,
      start: new Date(interval.start).getTime(),
      end: new Date(interval.end).getTime(),
    }))
    .filter((interval) => Number.isFinite(interval.start) && Number.isFinite(interval.end) && interval.end > interval.start)
    .sort((a, b) => a.start - b.start);
  const displayIntervals: { status: ConnectionStatus; start: number; end: number }[] = [];
  let previousStatus: ConnectionStatus = "unknown";

  for (const interval of intervals) {
    if (interval.status === "online") {
      displayIntervals.push({ status: interval.status, start: interval.start, end: interval.end });
      previousStatus = interval.status;
      continue;
    }

    const gracePeriod = interval.status === "unknown"
      ? OFFLINE_AFTER_MS
      : Math.max(0, OFFLINE_AFTER_MS - history.online_threshold_seconds * 1000);
    const graceEnd = Math.min(interval.end, interval.start + gracePeriod);
    if (graceEnd > interval.start) {
      displayIntervals.push({ status: previousStatus, start: interval.start, end: graceEnd });
    }
    if (interval.end > graceEnd) {
      displayIntervals.push({ status: "offline", start: graceEnd, end: interval.end });
      previousStatus = "offline";
    }
  }

  return displayIntervals;
}

function formatPercent(value: number) {
  return `${Number(value.toFixed(1))}%`;
}

function formatBytes(bytes: number) {
  const gibibytes = bytes / 1024 ** 3;
  return `${gibibytes.toFixed(2)} GB`;
}

function formatRamUsage(used: number | null | undefined, total: number | null | undefined) {
  if (
    used === null || used === undefined || total === null || total === undefined
    || !Number.isFinite(used) || !Number.isFinite(total) || used < 0 || total <= 0
  ) {
    return undefined;
  }

  return `${formatBytes(used)} / ${formatBytes(total)}`;
}

function formatMeasuredTime(timestamp: number) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(new Date(timestamp));
}

function MetricCard({
  title,
  percent,
  stale,
  detail,
}: {
  title: string;
  percent: number;
  stale: boolean;
  detail?: string;
}) {
  const level = getUsageLevel(percent);

  return (
    <section className="space-y-2 rounded-lg border p-4" aria-label={title}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>
        {stale && <p className="ml-auto text-right text-xs font-medium text-amber-700">Stale</p>}
      </div>
      <div className="flex items-end justify-between gap-2">
        <p className="text-2xl font-semibold tabular-nums">{formatPercent(percent)}</p>
        {detail && <p className="text-right text-xs text-muted-foreground">{detail}</p>}
      </div>
      <div
        role="progressbar"
        aria-label={`${title} (${level === "ok" ? "normal" : level === "warn" ? "warning" : "critical"})`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.max(0, Math.min(100, percent))}
        className="relative h-2 w-full overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className={`h-full transition-all ${USAGE_BAR_CLASS[level]}`}
          style={{ width: `${Math.max(0, Math.min(100, percent))}%` }}
        />
        <span
          title={`Warning threshold: ${WARN_THRESHOLD}%`}
          aria-hidden="true"
          className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-amber-500 ring-1 ring-white"
          style={{ left: `${WARN_THRESHOLD}%` }}
        />
        <span
          title={`Critical threshold: ${CRITICAL_THRESHOLD}%`}
          aria-hidden="true"
          className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-red-500 ring-1 ring-white"
          style={{ left: `${CRITICAL_THRESHOLD}%` }}
        />
      </div>
      <span className="sr-only">Warning at {WARN_THRESHOLD}%; critical at {CRITICAL_THRESHOLD}%.</span>
    </section>
  );
}

function ResourceUsage({ deviceId }: { deviceId: string }) {
  const query = useGetDeviceUtilization(deviceId);
  const measuredAt = query.data && !query.isError && !query.isPending
    ? Math.max(...[query.data.cpu.measured_at, query.data.ram.measured_at, query.data.disk.measured_at]
      .map((time) => new Date(time).getTime()))
    : null;

  return (
    <section aria-labelledby="resource-usage-heading" className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 id="resource-usage-heading" className="text-sm font-semibold">Resource Usage</h3>
        {measuredAt !== null && (
          <p className="text-xs text-muted-foreground">
            Measured · {formatMeasuredTime(measuredAt)} UTC
          </p>
        )}
      </div>
      {query.isPending ? (
        <LoadingState label="Loading resource usage..." />
      ) : query.isError ? (
        <InlineAlert>Could not load resource usage: {getErrorMessage(query.error)}</InlineAlert>
      ) : query.data ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <MetricCard
            title="CPU utilization"
            percent={query.data.cpu.usage_percent}
            stale={query.data.cpu.stale}
          />
          <MetricCard
            title="RAM utilization"
            percent={query.data.ram.usage_percent}
            stale={query.data.ram.stale}
            detail={formatRamUsage(query.data.ram.used_bytes, query.data.ram.total_bytes)}
          />
          <MetricCard
            title="Disk usage"
            percent={query.data.disk.usage_percent}
            stale={query.data.disk.stale}
            detail={`${formatBytes(query.data.disk.used_bytes)} / ${formatBytes(query.data.disk.total_bytes)}`}
          />
        </div>
      ) : (
        <ErrorState title="Resource usage unavailable" />
      )}
    </section>
  );
}

function formatAxisTime(timestamp: number, days: ConnectionHistoryRangeDays) {
  return new Intl.DateTimeFormat(undefined, {
    timeZone: "UTC",
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
    ...(days > 1 ? { day: "2-digit", month: "short" } : {}),
  }).format(timestamp);
}

function formatDetailTime(timestamp: number) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(timestamp);
}

const CHART_WIDTH = 1000;
const BAR_Y = 8;
const BAR_HEIGHT = 12;
const MARKER_HEIGHT = 5;
const AXIS_Y = 48;
const CHART_HEIGHT = AXIS_Y + 11;

function ConnectionChart({ history, days }: { history: DeviceConnectionHistory; days: ConnectionHistoryRangeDays }) {
  const rangeStart = new Date(history.range.start).getTime();
  const rangeEnd = new Date(history.range.end).getTime();
  const rangeLength = rangeEnd - rangeStart;

  if (!Number.isFinite(rangeStart) || !Number.isFinite(rangeEnd) || rangeLength <= 0) {
    return <InlineAlert>The connection history contains an invalid time range.</InlineAlert>;
  }

  const clippedIntervals = getDisplayIntervals(history)
    .map((interval) => ({
      ...interval,
      start: Math.max(rangeStart, interval.start),
      end: Math.min(rangeEnd, interval.end),
    }))
    .filter((interval) => interval.end > interval.start);
  const intervals: typeof clippedIntervals = [];
  for (const interval of clippedIntervals) {
    const previous = intervals[intervals.length - 1];
    if (previous && previous.status === interval.status && previous.end === interval.start) {
      previous.end = interval.end;
    } else {
      intervals.push({ ...interval });
    }
  }

  const measured = intervals.map((interval) => ({
    ...interval,
    x0: ((interval.start - rangeStart) / rangeLength) * CHART_WIDTH,
    x1: ((interval.end - rangeStart) / rangeLength) * CHART_WIDTH,
  }));
  const transitions = measured.filter((segment, index) => index > 0 && measured[index - 1].status !== segment.status);

  const ticks = Array.from({ length: 5 }, (_, index) => ({
    position: (index / 4) * CHART_WIDTH,
    timestamp: rangeStart + (index / 4) * rangeLength,
  }));

  return (
    <div>
      <p className="mb-2 text-xs text-muted-foreground">
        Last {days} {days === 1 ? "day" : "days"} · {formatAxisTime(rangeStart, days)} – {formatAxisTime(rangeEnd, days)} (UTC)
      </p>
      {intervals.length === 0 ? (
        <p className="rounded-md border bg-slate-50 px-4 py-8 text-center text-sm text-muted-foreground">
          No connection measurements are available for this period.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <div className="relative min-w-[1000px]">
            <svg className="block h-auto w-full" viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} role="img" aria-label="Cloud connection history chart">
              <rect x="0" y={BAR_Y} width={CHART_WIDTH} height={BAR_HEIGHT} className="fill-slate-100" />
              {measured.map((segment) => (
                <rect
                  key={`${segment.start}-${segment.end}-${segment.status}`}
                  x={segment.x0}
                  y={BAR_Y}
                  width={segment.x1 - segment.x0}
                  height={BAR_HEIGHT}
                  className={STATUS_FILL[segment.status]}
                />
              ))}
              {transitions.map((segment) => (
                <path
                  key={`${segment.start}-${segment.status}`}
                  d={segment.status === "online"
                    ? `M ${segment.x0} ${BAR_Y} L ${segment.x0 - 2.5} ${BAR_Y - MARKER_HEIGHT} L ${segment.x0 + 2.5} ${BAR_Y - MARKER_HEIGHT} Z`
                    : `M ${segment.x0} ${BAR_Y + BAR_HEIGHT} L ${segment.x0 - 2.5} ${BAR_Y + BAR_HEIGHT + MARKER_HEIGHT} L ${segment.x0 + 2.5} ${BAR_Y + BAR_HEIGHT + MARKER_HEIGHT} Z`}
                  className="fill-slate-600"
                />
              ))}
              {ticks.map((tick) => (
                <g key={tick.position}>
                  <line x1={tick.position} x2={tick.position} y1={AXIS_Y - 14} y2={AXIS_Y - 9} className="stroke-slate-300" />
                  <text
                    x={tick.position}
                    y={AXIS_Y}
                    textAnchor={tick.position === 0 ? "start" : tick.position === CHART_WIDTH ? "end" : "middle"}
                    className="fill-slate-500 text-[10px]"
                  >
                    {formatAxisTime(tick.timestamp, days)}
                  </text>
                </g>
              ))}
            </svg>
            <TooltipProvider delayDuration={100}>
              {transitions.map((segment) => (
                <Tooltip key={`${segment.start}-${segment.status}`}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Status change to ${STATUS_LABEL[segment.status]} at ${formatDetailTime(segment.start)} UTC`}
                      className="absolute -translate-x-1/2 cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                      style={{
                        left: `${(segment.x0 / CHART_WIDTH) * 100}%`,
                        width: "1.6%",
                        top: `${((segment.status === "online" ? BAR_Y - MARKER_HEIGHT : BAR_Y + BAR_HEIGHT) / CHART_HEIGHT) * 100}%`,
                        height: `${(MARKER_HEIGHT / CHART_HEIGHT) * 100}%`,
                      }}
                    />
                  </TooltipTrigger>
                  <TooltipContent className="whitespace-normal bg-blue-600 text-white">
                    {STATUS_LABEL[segment.status]} · {formatDetailTime(segment.start)} UTC
                  </TooltipContent>
                </Tooltip>
              ))}
            </TooltipProvider>
          </div>
        </div>
      )}
    </div>
  );
}

function CloudConnectionHistory({ deviceId }: { deviceId: string }) {
  const [days, setDays] = useState<ConnectionHistoryRangeDays>(1);
  const query = useGetDeviceConnectionHistory(deviceId, days);

  function selectRange(nextDays: ConnectionHistoryRangeDays) {
    setDays(nextDays);
  }

  return (
    <section aria-labelledby="cloud-history-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <h3 id="cloud-history-heading" className="text-sm font-semibold">Cloud Connection History</h3>
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Cloud connection history information"
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full text-blue-600 hover:bg-blue-50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <InfoCircledIcon className="h-4 w-4" aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-sm whitespace-normal bg-blue-600 text-white">
                {query.data?.disclaimer ?? "Connection status is estimated from received device metrics."}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <div className="inline-flex rounded-md border p-0.5" aria-label="Connection history time range">
          {RANGES.map(({ days: rangeDays, label }) => (
            <button
              key={rangeDays}
              type="button"
              onClick={() => selectRange(rangeDays)}
              aria-pressed={days === rangeDays}
              className={`rounded px-2 py-1 text-xs ${days === rangeDays ? "bg-blue-50 font-semibold text-blue-700" : "text-muted-foreground hover:bg-slate-50"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {query.isPending ? (
        <LoadingState label="Loading cloud connection history..." />
      ) : query.isError ? (
        <InlineAlert>Could not load cloud connection history: {getErrorMessage(query.error)}</InlineAlert>
      ) : query.data ? (
        <ConnectionChart history={query.data} days={days} />
      ) : (
        <ErrorState title="Cloud connection history unavailable" />
      )}
    </section>
  );
}

export default function DeviceMonitoring({ deviceId }: { deviceId: string }) {
  return (
    <DevicePanel title="Device Monitoring">
      <div className="space-y-6">
        <ResourceUsage deviceId={deviceId} />
        <CloudConnectionHistory deviceId={deviceId} />
      </div>
    </DevicePanel>
  );
}
