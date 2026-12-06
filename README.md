<div align="center">
<img src="demo/mark.svg" width="64" alt="Malkari Orderflow">

# Malkari Orderflow

**Read the flow. See the structure.**

An embeddable order-flow charting SDK and local-first research workspace.<br>
Bid/ask footprints · Liquidity heatmap · Volume profile · CVD · Diagonal imbalances · Streaming events

[**Open the lab**](https://malkarisreenivasulu.github.io/malkari-orderflow/) · [**Usage guide**](https://malkarisreenivasulu.github.io/malkari-orderflow/usage.html) · [**Developer guide**](https://malkarisreenivasulu.github.io/malkari-orderflow/guide.html) · [**Download**](https://github.com/malkarisreenivasulu/malkari-orderflow/releases) · [API](docs/API.md)

![Actual footprint workspace with synthetic data](demo/shots/footprint.png)
</div>

## A chart library, with an inspectable auction

Malkari Orderflow separates normalized market events, deterministic analytics and Canvas rendering. Embed the engine/chart in your application, or use the included workspace to replay recordings and inspect the quantities behind each footprint cell.

This is a **v0.1 research preview**, not a claim of superiority or feature parity with mature trading platforms. The public examples and screenshots are entirely synthetic. No real exchange feed, broker credentials, trade execution or AI-generated trading signals are included.

## What works

| Capability | Included behavior |
|---|---|
| Bid/ask footprint | Sell × buy quantities per grouped price level and bar, per-bar POC, bar delta, zero-opposite handling and unknown-volume markers |
| Diagonal structure | Configurable imbalance ratio/minimum volume, adjacent-price comparisons, consecutive stacked levels and a timestamped scanner |
| Bar microscope | Numeric price/sell/buy/unknown/delta/structure table, selectable by timestamp or chart click |
| Liquidity heatmap | Cursor-bounded sampling of full depth snapshots, explicit gaps/staleness, supplied-aggressor trade bubbles |
| Volume profile | Buy/sell/unknown bins, deterministic POC, contiguous value area, observed-recording or rolling analysis range |
| Cumulative delta | True intrabar delta OHLC from ordered known-aggressor prints, synchronized with the main chart |
| Additional views | Candlesticks, cumulative-range VWAP, EMA20, depth ladder, top-five book imbalance and filtered tape |
| Interaction | Wheel/pinch zoom, pointer pan, crosshair, horizontal levels, two-point trend lines, undo/clear and chart PNG export |
| Playback | Timestamp seek/step, four virtual speeds, synthetic streaming simulator using the real append API |
| Portability | Local recording/workspace import, explicit workspace export, light/dark themes, phone/tablet layouts |
| Developer SDK | ESM/CommonJS/browser bundles and TypeScript declarations, no runtime dependencies |

All footprints and flags can be checked against the numeric microscope and input events. Unknown aggressors remain unknown. Zero opposite volume does not produce an invented finite ratio, and adjacent unknown volume suppresses that diagonal comparison.

## Learn how to use the charts

Start with the [practical usage guide](docs/USAGE_GUIDE.md) ([browser version](https://malkarisreenivasulu.github.io/malkari-orderflow/usage.html)). It explains why each view matters, walks through the sample recordings, and covers footprints, diagonal/stacked imbalances, profiles, CVD, controls, data checks and common mistakes.

## Explore locally

```sh
git clone https://github.com/malkarisreenivasulu/malkari-orderflow.git
cd malkari-orderflow
npm ci
npm run site
npm run serve
```

Open **http://localhost:4173**. Development uses Node 22/24 and Python 3. Stop the server with Ctrl+C.

The release also includes a prebuilt website ZIP. Extract it, enter the `malkari-orderflow` folder, and run `python3 -m http.server 4173`; no Node build is required. Imports, drawings and settings remain in browser memory until explicitly exported. Reloading resets the workspace.

## Embed a chart

```sh
npm install https://github.com/malkarisreenivasulu/malkari-orderflow/releases/download/v0.1.0/malkari-orderflow-0.1.0.tgz
```

The package is distributed through GitHub releases, **not published to the npm registry**. An identically named registry package should not be assumed to belong to this project.

```ts
import {OrderflowStore, createOrderflowChart, parseRecording} from 'malkari-orderflow';

const recording = parseRecording(yourJSON);
const store = new OrderflowStore(recording.tickSize, 100_000);
store.setData(recording.events);

const chart = createOrderflowChart(document.querySelector('#chart')!, store, {
  mode: 'footprint', barCount: 14, profile: false,
});

chart.setFrame(store.snapshot({
  intervalMs: 10_000,
  priceStep: recording.tickSize * 10,
  imbalanceRatio: 3,
  minImbalanceVolume: 100,
  stackedLevels: 3,
}));

// On component unmount:
// chart.destroy();
```

The host element needs an explicit height, for example `height: 500px`. The renderer uses ResizeObserver and device-pixel-ratio-aware Canvas drawing.

### Stream your normalized events

```ts
store.append({
  id: 'your-unique-trade-id', ts: 1796010300100,
  type: 'trade', price: 100.05, size: 20, side: 'buy',
});
chart.setFrame(store.snapshot({priceStep: store.tickSize * 10}));
```

Append chronological **batches** at an appropriate cadence. Data updates do not render automatically: the host selects the analytics window/cursor and passes a frame. Draw requests are coalesced into one animation frame. The demo throttles full recalculation to roughly eight updates/second and never connects to an exchange automatically.

A ring-style retained window caps resident events; evictions are counted and visible. Profile/VWAP/CVD cover the chosen retained analysis range, not an invented complete exchange session. [Streaming contract and feed adapter guidance](docs/FEEDS.md).

## Captures from the actual application

![Actual heatmap workspace](demo/shots/heatmap.png)

[Light theme](demo/shots/light.png) · [Mobile layout](demo/shots/mobile.png) · [Settings](demo/shots/settings.png) · [Missing-depth example](demo/shots/gap.png).

Captures use the running application and synthetic inputs. They are not mockups, licensed exchange recordings or client data.

## Data conventions matter

- `trade` side is the supplied aggressor classification. A last-traded-price feed cannot reconstruct true bid/ask volume by itself. Unknown size remains in volume/profile totals and is excluded from delta.
- `book` is a full snapshot, not an order-level delta. Depth expires after 2 seconds by default and is invalidated by a gap until the next snapshot.
- The heatmap samples snapshots. It cannot reveal unrecorded modifications, queue priority, hidden orders, spoofing intent or guaranteed absorption.
- Price bins round to the nearest grouped tick. Imbalances compare diagonal bins; stacked flags require consecutive bins within the same bar.
- Value area expands from the highest-volume price, choosing the larger adjacent observed-price volume; ties expand downward. POC ties choose the lower price.
- Profile/VWAP/CVD reset when the analysis range changes. Empty intervals do not manufacture candles; partial bars use only observed events.
- The tape retains the latest 100 observed prints; its size filter does not search the entire recording. Heatmap bubbles use that same recent tape window.
- Chart annotations are user drawings, not trade orders. Exports contain full retained recordings and may include events beyond the replay cursor.

[Exact methodology](docs/METHODOLOGY.md) · [Recording/workspace format](docs/FORMAT.md) · [SDK reference](docs/API.md).

## Privacy, licensing and verification

No login, analytics tracker, automatic persistence, broker secrets or external market connection. Imports stay on the device; explicit JSON/PNG exports may contain sensitive data. MIT licenses the software, not market-data redistribution. [Security boundaries](SECURITY.md).

```sh
npm run typecheck
npm test
npm run site
npx playwright install chromium webkit
npm run test:browser
PLAYWRIGHT_BROWSER=webkit npm run test:browser
npm run test:package
npm run bench
npm run scan
```

Tests include hand-computed aggregation, delta OHLC, profiles/value areas, diagonal/stacked flags, unknown-volume handling, atomic streaming, retention, gaps, workspace validation, packed SDK consumers and browser workflows. CI runs Linux/macOS/Windows engine checks and Chromium/WebKit browser checks with mobile emulation. Benchmarks measure local Node computation, not exchange latency or comparative platform performance.

[Contribute](CONTRIBUTING.md) · [Test details](docs/TESTING.md) · [Roadmap](docs/ROADMAP.md) · [Launch kit](docs/LAUNCH.md).

MIT © 2026 Sreenivasulu Malkari. Original Malkari project; some study/build/test utilities are adapted from the author's MIT-licensed Market Replay project. No runtime dependency on that project. Independent of TradingView, ChartIQ, Bookmap, brokers and exchanges.
