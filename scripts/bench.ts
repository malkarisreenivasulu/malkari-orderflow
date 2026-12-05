import { OrderflowStore } from "../src/index.js";
import type { FlowEvent } from "../src/types.js";
const start = Date.UTC(2026, 10, 30, 3, 45),
  rows: FlowEvent[] = Array.from({ length: 100000 }, (_, i) => ({
    id: "t" + i,
    ts: start + i * 10,
    type: "trade",
    price: 1000 + Math.round(Math.sin(i / 300) * 50) / 10,
    size: 1 + (i % 300),
    side: i % 17 === 0 ? "unknown" : i % 3 ? "buy" : "sell",
  }));
const store = new OrderflowStore(0.05);
const append = [];
for (let i = 0; i < rows.length; i += 1000) {
  const t = performance.now();
  store.append(rows.slice(i, i + 1000));
  append.push(performance.now() - t);
}
const frames = [];
for (let i = 0; i < 30; i++) {
  const t = performance.now();
  store.snapshot({
    priceStep: 0.5,
    until: start + ((rows.length - 1) * 10 * i) / 29,
  });
  frames.push(performance.now() - t);
}
const summary = (a: number[]) => {
  a.sort((x, y) => x - y);
  return {
    p50_ms: +a[Math.floor(a.length * 0.5)].toFixed(3),
    p95_ms: +a[Math.floor(a.length * 0.95)].toFixed(3),
    max_ms: +a.at(-1)!.toFixed(3),
  };
};
console.log(
  JSON.stringify(
    {
      events: store.size,
      append_1000: summary(append),
      snapshot: summary(frames),
      runtime: process.version,
      note: "Synthetic local Node computation timings, not rendering FPS, feed latency or comparative platform claims.",
    },
    null,
    2,
  ),
);
