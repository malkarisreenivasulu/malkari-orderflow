import type {
  ChartOptions,
  FlowFrame,
  Drawing,
  ChartMode,
  FlowBar,
} from "./types.js";
import { OrderflowStore } from "./store.js";
import { validateChartOptions, validateDrawing } from "./options.js";
const dark = {
  bg: "#10151f",
  grid: "#293244",
  text: "#94a5bd",
  buy: "#65dbc1",
  sell: "#f387a0",
  unknown: "#8893aa",
  line: "#e4bd79",
  label: "#e8edf6",
  blue: "#8baef1",
};
const light = {
  bg: "#f8fafc",
  grid: "#dbe2ed",
  text: "#52627b",
  buy: "#168a77",
  sell: "#be4264",
  unknown: "#7b8699",
  line: "#98681f",
  label: "#15243a",
  blue: "#4168b0",
};
export class OrderflowChart {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private store: OrderflowStore;
  private observer: ResizeObserver;
  private raf = 0;
  private dead = false;
  private frame: FlowFrame | null = null;
  private hover: { x: number; y: number } | null = null;
  private drag: { x: number; offset: number } | null = null;
  private offset = 0;
  private pending: { time: number; price: number } | null = null;
  private drawings: Drawing[] = [];
  private geometry: {
    x: (t: number) => number;
    y: (p: number) => number;
    invX: (x: number) => number;
    invY: (y: number) => number;
    left: number;
    right: number;
    top: number;
    bottom: number;
    width: number;
    height: number;
    from: number;
    to: number;
  } | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch: { distance: number; bars: number } | null = null;
  private options: ChartOptions = {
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
  constructor(
    container: HTMLElement,
    store: OrderflowStore,
    options: Partial<ChartOptions> = {},
  ) {
    if (!container || typeof container.appendChild !== "function")
      throw Error("Expected chart container");
    this.store = store;
    this.canvas = document.createElement("canvas");
    this.canvas.style.cssText =
      "width:100%;height:100%;display:block;touch-action:none";
    this.canvas.setAttribute("role", "img");
    this.canvas.setAttribute(
      "aria-label",
      "Order-flow chart; supporting numeric tables are provided by the host application",
    );
    this.ctx = this.canvas.getContext("2d")!;
    this.setOptions(options);
    container.appendChild(this.canvas);
    this.observer = new ResizeObserver(() => this.schedule());
    this.observer.observe(container);
    this.canvas.addEventListener("pointermove", this.move);
    this.canvas.addEventListener("pointerleave", this.leave);
    this.canvas.addEventListener("pointerdown", this.down);
    this.canvas.addEventListener("pointerup", this.up);
    this.canvas.addEventListener("pointercancel", this.up);
    this.canvas.addEventListener("wheel", this.wheel, { passive: false });
  }
  setOptions(options: Partial<ChartOptions>) {
    this.options = validateChartOptions(options, this.options);
    this.pending = null;
    this.schedule();
  }
  getOptions() {
    return { ...this.options };
  }
  setFrame(frame: FlowFrame) {
    this.frame = frame;
    this.schedule();
  }
  fit() {
    this.offset = 0;
    this.hover = null;
    this.schedule();
  }
  getDrawings() {
    return structuredClone(this.drawings);
  }
  clearDrawings() {
    this.drawings = [];
    this.pending = null;
    this.schedule();
  }
  undoDrawing() {
    this.drawings.pop();
    this.pending = null;
    this.schedule();
  }
  addDrawing(d: Drawing) {
    if (this.drawings.length >= 100) throw Error("Maximum 100 drawings");
    const drawing = validateDrawing(d);
    if (this.drawings.some((x) => x.id === drawing.id))
      throw Error("Duplicate drawing ID");
    this.drawings.push(drawing);
    this.schedule();
  }
  async exportPNG() {
    if (this.dead) throw Error("Chart destroyed");
    this.draw();
    return new Promise<Blob>((resolve, reject) =>
      this.canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error("PNG unavailable"))),
        "image/png",
      ),
    );
  }
  destroy() {
    if (this.dead) return;
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    this.canvas.removeEventListener("pointermove", this.move);
    this.canvas.removeEventListener("pointerleave", this.leave);
    this.canvas.removeEventListener("pointerdown", this.down);
    this.canvas.removeEventListener("pointerup", this.up);
    this.canvas.removeEventListener("pointercancel", this.up);
    this.canvas.removeEventListener("wheel", this.wheel);
    this.canvas.remove();
  }
  private schedule() {
    if (this.dead || this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }
  private move = (e: PointerEvent) => {
    const r = this.canvas.getBoundingClientRect();
    this.hover = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (this.pointers.has(e.pointerId))
      this.pointers.set(e.pointerId, this.hover);
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance > 5)
        this.options.barCount = Math.max(
          4,
          Math.min(
            300,
            Math.round((this.pinch.bars * this.pinch.distance) / distance),
          ),
        );
      this.schedule();
      return;
    }
    if (this.drag && this.geometry) {
      const per =
        (this.geometry.width - this.geometry.left - this.geometry.right) /
        this.options.barCount;
      this.offset = Math.max(
        0,
        Math.min(
          Math.max(0, (this.frame?.bars.length ?? 0) - 4),
          this.drag.offset + Math.round((this.hover.x - this.drag.x) / per),
        ),
      );
    }
    this.schedule();
  };
  private leave = () => {
    if (!this.drag) this.hover = null;
    this.schedule();
  };
  private down = (e: PointerEvent) => {
    if (!this.geometry || !this.frame) return;
    const r = this.canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top,
      g = this.geometry;
    if (x < g.left || x > g.width - g.right || y < g.top || y > g.bottom)
      return;
    if (this.options.drawingTool === "inspect") {
      this.pointers.set(e.pointerId, { x, y });
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = {
          distance: Math.hypot(a.x - b.x, a.y - b.y),
          bars: this.options.barCount,
        };
        this.drag = null;
        this.canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    const price = g.invY(y),
      time = Math.min(this.frame.ts, g.invX(x));
    if (this.options.drawingTool === "horizontal") {
      this.addDrawing({
        id: "drawing-" + Date.now() + "-" + this.drawings.length,
        type: "horizontal",
        price,
      });
    } else if (this.options.drawingTool === "trend") {
      if (!this.pending) this.pending = { price, time };
      else {
        this.addDrawing({
          id: "drawing-" + Date.now() + "-" + this.drawings.length,
          type: "trend",
          time1: this.pending.time,
          price1: this.pending.price,
          time2: time,
          price2: price,
        });
        this.pending = null;
      }
    } else {
      this.drag = { x, offset: this.offset };
      this.canvas.setPointerCapture(e.pointerId);
      const bars = this.frame.bars;
      const selected = bars.find(
        (b) => time >= b.time && time < b.time + this.frame!.options.intervalMs,
      );
      if (selected)
        this.canvas.dispatchEvent(
          new CustomEvent("orderflow:select", {
            detail: { time: selected.time },
            bubbles: true,
          }),
        );
    }
    this.schedule();
  };
  private up = (e: PointerEvent) => {
    this.drag = null;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.canvas.hasPointerCapture(e.pointerId))
      this.canvas.releasePointerCapture(e.pointerId);
    this.schedule();
  };
  private wheel = (e: WheelEvent) => {
    if (e.ctrlKey) return;
    e.preventDefault();
    this.options.barCount = Math.max(
      4,
      Math.min(
        300,
        Math.round(this.options.barCount * (e.deltaY > 0 ? 1.18 : 0.85)),
      ),
    );
    this.schedule();
  };
  private draw() {
    if (this.dead) return;
    const r = this.canvas.getBoundingClientRect(),
      w = r.width,
      h = r.height;
    if (w < 1 || h < 1) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    const c = this.ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const p = this.options.theme === "dark" ? dark : light;
    c.fillStyle = p.bg;
    c.fillRect(0, 0, w, h);
    const f = this.frame;
    if (!f?.bars.length) {
      c.fillStyle = p.text;
      c.font = "14px sans-serif";
      c.textAlign = "center";
      c.fillText("No recorded trades in this range", w / 2, h / 2);
      this.geometry = null;
      return;
    }
    const count = Math.min(this.options.barCount, f.bars.length),
      end = Math.max(count, f.bars.length - this.offset),
      bars = f.bars.slice(Math.max(0, end - count), end);
    if (!bars.length) return;
    const step = f.options.priceStep,
      from = bars[0].time,
      to = bars.at(-1)!.time + f.options.intervalMs,
      left = 14,
      right = w < 600 ? 65 : 82,
      top = 25,
      cvdTop = h - 100,
      bottom = cvdTop - 25,
      plotW = w - left - right,
      slot = (plotW * f.options.intervalMs) / (to - from);
    let low = Math.min(...bars.map((b) => b.low)),
      high = Math.max(...bars.map((b) => b.high));
    low -= Math.max(step * 2, (high - low) * 0.1);
    high += Math.max(step * 2, (high - low) * 0.1);
    const x = (t: number) => left + ((t - from) / (to - from)) * plotW,
      y = (price: number) =>
        top + ((high - price) / (high - low)) * (bottom - top),
      invX = (xx: number) => from + ((xx - left) / plotW) * (to - from),
      invY = (yy: number) =>
        high - ((yy - top) / (bottom - top)) * (high - low);
    this.geometry = {
      x,
      y,
      invX,
      invY,
      left,
      right,
      top,
      bottom,
      width: w,
      height: h,
      from,
      to,
    };
    c.font = "11px ui-monospace,monospace";
    c.textAlign = "left";
    for (let i = 0; i < 6; i++) {
      const price = low + ((high - low) * i) / 5,
        yy = y(price);
      c.strokeStyle = p.grid;
      c.globalAlpha = 0.6;
      c.beginPath();
      c.moveTo(left, yy);
      c.lineTo(w - right, yy);
      c.stroke();
      c.globalAlpha = 1;
      c.fillStyle = p.text;
      c.fillText(price.toFixed(step < 0.01 ? 4 : 2), w - right + 8, yy + 4);
    }
    const times = w < 600 ? 3 : 5;
    for (let i = 0; i < times; i++) {
      const t = from + ((to - from) * i) / (times - 1),
        xx = x(t);
      c.strokeStyle = p.grid;
      c.globalAlpha = 0.4;
      c.beginPath();
      c.moveTo(xx, top);
      c.lineTo(xx, h - 27);
      c.stroke();
      c.globalAlpha = 1;
      c.fillStyle = p.text;
      c.fillText(
        new Date(t).toISOString().slice(11, 19) + "Z",
        Math.max(left, Math.min(w - right - 60, xx - 25)),
        h - 9,
      );
    }
    c.save();
    c.beginPath();
    c.rect(left, top, plotW, bottom - top);
    c.clip();
    if (this.options.mode === "heatmap") {
      const cols = this.store.heatmap(
          from,
          Math.min(f.ts, to),
          Math.min(250, Math.max(1, Math.round(plotW / 4))),
          f.options.staleMs,
        ),
        cw = plotW / cols.length + 1;
      for (const col of cols)
        for (const [rows, buy] of [
          [col.bids, true],
          [col.asks, false],
        ] as const)
          for (const [price, size] of rows) {
            const alpha = Math.min(0.7, 0.06 + Math.log1p(size) / 13);
            c.fillStyle = buy
              ? `rgba(43,142,151,${alpha})`
              : `rgba(165,115,64,${alpha})`;
            c.fillRect(
              x(col.ts),
              y(price + this.store.tickSize / 2),
              cw,
              Math.max(
                1,
                y(price - this.store.tickSize / 2) -
                  y(price + this.store.tickSize / 2),
              ),
            );
          }
    }
    if (this.options.profile) {
      const max = Math.max(1, ...f.profile.map((l) => l.volume));
      for (const l of f.profile) {
        const length = (plotW * 0.16 * l.volume) / max,
          yy = y(l.price + step / 2),
          height = Math.max(1, y(l.price - step / 2) - yy),
          start = w - right - length;
        c.globalAlpha = 0.25;
        for (const [amount, color, offset] of [
          [l.buy, p.buy, 0],
          [l.sell, p.sell, l.buy],
          [l.unknown, p.unknown, l.buy + l.sell],
        ] as const) {
          c.fillStyle = color;
          c.fillRect(
            start + (length * offset) / l.volume,
            yy,
            (length * amount) / l.volume,
            height,
          );
        }
        c.globalAlpha = 1;
      }
      if (f.poc !== null) {
        c.strokeStyle = p.line;
        c.setLineDash([3, 4]);
        c.beginPath();
        c.moveTo(left, y(f.poc));
        c.lineTo(w - right, y(f.poc));
        c.stroke();
        c.setLineDash([]);
      }
    }
    if (this.options.mode === "footprint") {
      const cellH = Math.abs(y(step) - y(0)),
        canText = slot >= 48 && cellH >= 12;
      for (const b of bars) {
        const xx = x(b.time + f.options.intervalMs / 2);
        for (const l of b.levels) {
          const yy = y(l.price),
            height = Math.max(2, Math.min(26, cellH * 0.9)),
            max = Math.max(l.buy, l.sell, 1);
          c.fillStyle = l.sellImbalance ? p.sell : p.unknown;
          c.globalAlpha = l.sellImbalance ? 0.25 : 0.08;
          c.fillRect(xx - slot * 0.43, yy - height / 2, slot * 0.4, height);
          c.fillStyle = l.buyImbalance ? p.buy : p.unknown;
          c.globalAlpha = l.buyImbalance ? 0.25 : 0.08;
          c.fillRect(xx + slot * 0.03, yy - height / 2, slot * 0.4, height);
          c.globalAlpha = 1;
          if (l.unknown > 0) {
            c.fillStyle = p.unknown;
            c.fillRect(
              xx - slot * 0.43,
              yy + height / 2 - 2,
              (slot * 0.86 * l.unknown) / l.volume,
              2,
            );
          }
          if (l.stackedBuy || l.stackedSell) {
            c.fillStyle = l.stackedBuy ? p.buy : p.sell;
            c.fillRect(
              l.stackedBuy ? xx + slot * 0.44 : xx - slot * 0.47,
              yy - height / 2,
              2,
              height,
            );
          }
          if (l.price === b.poc) {
            c.strokeStyle = p.line;
            c.strokeRect(xx - slot * 0.45, yy - height / 2, slot * 0.9, height);
          }
          if (canText) {
            c.font = `${Math.min(12, Math.max(9, slot / 7))}px ui-monospace,monospace`;
            c.textAlign = "right";
            c.fillStyle = l.sellImbalance ? p.sell : p.text;
            c.fillText(compact(l.sell), xx - slot * 0.05, yy + 4);
            c.textAlign = "left";
            c.fillStyle = l.buyImbalance ? p.buy : p.text;
            c.fillText(compact(l.buy), xx + slot * 0.07, yy + 4);
          } else {
            c.fillStyle = l.buy >= l.sell ? p.buy : p.sell;
            c.globalAlpha = 0.3 + (Math.abs(l.buy - l.sell) / max) * 0.5;
            c.fillRect(xx - slot * 0.32, yy - height / 2, slot * 0.64, height);
            c.globalAlpha = 1;
          }
        }
        c.strokeStyle = b.close >= b.open ? p.buy : p.sell;
        c.beginPath();
        c.moveTo(xx, y(b.high));
        c.lineTo(xx, y(b.low));
        c.stroke();
        c.fillStyle = b.delta >= 0 ? p.buy : p.sell;
        c.font = "11px ui-monospace,monospace";
        c.textAlign = "center";
        c.fillText(
          (b.delta >= 0 ? "+" : "") + compact(b.delta),
          xx,
          bottom - 4,
        );
      }
      c.textAlign = "left";
      if (!canText) {
        c.fillStyle = p.text;
        c.font = "12px sans-serif";
        c.fillText("Zoom in for footprint numbers", left + 8, top + 13);
      }
    } else {
      const bw = Math.max(1, Math.min(12, slot * 0.6));
      for (const b of bars) {
        const xx = x(b.time + f.options.intervalMs / 2);
        c.fillStyle = c.strokeStyle = b.close >= b.open ? p.buy : p.sell;
        c.beginPath();
        c.moveTo(xx, y(b.high));
        c.lineTo(xx, y(b.low));
        c.stroke();
        c.fillRect(
          xx - bw / 2,
          Math.min(y(b.open), y(b.close)),
          bw,
          Math.max(1, Math.abs(y(b.open) - y(b.close))),
        );
      }
      if (this.options.mode === "heatmap" && this.options.bubbles)
        for (const t of f.tape) {
          if (t.ts < from || t.ts > to || t.size < this.options.largeTradeSize)
            continue;
          c.globalAlpha = 0.65;
          c.fillStyle =
            t.side === "buy" ? p.buy : t.side === "sell" ? p.sell : p.unknown;
          c.beginPath();
          c.arc(
            x(t.ts),
            y(t.price),
            Math.min(12, 2 + Math.sqrt(t.size) / 7),
            0,
            Math.PI * 2,
          );
          c.fill();
          c.globalAlpha = 1;
        }
    }
    for (const [enabled, key, color] of [
      [this.options.vwap, "vwap", p.line],
      [this.options.ema, "ema", p.blue],
    ] as const)
      if (enabled) {
        c.strokeStyle = color;
        c.lineWidth = 1.5;
        c.beginPath();
        bars.forEach((b, i) =>
          i
            ? c.lineTo(x(b.time + f.options.intervalMs / 2), y(b[key]))
            : c.moveTo(x(b.time + f.options.intervalMs / 2), y(b[key])),
        );
        c.stroke();
        c.lineWidth = 1;
      }
    for (const d of this.drawings) {
      c.strokeStyle = p.blue;
      c.lineWidth = 1.5;
      c.setLineDash([5, 3]);
      c.beginPath();
      if (d.type === "horizontal") {
        c.moveTo(left, y(d.price));
        c.lineTo(w - right, y(d.price));
      } else {
        c.moveTo(x(d.time1), y(d.price1));
        c.lineTo(x(d.time2), y(d.price2));
      }
      c.stroke();
      c.setLineDash([]);
      c.lineWidth = 1;
    }
    if (this.pending) {
      c.fillStyle = p.blue;
      c.beginPath();
      c.arc(x(this.pending.time), y(this.pending.price), 4, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
    const min = Math.min(...bars.map((b) => b.cvdLow)),
      max = Math.max(...bars.map((b) => b.cvdHigh)),
      cy = (v: number) =>
        cvdTop + 12 + ((max - v) / Math.max(1, max - min)) * 50;
    c.fillStyle = p.text;
    c.font = "10px ui-monospace,monospace";
    c.fillText("CVD · known aggressors", left + 4, cvdTop + 5);
    c.strokeStyle = p.grid;
    c.beginPath();
    c.moveTo(left, cvdTop - 8);
    c.lineTo(w - right, cvdTop - 8);
    c.stroke();
    for (const b of bars) {
      const xx = x(b.time + f.options.intervalMs / 2);
      c.strokeStyle = c.fillStyle = b.cvdClose >= b.cvdOpen ? p.buy : p.sell;
      c.beginPath();
      c.moveTo(xx, cy(b.cvdHigh));
      c.lineTo(xx, cy(b.cvdLow));
      c.stroke();
      c.fillRect(
        xx - Math.min(5, slot * 0.25),
        Math.min(cy(b.cvdOpen), cy(b.cvdClose)),
        Math.min(10, slot * 0.5),
        Math.max(1, Math.abs(cy(b.cvdOpen) - cy(b.cvdClose))),
      );
    }
    c.fillStyle = p.text;
    c.fillText(compact(f.delta), w - right + 8, cvdTop + 33);
    if (f.lastPrice !== null && f.lastPrice >= low && f.lastPrice <= high) {
      const yy = y(f.lastPrice);
      c.fillStyle = p.buy;
      c.fillRect(w - right, yy - 10, right - 3, 20);
      c.fillStyle = this.options.theme === "dark" ? "#10251f" : "#fff";
      c.font = "11px ui-monospace,monospace";
      c.textAlign = "left";
      c.fillText(f.lastPrice.toFixed(2), w - right + 5, yy + 4);
    }
    if (this.hover && this.options.crosshair) {
      const xx = this.hover.x,
        yy = this.hover.y;
      if (xx >= left && xx <= w - right && yy >= top && yy <= bottom) {
        c.strokeStyle = p.text;
        c.globalAlpha = 0.7;
        c.setLineDash([3, 4]);
        c.beginPath();
        c.moveTo(xx, top);
        c.lineTo(xx, bottom);
        c.moveTo(left, yy);
        c.lineTo(w - right, yy);
        c.stroke();
        c.setLineDash([]);
        c.globalAlpha = 1;
        c.fillStyle = this.options.theme === "dark" ? "#263449" : "#e3ebf8";
        c.fillRect(left + 5, top + 4, Math.min(310, plotW - 10), 25);
        c.fillStyle = p.label;
        c.font = "11px ui-monospace,monospace";
        const hoverTime = invX(xx);
        const bar = bars.find(
          (b) =>
            hoverTime >= b.time && hoverTime < b.time + f.options.intervalMs,
        );
        c.fillText(
          `${new Date(hoverTime).toISOString().slice(11, 19)}Z  ${invY(yy).toFixed(2)}  ${bar ? "Δ " + compact(bar.delta) : "No recorded bar"}`,
          left + 13,
          top + 21,
        );
      }
    }
  }
}
function compact(v: number) {
  return Math.abs(v) >= 1000
    ? (v / 1000).toFixed(1) + "k"
    : Number.isInteger(v)
      ? String(v)
      : v.toFixed(1);
}
export function createOrderflowChart(
  container: HTMLElement,
  store: OrderflowStore,
  options: Partial<ChartOptions> = {},
) {
  return new OrderflowChart(container, store, options);
}
