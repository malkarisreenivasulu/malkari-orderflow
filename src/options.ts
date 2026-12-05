import type { ChartOptions, Drawing } from "./types.js";
export const defaultChartOptions: ChartOptions = {
  mode: "footprint",
  barCount: 14,
  crosshair: true,
  vwap: false,
  ema: false,
  profile: true,
  bubbles: true,
  largeTradeSize: 250,
  drawingTool: "inspect",
  theme: "dark",
};
export function validateChartOptions(
  input: Partial<ChartOptions>,
  base = defaultChartOptions,
): ChartOptions {
  const keys = Object.keys(defaultChartOptions) as (keyof ChartOptions)[];
  const next = { ...base };
  for (const k of keys) if (k in input) (next as any)[k] = input[k];
  if (
    !["footprint", "heatmap", "candles"].includes(next.mode) ||
    !["dark", "light"].includes(next.theme) ||
    !["inspect", "horizontal", "trend"].includes(next.drawingTool) ||
    !Number.isInteger(next.barCount) ||
    next.barCount < 4 ||
    next.barCount > 300 ||
    !Number.isFinite(next.largeTradeSize) ||
    next.largeTradeSize <= 0 ||
    ["crosshair", "vwap", "ema", "profile", "bubbles"].some(
      (k) => typeof (next as any)[k] !== "boolean",
    )
  )
    throw Error("Invalid chart options");
  return next;
}
export function validateDrawing(d: Drawing): Drawing {
  if (!d || typeof d.id !== "string" || !d.id.trim() || d.id.length > 100)
    throw Error("Invalid drawing ID");
  const valid = (v: number) => Number.isFinite(v) && v > 0;
  if (d.type === "horizontal") {
    if (!valid(d.price)) throw Error("Invalid horizontal price");
    return { id: d.id, type: d.type, price: d.price };
  }
  if (d.type === "trend") {
    if (![d.time1, d.time2, d.price1, d.price2].every(valid))
      throw Error("Invalid trend coordinates");
    return {
      id: d.id,
      type: d.type,
      time1: d.time1,
      price1: d.price1,
      time2: d.time2,
      price2: d.price2,
    };
  }
  throw Error("Unknown drawing type");
}
