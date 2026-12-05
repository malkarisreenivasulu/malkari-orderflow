import type {
  FlowEvent,
  FlowOptions,
  FlowFrame,
  FlowBar,
  FlowLevel,
} from "./types.js";
import { validateEvents, number } from "./validate.js";
import { valueArea, markImbalances, emptyLevel } from "./analytics.js";
import { studies } from "./studies.js";
export class OrderflowStore {
  private data: FlowEvent[] = [];
  private head = 0;
  private ids = new Set<string>();
  private dropped = 0;
  readonly tickSize: number;
  readonly capacity: number;
  constructor(tickSize: number, capacity = 100000) {
    this.tickSize = number(tickSize, "tick size", 0.000001, 1e5);
    if (!Number.isInteger(capacity) || capacity < 100 || capacity > 200000)
      throw Error("Capacity must be 100–200000");
    this.capacity = capacity;
  }
  get size() {
    return this.data.length - this.head;
  }
  get start() {
    return this.data[this.head]?.ts ?? 0;
  }
  get end() {
    return this.data.at(-1)?.ts ?? 0;
  }
  setData(raw: unknown) {
    const next = validateEvents(raw);
    const drop = Math.max(0, next.length - this.capacity);
    this.data = next.slice(drop);
    this.head = 0;
    this.ids = new Set(this.data.map((e) => e.id));
    this.dropped = drop;
  }
  append(raw: FlowEvent | FlowEvent[]) {
    const batch = validateEvents(Array.isArray(raw) ? raw : [raw]);
    if (batch.length && batch[0].ts < this.end)
      throw Error("Out-of-order append");
    if (batch.some((e) => this.ids.has(e.id)))
      throw Error("Duplicate resident event ID");
    for (const e of batch) {
      this.data.push(e);
      this.ids.add(e.id);
    }
    const drop = Math.max(0, this.size - this.capacity);
    for (let i = 0; i < drop; i++) this.ids.delete(this.data[this.head++].id);
    this.dropped += drop;
    if (this.head >= this.capacity) {
      this.data = this.data.slice(this.head);
      this.head = 0;
    }
  }
  exportEvents() {
    return structuredClone(this.data.slice(this.head));
  }
  snapshot(overrides: Partial<FlowOptions> = {}): FlowFrame {
    const o: FlowOptions = {
      intervalMs: 10000,
      priceStep: this.tickSize,
      imbalanceRatio: 3,
      minImbalanceVolume: 50,
      stackedLevels: 3,
      valueAreaPercent: 0.7,
      staleMs: 2000,
      ...overrides,
    };
    number(o.intervalMs, "interval", 1000, 3600000);
    number(o.priceStep, "price step", this.tickSize, 1e6);
    number(o.imbalanceRatio, "imbalance ratio", 1.01, 100);
    number(o.minImbalanceVolume, "minimum volume", 0.000001, 1e12);
    number(o.stackedLevels, "stack size", 2, 20);
    number(o.valueAreaPercent, "value-area fraction", 0.01, 1);
    number(o.staleMs, "stale threshold", 1, 60000);
    if (
      !Number.isInteger(o.intervalMs) ||
      !Number.isInteger(o.stackedLevels) ||
      Math.abs(
        o.priceStep / this.tickSize - Math.round(o.priceStep / this.tickSize),
      ) > 1e-7
    )
      throw Error("Invalid interval, stack or tick grouping");
    const ts =
        o.until === undefined
          ? this.end
          : number(o.until, "cursor", 0, 4102444800000),
      from =
        o.from === undefined
          ? this.start
          : number(o.from, "range start", 0, 4102444800000);
    if (from > ts) throw Error("Range start exceeds cursor");
    let events = 0,
      volume = 0,
      classifiedVolume = 0,
      delta = 0,
      lastPrice: number | null = null,
      pv = 0,
      gaps = 0,
      book: FlowFrame["book"] = null,
      valid = false;
    const bars: FlowBar[] = [],
      maps: Map<number, FlowLevel>[] = [],
      profile = new Map<number, FlowLevel>(),
      tape: FlowFrame["tape"] = [];
    for (
      let eventIndex = this.head;
      eventIndex < this.data.length;
      eventIndex++
    ) {
      const e = this.data[eventIndex];
      if (e.ts > ts) break;
      if (e.type === "book") {
        book = e;
        valid = true;
      }
      if (e.type === "gap") {
        valid = false;
        if (e.ts >= from) gaps++;
      }
      if (e.ts < from) continue;
      events++;
      if (e.type !== "trade") continue;
      lastPrice = e.price;
      volume += e.size;
      pv += e.price * e.size;
      if (e.side !== "unknown") {
        classifiedVolume += e.size;
        delta += e.side === "buy" ? e.size : -e.size;
      }
      tape.push(e);
      if (tape.length > 100) tape.shift();
      const time = Math.floor(e.ts / o.intervalMs) * o.intervalMs;
      let b = bars.at(-1);
      if (!b || b.time !== time) {
        const before =
          delta - (e.side === "buy" ? e.size : e.side === "sell" ? -e.size : 0);
        b = {
          time,
          open: e.price,
          high: e.price,
          low: e.price,
          close: e.price,
          volume: 0,
          buy: 0,
          sell: 0,
          unknown: 0,
          vwap: 0,
          ema: 0,
          rsi: null,
          adx: null,
          supertrend: null,
          levels: [],
          delta: 0,
          cvdOpen: before,
          cvdHigh: before,
          cvdLow: before,
          cvdClose: before,
          poc: e.price,
          valueAreaHigh: e.price,
          valueAreaLow: e.price,
        };
        bars.push(b);
        maps.push(new Map());
      }
      b.high = Math.max(b.high, e.price);
      b.low = Math.min(b.low, e.price);
      b.close = e.price;
      b.volume += e.size;
      b[e.side] += e.size;
      b.vwap = pv / volume;
      b.delta = b.buy - b.sell;
      b.cvdHigh = Math.max(b.cvdHigh, delta);
      b.cvdLow = Math.min(b.cvdLow, delta);
      b.cvdClose = delta;
      const key = Math.round(e.price / o.priceStep);
      if (!Number.isSafeInteger(key))
        throw Error(
          "Price bin exceeds safe integer precision; increase priceStep",
        );
      for (const map of [profile, maps.at(-1)!]) {
        const l = map.get(key) ?? emptyLevel(key * o.priceStep);
        l[e.side] += e.size;
        l.volume += e.size;
        map.set(key, l);
      }
    }
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      b.levels = markImbalances(
        [...maps[i].values()].sort((a, b) => a.price - b.price),
        o.priceStep,
        o.imbalanceRatio,
        o.minImbalanceVolume,
        o.stackedLevels,
      );
      const va = valueArea(b.levels, o.valueAreaPercent);
      b.poc = va.poc!;
      b.valueAreaLow = va.low!;
      b.valueAreaHigh = va.high!;
    }
    const result = studies(bars) as FlowBar[],
      rows = [...profile.values()].sort((a, b) => a.price - b.price),
      va = valueArea(rows, o.valueAreaPercent),
      age = book ? ts - book.ts : null;
    valid = valid && age !== null && age <= o.staleMs;
    const bids = book?.bids.slice(0, 5).reduce((s, l) => s + l[1], 0) ?? 0,
      asks = book?.asks.slice(0, 5).reduce((s, l) => s + l[1], 0) ?? 0;
    return {
      ts,
      from,
      events,
      dropped: this.dropped,
      bars: result,
      profile: rows,
      poc: va.poc,
      valueAreaLow: va.low,
      valueAreaHigh: va.high,
      volume,
      classifiedVolume,
      delta,
      lastPrice,
      book: valid ? structuredClone(book) : null,
      bookAgeMs: age,
      spread: valid ? book!.asks[0][0] - book!.bids[0][0] : null,
      bookImbalance: valid ? (bids - asks) / (bids + asks) : null,
      gaps,
      tape: structuredClone(tape),
      options: o,
    };
  }
  heatmap(from: number, until: number, columns = 180, staleMs = 2000) {
    if (
      !Number.isFinite(from) ||
      !Number.isFinite(until) ||
      from > until ||
      !Number.isInteger(columns) ||
      columns < 1 ||
      columns > 500 ||
      !Number.isFinite(staleMs) ||
      staleMs < 1 ||
      staleMs > 60000
    )
      throw Error("Invalid heatmap request");
    const out: {
      ts: number;
      bids: [number, number][];
      asks: [number, number][];
    }[] = [];
    let i = this.head,
      b: FlowFrame["book"] = null,
      valid = false;
    for (let n = 0; n < columns; n++) {
      const ts = from + ((until - from) * n) / Math.max(1, columns - 1);
      while (i < this.data.length && this.data[i].ts <= ts) {
        const e = this.data[i++];
        if (e.type === "gap") valid = false;
        if (e.type === "book") {
          b = e;
          valid = true;
        }
      }
      const use = valid && b && ts - b.ts <= staleMs;
      out.push({
        ts,
        bids: use ? b!.bids.map((l) => [...l]) : [],
        asks: use ? b!.asks.map((l) => [...l]) : [],
      });
    }
    return out;
  }
}
