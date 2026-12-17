import { X } from "lucide-react";

export interface Sample {
  t: number;
  v: number;
}

export interface WatchedItem {
  nodeId: string;
  label: string;
  samples: Sample[];
}

export const MAX_WATCHED = 5;
export const MAX_SAMPLES = 300;

const COLORS = ["#2563eb", "#dc2626", "#16a34a", "#d97706", "#9333ea"];
const W = 400;
const H = 90;

function Sparkline({ samples, color }: { samples: Sample[]; color: string }) {
  if (samples.length < 2) {
    return <div className="flex h-[90px] items-center justify-center text-xs text-gray-400">Waiting for data…</div>;
  }
  const t0 = samples[0].t;
  const tSpan = samples[samples.length - 1].t - t0 || 1;
  const values = samples.map((s) => s.v);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const vSpan = max - min || 1;
  const pad = 4;
  const points = samples
    .map((s) => {
      const x = ((s.t - t0) / tSpan) * W;
      const y = H - pad - ((s.v - min) / vSpan) * (H - 2 * pad);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[90px] w-full rounded bg-white border">
      <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="#e5e7eb" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

interface Props {
  items: WatchedItem[];
  onRemove: (nodeId: string) => void;
}

/** Live charts for the watched numeric nodes; samples live in memory only. */
export function WatchPanel({ items, onRemove }: Props) {
  return (
    <div className="p-4 border rounded">
      <h3 className="text-lg font-semibold mb-2">
        Live Watch <span className="text-sm font-normal text-gray-500">({items.length}/{MAX_WATCHED}, polled every 1 s)</span>
      </h3>
      {items.length === 0 ? (
        <div className="text-sm text-gray-500">Select a numeric variable and add it to the chart.</div>
      ) : (
        <div className="grid grid-cols-1 gap-3 2xl:grid-cols-2">
          {items.map((item, i) => {
            const color = COLORS[i % COLORS.length];
            const values = item.samples.map((s) => s.v);
            const last = values.length ? values[values.length - 1] : undefined;
            const spanSec = item.samples.length > 1 ? Math.round((item.samples[item.samples.length - 1].t - item.samples[0].t) / 1000) : 0;
            return (
              <div key={item.nodeId} className="rounded border p-2">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium" style={{ color }}>{item.label}</div>
                    <div className="truncate text-xs text-gray-500">{item.nodeId}</div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${item.label} from chart`}
                    className="rounded p-1 text-gray-500 hover:bg-gray-100"
                    onClick={() => onRemove(item.nodeId)}
                  >
                    <X size={14} />
                  </button>
                </div>
                <Sparkline samples={item.samples} color={color} />
                <div className="mt-1 flex justify-between text-xs text-gray-600">
                  <span>now: <b>{last ?? "–"}</b></span>
                  <span>min: {values.length ? Math.min(...values) : "–"}</span>
                  <span>max: {values.length ? Math.max(...values) : "–"}</span>
                  <span>{spanSec}s</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
