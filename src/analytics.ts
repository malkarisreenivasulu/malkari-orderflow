import type { FlowLevel } from "./types.js";
export function valueArea(
  levels: Pick<FlowLevel, "price" | "volume">[],
  percent = 0.7,
) {
  if (!Number.isFinite(percent) || percent <= 0 || percent > 1)
    throw Error("Invalid value-area percentage");
  if (!levels.length) return { poc: null, low: null, high: null };
  const rows = [...levels].sort((a, b) => a.price - b.price);
  let pivot = 0,
    total = 0;
  for (let i = 0; i < rows.length; i++) {
    total += rows[i].volume;
    if (rows[i].volume > rows[pivot].volume) pivot = i;
  }
  let low = pivot,
    high = pivot,
    covered = rows[pivot].volume;
  while (covered < total * percent && (low > 0 || high < rows.length - 1)) {
    const below = low > 0 ? rows[low - 1].volume : -1,
      above = high < rows.length - 1 ? rows[high + 1].volume : -1;
    if (below >= above) covered += rows[--low].volume;
    else covered += rows[++high].volume;
  }
  return {
    poc: rows[pivot].price,
    low: rows[low].price,
    high: rows[high].price,
  };
}
export function markImbalances(
  levels: FlowLevel[],
  step: number,
  ratio: number,
  min: number,
  stack: number,
) {
  const map = new Map(levels.map((l) => [Math.round(l.price / step), l]));
  for (const [k, l] of map) {
    const below = map.get(k - 1),
      above = map.get(k + 1);
    l.buyImbalance =
      l.buy >= min &&
      (below?.unknown ?? 0) === 0 &&
      (below?.sell ?? 0) * ratio <= l.buy;
    l.sellImbalance =
      l.sell >= min &&
      (above?.unknown ?? 0) === 0 &&
      (above?.buy ?? 0) * ratio <= l.sell;
  }
  const sorted = [...map.keys()].sort((a, b) => a - b);
  for (const side of ["buy", "sell"] as const) {
    let run: number[] = [];
    const finish = () => {
      if (run.length >= stack)
        for (const k of run) {
          const row = map.get(k)!;
          if (side === "buy") row.stackedBuy = true;
          else row.stackedSell = true;
        }
      run = [];
    };
    for (const k of sorted) {
      const row = map.get(k)!;
      if (
        (side === "buy" ? row.buyImbalance : row.sellImbalance) &&
        (run.length === 0 || k === run.at(-1)! + 1)
      )
        run.push(k);
      else {
        finish();
        if (side === "buy" ? row.buyImbalance : row.sellImbalance) run = [k];
      }
    }
    finish();
  }
  return levels;
}
export const emptyLevel = (price: number): FlowLevel => ({
  price,
  buy: 0,
  sell: 0,
  unknown: 0,
  volume: 0,
  buyImbalance: false,
  sellImbalance: false,
  stackedBuy: false,
  stackedSell: false,
});
