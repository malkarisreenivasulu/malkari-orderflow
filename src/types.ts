export type Side = "buy" | "sell" | "unknown";
export type Level = [price: number, quantity: number];
export type FlowEvent = { id: string; ts: number } & (
  | { type: "trade"; price: number; size: number; side: Side }
  | { type: "book"; bids: Level[]; asks: Level[] }
  | { type: "gap"; reason: string }
);
export interface Recording {
  version: 1;
  symbol: string;
  currency: string;
  tickSize: number;
  synthetic: boolean;
  source: string;
  events: FlowEvent[];
}
export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  buy: number;
  sell: number;
  unknown: number;
  vwap: number;
  ema: number;
  rsi: number | null;
  adx: number | null;
  supertrend: number | null;
}
export interface FlowLevel {
  price: number;
  buy: number;
  sell: number;
  unknown: number;
  volume: number;
  buyImbalance: boolean;
  sellImbalance: boolean;
  stackedBuy: boolean;
  stackedSell: boolean;
}
export interface FlowBar extends Candle {
  levels: FlowLevel[];
  delta: number;
  cvdOpen: number;
  cvdHigh: number;
  cvdLow: number;
  cvdClose: number;
  poc: number;
  valueAreaLow: number;
  valueAreaHigh: number;
}
export interface FlowOptions {
  intervalMs: number;
  priceStep: number;
  imbalanceRatio: number;
  minImbalanceVolume: number;
  stackedLevels: number;
  valueAreaPercent: number;
  staleMs: number;
  from?: number;
  until?: number;
}
export interface FlowFrame {
  ts: number;
  from: number;
  events: number;
  dropped: number;
  bars: FlowBar[];
  profile: FlowLevel[];
  poc: number | null;
  valueAreaLow: number | null;
  valueAreaHigh: number | null;
  volume: number;
  classifiedVolume: number;
  delta: number;
  lastPrice: number | null;
  book: Extract<FlowEvent, { type: "book" }> | null;
  bookAgeMs: number | null;
  spread: number | null;
  bookImbalance: number | null;
  gaps: number;
  tape: Extract<FlowEvent, { type: "trade" }>[];
  options: FlowOptions;
}
export type ChartMode = "footprint" | "heatmap" | "candles";
export type Drawing =
  | { id: string; type: "horizontal"; price: number }
  | {
      id: string;
      type: "trend";
      time1: number;
      price1: number;
      time2: number;
      price2: number;
    };
export interface ChartOptions {
  mode: ChartMode;
  barCount: number;
  crosshair: boolean;
  vwap: boolean;
  ema: boolean;
  profile: boolean;
  bubbles: boolean;
  largeTradeSize: number;
  drawingTool: "inspect" | "horizontal" | "trend";
  theme: "dark" | "light";
}
