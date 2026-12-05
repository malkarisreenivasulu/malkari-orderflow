import type { FlowEvent, Recording, Level } from "./types.js";
export function number(v: unknown, label: string, min = 0, max = 1e12): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max)
    throw Error("Invalid " + label);
  return v;
}
export function text(v: unknown, label: string, max = 120): string {
  if (typeof v !== "string" || !v.trim() || v.length > max)
    throw Error("Invalid " + label);
  return v;
}
export function validateEvent(raw: unknown): FlowEvent {
  if (!raw || typeof raw !== "object") throw Error("Expected event object");
  const e = raw as Record<string, unknown>,
    id = text(e.id, "event ID", 100),
    ts = number(e.ts, "timestamp", 946684800000, 4102444800000);
  if (!Number.isSafeInteger(ts))
    throw Error("Timestamp must be integer UTC milliseconds");
  if (e.type === "gap")
    return { id, ts, type: "gap", reason: text(e.reason, "gap reason", 500) };
  if (e.type === "trade") {
    if (!["buy", "sell", "unknown"].includes(String(e.side)))
      throw Error("Invalid aggressor");
    return {
      id,
      ts,
      type: "trade",
      price: number(e.price, "price", 0.000001),
      size: number(e.size, "size", 0.000001, 1e9),
      side: e.side as "buy" | "sell" | "unknown",
    };
  }
  if (e.type !== "book") throw Error("Unknown event type");
  const levels = (v: unknown, bid: boolean): Level[] => {
    if (!Array.isArray(v) || !v.length || v.length > 50)
      throw Error("Expected 1–50 depth levels");
    let prev = bid ? Infinity : -Infinity;
    return v.map((l) => {
      if (!Array.isArray(l) || l.length !== 2)
        throw Error("Expected [price,quantity]");
      const p = number(l[0], "book price", 0.000001),
        q = number(l[1], "book quantity", 0.000001, 1e9);
      if (bid ? p >= prev : p <= prev)
        throw Error("Depth must be ordered, unique, best first");
      prev = p;
      return [p, q];
    });
  };
  const bids = levels(e.bids, true),
    asks = levels(e.asks, false);
  if (bids[0][0] >= asks[0][0]) throw Error("Crossed or locked book");
  return { id, ts, type: "book", bids, asks };
}
export function validateEvents(raw: unknown, max = 200000): FlowEvent[] {
  if (!Array.isArray(raw) || raw.length > max)
    throw Error(`Expected at most ${max} events`);
  const events = raw.map(validateEvent),
    ids = new Set<string>();
  let ts = 0;
  for (const e of events) {
    if (ids.has(e.id)) throw Error("Duplicate event ID");
    if (e.ts < ts) throw Error("Events must be chronological");
    ids.add(e.id);
    ts = e.ts;
  }
  return events;
}
export function parseRecording(raw: unknown): Recording {
  if (typeof raw === "string") {
    if (raw.length > 30000000)
      throw Error("Recording exceeds 30 MB text limit");
    raw = JSON.parse(raw);
  }
  if (!raw || typeof raw !== "object") throw Error("Expected recording");
  const r = raw as Record<string, unknown>;
  if (r.version !== 1 || typeof r.synthetic !== "boolean")
    throw Error("Expected version 1 and explicit synthetic flag");
  return {
    version: 1,
    symbol: text(r.symbol, "symbol", 80),
    currency: text(r.currency, "currency", 8),
    tickSize: number(r.tickSize, "tick size", 0.000001, 1e5),
    synthetic: r.synthetic,
    source: text(r.source, "source", 500),
    events: validateEvents(r.events),
  };
}
