import test from "node:test";
import assert from "node:assert/strict";
import {
  OrderflowStore,
  parseRecording,
  validateEvent,
  valueArea,
  markImbalances,
  emptyLevel,
  parseWorkspace,
  validateDrawing,
  validateChartOptions,
} from "../src/index.js";
import type { FlowEvent } from "../src/types.js";
const start = Date.UTC(2026, 10, 30, 3, 45);
const trades: FlowEvent[] = [
  {
    id: "b",
    ts: start,
    type: "book",
    bids: [
      [100, 100],
      [99, 50],
    ],
    asks: [
      [101, 200],
      [102, 100],
    ],
  },
  {
    id: "t1",
    ts: start + 100,
    type: "trade",
    price: 101,
    size: 10,
    side: "buy",
  },
  {
    id: "t2",
    ts: start + 200,
    type: "trade",
    price: 100,
    size: 5,
    side: "sell",
  },
  {
    id: "t3",
    ts: start + 300,
    type: "trade",
    price: 100,
    size: 2,
    side: "unknown",
  },
  {
    id: "t4",
    ts: start + 1100,
    type: "trade",
    price: 102,
    size: 4,
    side: "buy",
  },
  { id: "g", ts: start + 2000, type: "gap", reason: "Missing capture" },
  {
    id: "t5",
    ts: start + 2100,
    type: "trade",
    price: 101,
    size: 3,
    side: "sell",
  },
  {
    id: "b2",
    ts: start + 3000,
    type: "book",
    bids: [[101, 20]],
    asks: [[102, 30]],
  },
];
function store() {
  const s = new OrderflowStore(0.5);
  s.setData(trades);
  return s;
}
test("hand-computed volume, delta, VWAP and CVD extrema are conserved", () => {
  const f = store().snapshot({ until: start + 1100, intervalMs: 1000 });
  assert.equal(f.volume, 21);
  assert.equal(f.delta, 9);
  assert.equal(f.classifiedVolume, 19);
  assert.equal(
    f.profile.reduce((s, l) => s + l.volume, 0),
    21,
  );
  assert.equal(f.bars[0].delta, 5);
  assert.equal(f.bars[0].cvdOpen, 0);
  assert.equal(f.bars[0].cvdHigh, 10);
  assert.equal(f.bars[0].cvdLow, 0);
  assert.equal(f.bars[0].cvdClose, 5);
  assert.equal(f.bars[1].cvdOpen, 5);
  assert.equal(f.bars[1].cvdClose, 9);
  assert.equal(f.bars[0].vwap, (101 * 10 + 100 * 7) / 17);
});
test("snapshot cutoff excludes future events, including depth; same-time groups are atomic", () => {
  const s = store();
  s.append([
    {
      id: "same1",
      ts: start + 3000,
      type: "trade",
      price: 101,
      size: 1,
      side: "buy",
    },
    {
      id: "same2",
      ts: start + 3000,
      type: "trade",
      price: 102,
      size: 1,
      side: "sell",
    },
  ]);
  const f = s.snapshot({ until: start + 3000 });
  assert.equal(f.events, trades.length + 2);
  assert.equal(s.snapshot({ until: start + 100 }).volume, 10);
  assert.ok(
    s.snapshot({ until: start + 100 }).tape.every((t) => t.ts <= start + 100),
  );
});
test("per-bar footprint quantities sum to OHLCV and remain separate from session totals", () => {
  const f = store().snapshot({ intervalMs: 1000 });
  for (const b of f.bars) {
    assert.equal(
      b.levels.reduce((s, l) => s + l.volume, 0),
      b.volume,
    );
    assert.equal(
      b.levels.reduce((s, l) => s + l.buy - l.sell, 0),
      b.delta,
    );
  }
  assert.equal(f.bars[2].volume, 3);
  assert.equal(f.volume, 24);
});
test("range filtering resets profile, VWAP and CVD while retaining current preceding book", () => {
  const f = store().snapshot({
    from: start + 1000,
    until: start + 1500,
    intervalMs: 1000,
  });
  assert.equal(f.volume, 4);
  assert.equal(f.delta, 4);
  assert.equal(f.bars[0].vwap, 102);
  assert.equal(f.bars[0].cvdOpen, 0);
  assert.equal(f.book!.id, "b");
  assert.equal(f.bookAgeMs, 1500);
});
test("known gap invalidates depth until a new snapshot; trades do not repair it", () => {
  const s = store();
  assert.equal(s.snapshot({ until: start + 2100 }).book, null);
  assert.equal(s.snapshot({ until: start + 2100 }).gaps, 1);
  assert.equal(s.snapshot({ until: start + 3000 }).book!.id, "b2");
  assert.equal(s.snapshot({ until: start + 6000 }).book, null);
});
test("heatmap is cursor-bounded and does not carry depth across gaps or stale periods", () => {
  const cols = store().heatmap(start, start + 3000, 4);
  assert.equal(cols[0].bids[0][0], 100);
  assert.deepEqual(cols[2].bids, []);
  assert.equal(cols[3].bids[0][0], 101);
  assert.throws(() => store().heatmap(start, start - 1));
});
test("streaming batches are atomic and replay-equivalent", () => {
  const s = new OrderflowStore(0.5);
  s.append(trades.slice(0, 4));
  s.append(trades.slice(4));
  assert.deepEqual(s.snapshot(), store().snapshot());
  const before = s.exportEvents();
  assert.throws(() =>
    s.append([
      {
        id: "ok",
        ts: start + 4000,
        type: "trade",
        price: 1,
        size: 1,
        side: "buy",
      },
      {
        id: "bad",
        ts: start + 4001,
        type: "trade",
        price: -1,
        size: 1,
        side: "buy",
      },
    ]),
  );
  assert.deepEqual(s.exportEvents(), before);
  assert.throws(() => s.append({ ...trades[0], id: "old" }));
  assert.throws(() => s.append({ ...trades.at(-1)! }));
});
test("bounded streaming retention evicts oldest events and reports dropped count", () => {
  const s = new OrderflowStore(0.5, 100),
    events = Array.from(
      { length: 240 },
      (_, i): FlowEvent => ({
        id: "t" + i,
        ts: start + i,
        type: "trade",
        price: 100,
        size: 1,
        side: "buy",
      }),
    );
  s.append(events.slice(0, 90));
  s.append(events.slice(90, 200));
  s.append(events.slice(200));
  const f = s.snapshot();
  assert.equal(s.size, 100);
  assert.equal(f.dropped, 140);
  assert.equal(f.volume, 100);
  assert.equal(s.start, start + 140);
  assert.equal(s.exportEvents()[0].id, "t140");
});
test("value area uses contiguous expansion, lower-price POC and lower-side ties deterministically", () => {
  const rows = [
    { price: 99, volume: 10 },
    { price: 100, volume: 40 },
    { price: 101, volume: 20 },
    { price: 102, volume: 30 },
  ];
  assert.deepEqual(valueArea(rows, 0.7), { poc: 100, low: 100, high: 102 });
  assert.deepEqual(
    valueArea(
      [
        { price: 99, volume: 5 },
        { price: 100, volume: 5 },
      ],
      0.7,
    ),
    { poc: 99, low: 99, high: 100 },
  );
  assert.deepEqual(valueArea([]), { poc: null, low: null, high: null });
  assert.throws(() => valueArea(rows, 0));
});
test("diagonal imbalances compare adjacent prices; stacked flags require consecutive bins", () => {
  const rows = [100, 101, 102, 104].map((p) => ({
    ...emptyLevel(p),
    buy: 300,
    sell: 20,
    volume: 320,
  }));
  markImbalances(rows, 1, 3, 100, 3);
  assert.ok(rows.slice(0, 3).every((l) => l.buyImbalance && l.stackedBuy));
  assert.equal(rows[3].buyImbalance, true);
  assert.equal(rows[3].stackedBuy, false);
  assert.ok(rows.every((l) => !l.sellImbalance));
});
test("unknown opposite volume suppresses diagonal classification; zero opposite alone is allowed", () => {
  const rows = [
    { ...emptyLevel(99), unknown: 5, volume: 5 },
    { ...emptyLevel(100), buy: 300, volume: 300 },
    { ...emptyLevel(101), buy: 300, volume: 300 },
  ];
  markImbalances(rows, 1, 3, 100, 2);
  assert.equal(rows[1].buyImbalance, false);
  assert.equal(rows[2].buyImbalance, true);
  assert.equal(rows[2].stackedBuy, false);
});
test("price grouping uses nearest-tick multiples and preserves unknown volume", () => {
  const f = store().snapshot({ priceStep: 1 });
  assert.equal(
    f.profile.reduce((s, l) => s + l.unknown, 0),
    2,
  );
  assert.equal(
    f.profile.reduce((s, l) => s + l.volume, 0),
    24,
  );
  assert.throws(() => store().snapshot({ priceStep: 0.7 }));
  assert.throws(() => store().snapshot({ stackedLevels: 2.5 }));
  assert.throws(() => store().snapshot({ intervalMs: 0 }));
});
test("event schema rejects crossed/unsorted books, nonfinite and fractional timestamps", () => {
  for (const v of [
    { ...trades[0], asks: [[99, 5]] },
    {
      ...trades[0],
      bids: [
        [100, 5],
        [100, 1],
      ],
    },
    { ...trades[1], size: Infinity },
    { ...trades[1], ts: start + 0.1 },
    { ...trades[1], side: "inferred" },
  ])
    assert.throws(() => validateEvent(v));
  assert.throws(() => new OrderflowStore(0));
  assert.throws(() => new OrderflowStore(1, 99));
});
test("recording parser strips arbitrary fields, is defensive, and rejects duplicate/unsorted rows", () => {
  const input = {
    version: 1,
    symbol: "TEST",
    currency: "INR",
    tickSize: 0.5,
    synthetic: true,
    source: "Synthetic",
    events: trades,
    api_key: "unused",
  };
  const r = parseRecording(input);
  assert.equal("api_key" in r, false);
  r.events.length = 0;
  assert.equal(trades.length, 8);
  assert.throws(() =>
    parseRecording({ ...input, events: [trades[1], trades[0]] }),
  );
  assert.throws(() =>
    parseRecording({ ...input, events: [trades[0], trades[0]] }),
  );
  const s = store(),
    out = s.exportEvents();
  out.length = 0;
  assert.equal(s.size, 8);
});
test("empty store and empty range return explicit nulls rather than fabricated prices", () => {
  const s = new OrderflowStore(0.5),
    f = s.snapshot();
  assert.equal(f.lastPrice, null);
  assert.equal(f.poc, null);
  assert.equal(f.book, null);
  assert.deepEqual(f.bars, []);
  assert.equal(
    store().snapshot({ from: start + 500, until: start + 1000 }).lastPrice,
    null,
  );
});

test("workspace roundtrip validates settings, drawings and analytics before restoration", () => {
  const recording = {
    version: 1,
    symbol: "TEST",
    currency: "INR",
    tickSize: 0.5,
    synthetic: true,
    source: "Synthetic",
    events: trades,
  };
  const s = store();
  const input = {
    version: 1,
    recording,
    cursor: s.end,
    analytics: s.snapshot().options,
    chart: validateChartOptions({ mode: "heatmap", theme: "light" }),
    drawings: [{ id: "level", type: "horizontal", price: 100 }],
  };
  const w = parseWorkspace(JSON.stringify(input));
  assert.equal(w.chart.mode, "heatmap");
  assert.equal(w.chart.theme, "light");
  assert.equal(w.drawings.length, 1);
  assert.throws(() =>
    parseWorkspace({
      ...input,
      drawings: [{ id: "bad", type: "horizontal", price: -1 }],
    }),
  );
  assert.throws(() => parseWorkspace({ ...input, chart: { barCount: 0 } }));
  assert.throws(() =>
    validateDrawing({ id: "x", type: "horizontal", price: NaN }),
  );
  assert.throws(() => validateChartOptions({ profile: "yes" as any }));
});
