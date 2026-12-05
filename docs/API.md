# SDK reference

ESM/CommonJS/browser bundles; browser global `MalkariOrderflow`. Importing the engine in Node does not create DOM objects. Rendering requires a browser with Canvas, ResizeObserver and Pointer Events. The host sets the chart container's size.

## Store

`new OrderflowStore(tickSize, capacity=100000)` validates configuration. Capacity 100–200000. Methods:

- `setData(unknown)`: validate event array then atomically replace retained data.
- `append(event | event[])`: validate full batch, chronological ordering and resident duplicate IDs before appending. Batch updates at a suitable host cadence.
- `size`, `start`, `end`: retained count/first/last timestamp (0 for empty).
- `exportEvents()`: defensive copy of all retained events; may contain future events relative to a replay cursor.
- `snapshot(partialOptions={})`: deterministic frame with bars, per-bar price levels/flags, volume profile, POC/VAH/VAL, VWAP/studies, delta OHLC, current usable book/age, spread, imbalance, gap count, last 100 prints, evicted-event count and resolved options.
- `heatmap(from, until, columns=180, staleMs=2000)`: 1–500 sampled columns, cursor-bounded, empty depth when stale/gapped.

Snapshot options: `intervalMs` integer 1000–3600000; `priceStep` >=instrument tick, <=1e6 and an integer tick multiple; `imbalanceRatio` 1.01–100; `minImbalanceVolume` >0 through1e12; `stackedLevels` integer2–20; `valueAreaPercent` .01–1; `staleMs` 1–60000; optional `from`, `until`. From <=until; zero is allowed for the empty-store sentinel. Default from is retained start, until is retained end. A live host should supply current data-clock until to detect silence/staleness.

Snapshot outputs are detached from the store; mutating them does not update ingestion. Empty ranges return null prices/POC/book where unavailable, with empty bar/profile arrays. Binning at unsafe integer precision throws rather than silently merging bins.

## Chart

`createOrderflowChart(container, store, partialOptions)` returns `OrderflowChart`.

Options: mode footprint/heatmap/candles; barCount integer4–300; boolean crosshair/vwap/ema/profile/bubbles; positive largeTradeSize; drawingTool inspect/horizontal/trend; theme dark/light.

- `setFrame(frame)`: display a trusted SDK-generated frame. Host controls cursor/range; no automatic feed subscription.
- `setOptions(partial)`, `getOptions()`: validated merge and detached current options.
- `fit()`: return to newest bars and clear hover/pan offset.
- `addDrawing(drawing)`, `getDrawings()`, `undoDrawing()`, `clearDrawings()`: at most100 validated unique drawing IDs.
- `exportPNG(): Promise<Blob>`: render current chart and return a PNG.
- `destroy()`: disconnect ResizeObserver, remove listeners/canvas, cancel pending drawing. Call on component unmount; repeated destruction is safe.
- `canvas`: owned canvas element. It dispatches a bubbling `orderflow:select` CustomEvent with `{time}` in inspect mode when selecting an observed bar. The demo uses this for the microscope table.

Wheel and two-pointer pinch adjust visible bar count; inspect-mode drag pans. Dense footprints use a density view when numeric cells cannot fit. The SDK canvas is not a full accessible table; hosts should provide a numeric alternative as the demo does.

## Parsers and helpers

`parseRecording(unknown|string)`, `parseWorkspace(unknown|string)`, `validateEvent`, `validateEvents`, `validateChartOptions`, `validateDrawing` provide input boundaries. `valueArea`, `emptyLevel`, `markImbalances`, `studies` are exported analytic helpers; lower-level helpers expect valid finite typed numeric data/configuration. Prefer `snapshot` for validated end-to-end aggregation. See `src/types.ts` for complete contracts.

`window.orderflowLab` belongs to the demo's diagnostics/browser tests; it is not an isolated sandbox or a broker API.
