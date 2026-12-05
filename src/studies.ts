import type { Candle } from "./types.js";
/** EMA20, RSI14, ADX14 and Supertrend(10,3), calculated only from supplied bars. Last bar may be partial. */
export function studies(bars: Candle[]): Candle[] {
  let ema = 0,
    gain = 0,
    loss = 0,
    tr14 = 0,
    plus14 = 0,
    minus14 = 0,
    adx = 0,
    dxSum = 0,
    atr10 = 0,
    upper = 0,
    lower = 0,
    trend = 1;
  return bars.map((b, i) => {
    const prev = bars[i - 1];
    ema = i ? (b.close * 2) / 21 + (ema * 19) / 21 : b.close;
    let rsi: number | null = null,
      ad: number | null = null,
      st: number | null = null;
    const tr = prev
      ? Math.max(
          b.high - b.low,
          Math.abs(b.high - prev.close),
          Math.abs(b.low - prev.close),
        )
      : b.high - b.low;
    if (i < 10) atr10 += tr;
    else atr10 = (atr10 * 9 + tr) / 10;
    if (i === 9) atr10 /= 10;
    if (i >= 9) {
      const bu = (b.high + b.low) / 2 + 3 * atr10,
        bl = (b.high + b.low) / 2 - 3 * atr10;
      const pu = upper,
        pl = lower;
      upper = i === 9 || bu < pu || prev.close > pu ? bu : pu;
      lower = i === 9 || bl > pl || prev.close < pl ? bl : pl;
      if (i > 9) {
        if (trend === -1 && b.close > upper) trend = 1;
        else if (trend === 1 && b.close < lower) trend = -1;
      }
      st = trend === 1 ? lower : upper;
    }
    if (prev) {
      const change = b.close - prev.close,
        up = b.high - prev.high,
        down = prev.low - b.low;
      const p = up > down && up > 0 ? up : 0,
        m = down > up && down > 0 ? down : 0;
      if (i <= 14) {
        gain += Math.max(change, 0);
        loss += Math.max(-change, 0);
        tr14 += tr;
        plus14 += p;
        minus14 += m;
        if (i === 14) {
          gain /= 14;
          loss /= 14;
        }
      } else {
        gain = (gain * 13 + Math.max(change, 0)) / 14;
        loss = (loss * 13 + Math.max(-change, 0)) / 14;
        tr14 = tr14 - tr14 / 14 + tr;
        plus14 = plus14 - plus14 / 14 + p;
        minus14 = minus14 - minus14 / 14 + m;
      }
      if (i >= 14) {
        rsi =
          gain === 0 && loss === 0
            ? 50
            : loss === 0
              ? 100
              : 100 - 100 / (1 + gain / loss);
        const sum = plus14 + minus14,
          dx = sum ? (100 * Math.abs(plus14 - minus14)) / sum : 0;
        if (i <= 27) {
          dxSum += dx;
          if (i === 27) adx = dxSum / 14;
        } else adx = (adx * 13 + dx) / 14;
        if (i >= 27) ad = adx;
      }
    }
    return { ...b, ema, rsi, adx: ad, supertrend: st };
  });
}
