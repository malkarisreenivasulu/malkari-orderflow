export const scenarios = [
  {
    id: "rotation",
    name: "Two-sided auction",
    description: "A balanced synthetic auction with changing initiative.",
  },
  {
    id: "initiative",
    name: "Initiative buying",
    description: "Synthetic one-sided prints and diagonal imbalances.",
  },
  {
    id: "gap",
    name: "Interrupted recording",
    description: "A known gap invalidates displayed depth.",
  },
];
export function makeRecording(kind = "rotation") {
  const start = Date.UTC(2026, 10, 30, 3, 45),
    tickSize = 0.05,
    events = [];
  let id = 0;
  const put = (e) =>
      events.push({ id: "E" + String(++id).padStart(6, "0"), ...e }),
    round = (p) => Math.round(p / tickSize) * tickSize;
  for (let s = 0; s <= 480; s++) {
    if (kind === "gap" && s === 270)
      put({
        ts: start + s * 1000,
        type: "gap",
        reason:
          "Synthetic capture discontinuity; the next full snapshot arrives at 283 seconds.",
      });
    if (kind === "gap" && s >= 270 && s < 283) continue;
    const mid = round(
        1000 +
          2.3 * Math.sin(s / 37) +
          0.7 * Math.sin(s / 8) +
          (kind === "initiative" ? s * 0.012 : Math.sin(s / 150)),
      ),
      wide = s >= 303 && s <= 320;
    put({
      ts: start + s * 1000,
      type: "book",
      bids: Array.from({ length: 25 }, (_, i) => [
        round(mid - (wide ? 0.25 : 0.05) - i * tickSize),
        Math.round(250 + 800 * (1 + Math.sin(s / 13 + i * 1.7))) *
          (wide ? 0.3 : 1),
      ]),
      asks: Array.from({ length: 25 }, (_, i) => [
        round(mid + (wide ? 0.25 : 0.05) + i * tickSize),
        Math.round(200 + 900 * (1 + Math.cos(s / 17 + i * 1.3))),
      ]),
    });
    for (let j = 0; j < 10; j++) {
      const side =
        (s + j * 3) % 47 === 0
          ? "unknown"
          : kind === "initiative" && s % 60 > 15
            ? "buy"
            : Math.sin(s / 14 + j * 0.5) > 0.1
              ? "buy"
              : "sell";
      put({
        ts: start + s * 1000 + j * 85 + 30,
        type: "trade",
        price: round(mid + (j - 4.5) * 0.12),
        size: 25 + ((s * 31 + j * 43) % 420),
        side,
      });
    }
  }
  return {
    version: 1,
    symbol: "DEMO / NSE",
    currency: "INR",
    tickSize,
    synthetic: true,
    source:
      scenarios.find((c) => c.id === kind).description +
      " All prices, depth and aggressors are generated, not exchange data.",
    events,
  };
}
