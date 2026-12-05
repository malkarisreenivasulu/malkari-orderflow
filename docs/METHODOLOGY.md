# Order-flow methodology

## Time and scope

Events are chronological UTC epoch milliseconds, with file order preserved for equal timestamps. A snapshot includes all events at or before `until`. Range aggregation includes trade events `from <= ts <= until`; prior book/gap events still determine current depth validity. All analytics are deterministic. The default cursor is the last resident event timestamp, not wall-clock time; live hosts should pass their own current data clock to detect feed silence.

Bars use UTC-anchored integer intervals. No empty bars or missing trades are invented. Active bars are partial. Cumulative profile, VWAP and delta cover the selected analysis range and retained events only. Recording labels/source claims are supplied by the importer, not authenticated.

## Footprint and delta

Prices are rounded to nearest grouped `priceStep`, a positive integer multiple of the instrument tick size. Binning is IEEE-754 arithmetic; unsupported unsafe-integer price-bin keys throw. It is a research representation, not exchange decimal accounting.

Per bar and price bin:
- Buy = supplied buy-aggressor size.
- Sell = supplied sell-aggressor size.
- Unknown = unclassified size; never silently split into buy/sell.
- Volume = buy + sell + unknown.
- Delta = buy − sell.

Bar delta OHLC is built from ordered known-aggressor prints: open is cumulative delta before that bar's first trade; high/low include the initial value and each observed cumulative change; close is cumulative delta at the last observed trade. Unknown prints leave delta unchanged. This is not a price-derived delta estimate.

Footprints show sell × buy quantities. Grey underlines indicate unknown volume. The microscope exposes all price-level quantities, including unknown. When cell width/height is insufficient for text, the renderer uses a density representation and asks the user to zoom in; no claim is made that every label fits at every zoom.

## Diagonal and stacked comparisons

For a bin at price P:
- Buy imbalance compares buy(P) to sell(P − step).
- Sell imbalance compares sell(P) to buy(P + step).

The candidate side must meet minimum quantity and be at least `ratio` times the opposite diagonal quantity. A missing opposite bin counts as zero only in the supplied observed data; it does not prove no unrecorded trading occurred. Zero opposite quantity can qualify if the candidate meets the minimum. Unknown volume in the opposite diagonal bin suppresses that comparison. The engine uses inequality comparisons and never exports Infinity as a finite observed ratio.

A stack requires at least N consecutive grouped price bins with the same imbalance side within one bar. Separated bins are not joined. These flags describe observed quantities; they do not establish a profitable setup, absorption, exhaustion, institutional intent or future direction.

## Profiles and value areas

POC is the highest-volume observed bin, including unknown volume. Ties choose the lower price. Starting at POC, expand toward the next adjacent observed-price bin with greater volume; ties expand downward. Continue until covered volume meets the requested fraction (default 70%). VAH/VAL bound the resulting contiguous price interval, including any empty-price gaps between observed bins. Different platform algorithms can produce different boundaries.

The chart overlay and side profile use the analysis range, which may exceed the visible chart viewport. Changing visible bar count/panning alone does not recompute the range. Use the workspace range selector to change analytics scope.

## Depth

Every book event is a complete uncrossed snapshot with best-first ordered unique levels. Native order deltas must be reconstructed upstream. A gap invalidates the book until the next full snapshot. The default stale threshold is 2,000 ms. Trades never repair a stale/gapped book.

Top-five imbalance = (bid quantity − ask quantity)/(bid quantity + ask quantity), using up to five supplied levels on each side. The depth ladder's center row displays spread rather than placing a potentially out-of-spread last trade into the sorted price ladder.

Heatmap columns sample the latest eligible full snapshot up to the cursor, holding it for at most the stale threshold. Quantity maps to color intensity on a logarithmic/clamped scale. The renderer does not reconstruct order queues or changes between snapshots. Trade bubbles are threshold-filtered prints from the latest 100 observed tape events, not exhaustive historical volume dots; full trade volume remains in bars/profile.

## Studies and rendering

Range VWAP = sum(price × size)/sum(size). EMA20 uses alpha 2/21 and the first observed close as seed. The engine also computes Wilder RSI14/ADX14 and Supertrend(10,3) study fields using inherited Malkari study utilities; the orderflow UI exposes VWAP/EMA overlays. Warmups are null. Active bars can change. Empty-bar and seed conventions may differ from other platforms.

Canvas drawing is device-pixel-ratio aware (capped at 2), scheduled/coalesced with requestAnimationFrame and resized with ResizeObserver. Analytics recompute a deterministic retained prefix/range rather than maintaining opaque incremental indicator state. Append uses a head-index retained buffer, with occasional compaction. No maximum FPS, exchange latency, profitability or platform-superiority guarantee is claimed.
