import type { Recording, FlowOptions, ChartOptions, Drawing } from "./types.js";
import { parseRecording, number } from "./validate.js";
import { OrderflowStore } from "./store.js";
import { validateChartOptions, validateDrawing } from "./options.js";
export interface Workspace {
  version: 1;
  recording: Recording;
  cursor: number;
  analytics: FlowOptions;
  chart: ChartOptions;
  drawings: Drawing[];
}
export function parseWorkspace(raw: unknown): Workspace {
  if (typeof raw === "string") {
    if (raw.length > 30000000) throw Error("Workspace exceeds 30 MB");
    raw = JSON.parse(raw);
  }
  if (!raw || typeof raw !== "object") throw Error("Invalid workspace");
  const w = raw as Record<string, unknown>;
  if (w.version !== 1) throw Error("Unsupported workspace version");
  const recording = parseRecording(w.recording),
    s = new OrderflowStore(recording.tickSize);
  s.setData(recording.events);
  const cursor = number(w.cursor, "workspace cursor", s.start, s.end);
  if (
    !w.analytics ||
    typeof w.analytics !== "object" ||
    !w.chart ||
    typeof w.chart !== "object"
  )
    throw Error("Missing workspace settings");
  const input = w.analytics as Record<string, unknown>,
    a: Partial<FlowOptions> = {};
  for (const k of [
    "intervalMs",
    "priceStep",
    "imbalanceRatio",
    "minImbalanceVolume",
    "stackedLevels",
    "valueAreaPercent",
    "staleMs",
    "from",
  ] as const)
    if (k in input) a[k] = input[k] as number;
  const analytics = s.snapshot({ ...a, until: cursor }).options,
    chart = validateChartOptions(w.chart as Partial<ChartOptions>);
  if (!Array.isArray(w.drawings) || w.drawings.length > 100)
    throw Error("Invalid drawing list");
  const drawings = w.drawings.map((v) => validateDrawing(v)),
    ids = new Set(drawings.map((d) => d.id));
  if (ids.size !== drawings.length) throw Error("Duplicate drawing ID");
  return { version: 1, recording, cursor, analytics, chart, drawings };
}
