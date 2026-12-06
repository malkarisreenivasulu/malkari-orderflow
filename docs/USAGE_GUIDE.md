# Using Malkari Orderflow

A practical guide to what the charts show, why they matter, and how to inspect a recording without confusing an observation with a trade signal.

[Open the lab](https://malkarisreenivasulu.github.io/malkari-orderflow/) · [Developer guide](https://malkarisreenivasulu.github.io/malkari-orderflow/guide.html) · [Exact calculations](METHODOLOGY.md)

## Why use order-flow charts?

Candles summarize price movement. Order-flow views add the supplied trade quantities at each price and, when available, displayed book liquidity. They help you ask more precise questions: Where did volume concentrate? Which side initiated the recorded trades? Was the displayed book current? Did the picture change when you changed the analysis range?

Keep three types of evidence separate:

| Evidence | What it describes | Where to inspect it |
|---|---|---|
| Displayed orders | Quoted bid/ask quantities in a snapshot; they can change before execution | Heatmap and depth ladder |
| Recorded trades | Executed prints and their supplied aggressor classification | Footprint, Bar microscope and Time & sales |
| Aggregated context | How observed volume and delta are distributed over a chosen range | Range profile, POC/value area and CVD |

Every trade has a buyer and a seller. Positive delta means more **known buy-aggressor volume** than known sell-aggressor volume; it does not mean there were more buyers than sellers, and it does not guarantee a price rise.

The public lab is a research preview with synthetic recordings. It does not connect to an exchange or submit orders. Use it to learn the controls and verify calculations before adapting your own permissioned data.

## Your first five minutes

1. Open the lab and select **Two-sided auction**. Confirm the **SYNTHETIC RECORDING** badge. The initial cursor is partway through the recording; select **Beginning** if you want to start from the first event.
2. Choose **Footprint**, **10s** bars, **0.50** price step and **3:1** imbalance. These are convenient settings for the supplied sample, not universal market settings.
3. Pause playback. Click a bar with the **Inspect and pan** tool selected, or select its timestamp in **Bar microscope**. Read the sell, buy, unknown and delta columns before interpreting colors.
4. Switch to **Heatmap** and examine the depth ladder. Compare displayed quantities with executed trades; they are different datasets.
5. Change the Range profile selector from **Observed recording** to **Last 60 seconds**. Watch POC, volume, VWAP and CVD change because their calculation range changed.
6. Advance a few timestamps, write down what changed, and export a workspace or PNG if useful. Reloading discards the in-memory session.

All times in this lab are **UTC**, including chart labels and the replay clock. For the sample's Indian-market context, 03:45 UTC is 09:15 IST. Step controls process all events sharing a timestamp together. The current bar can be incomplete.

## Read a footprint cell

The footprint shows **sell-aggressor quantity on the left** and **buy-aggressor quantity on the right**, grouped by price and bar. These are quantities supplied by the recording; the app does not infer true aggressors from ordinary last-price quotes.

For an illustrative cell with sell = 120, buy = 480 and unknown = 30:

- Total recorded volume is 630.
- Known-aggressor delta is +360: 480 minus 120.
- The unknown 30 remains in volume and is excluded from delta.

Gold outlines mark that bar's highest-volume price bin, or **bar POC**. Grey underlines indicate unknown volume. Colored edge markers identify stacked imbalance levels. A bar POC can differ from the **Range POC** shown above the chart, which aggregates the selected analysis range.

Use Bar microscope to inspect the underlying numeric quantities and flags. Compact chart labels can abbreviate large values; the current UI rounds displayed quantities to whole units, so use raw recording/workspace data when reviewing fractional sizes. When cells cannot fit numbers, zoom in; the density view is not missing data. Grouping changes the bins themselves, not just their visual size.

## Understand diagonal and stacked imbalances

A buy imbalance compares buy volume at price P with sell volume at the price bin immediately below it. A sell imbalance compares sell volume at P with buy volume immediately above it. The comparison is **diagonal**, not simply left-versus-right in the same cell.

Example: buy volume of 360 at 100.50 versus sell volume of 100 at 100.00 meets a 3:1 threshold when the grouped price step is 0.50 and the buy quantity meets your minimum. It says nothing by itself about the next price movement.

Open **Settings** to set minimum imbalance quantity and consecutive stacked levels. A three-level stack requires qualifying bins at three adjacent grouped prices in the same bar; separated prices do not form a stack. Zero opposite quantity may qualify under this engine's rules, while unknown volume in the opposing diagonal bin suppresses that comparison.

Use the scanner to locate bars, then verify them in the microscope. Raising the ratio or minimum quantity can remove flags. Changing price step or interval can create a different grouping. More flags do not establish better trading opportunities.

## Read the heatmap and depth ladder

The heatmap samples displayed bid and ask quantities from eligible full snapshots. In this app, bid liquidity uses teal tones and ask liquidity uses amber tones; stronger intensity represents larger displayed quantity. Colors are not standardized across trading platforms.

The depth ladder lists current eligible displayed quantities and prices. Its middle row shows the spread. The top-five imbalance summarizes quantities on the supplied best five levels per side; it is separate from executed-trade delta.

A visible band is not a promise that those orders will remain or trade. Compare the subsequent recorded prints and price behavior rather than calling a band guaranteed support/resistance or evidence of manipulation. Snapshots cannot reveal all intervening changes, queue priority or hidden orders.

By default, a gap invalidates depth until the next full snapshot, and a snapshot older than two seconds is unavailable. Blank or unavailable depth is meaningful. Heatmap bubbles represent threshold-filtered prints from the latest 100 observed tape events, not an exhaustive set of historical trades. Their absence farther back does not prove that no large trade occurred.

## Use profiles, POC and value area

The Range profile distributes observed buy, sell and unknown volume across grouped prices. **POC** is the highest-volume bin. **VAH** and **VAL** bound the app's contiguous value area, which includes at least the requested fraction of range volume; the default is 70%.

Use it to locate where recorded activity concentrated within the chosen range. It does not establish fair value or guarantee a future reaction at POC, VAH or VAL. This engine's expansion and tie rules are documented; other platforms can produce different boundaries.

Distinguish **view** from **scope**: panning, zooming and changing visible bars alter the chart viewport. They do not automatically restrict the profile to those visible bars. Use **Observed recording**, **Last 60 seconds** or **Last 180 seconds** to change analytics scope. CVD and VWAP also reset to that scope, so do not compare different ranges as though they were the same session.

## Use CVD, VWAP and EMA as context

**CVD** accumulates known buy-aggressor quantity minus known sell-aggressor quantity over the analysis range. Its lower-pane candles show the delta path within each bar. Unknown volume does not contribute to delta. Check aggressor coverage before interpreting a strong-looking reading.

If price and CVD move differently, record the observation and check coverage, range, grouping and missing data. The disagreement alone does not prove absorption or a coming reversal. Rising CVD can coexist with falling prices.

**VWAP** is volume-weighted average trade price within the selected range. **EMA20** smooths observed bar closes. Use them as reference lines for the supplied recording. A VWAP cross is not an automatic instruction, and this range VWAP may differ from an exchange-session VWAP. EMA changes with interval, observed bars and its seed convention.

## A repeatable review workflow

1. Check source, timestamp, aggressor coverage, unavailable depth, gap notices and retained-window warnings.
2. Pick one analysis range and note its start/end before comparing metrics.
3. Inspect the price structure in Candles, then switch to Footprint for the same cursor.
4. Verify any highlighted price levels in Bar microscope; distinguish bar POC from range POC.
5. Compare executed volume with the heatmap/ladder only where valid snapshots exist.
6. Advance the recording and note which observations persist, disappear or remain uncertain. Keep the active bar's partial status in mind.
7. Save your settings and evidence with an explicit workspace export or chart PNG. This app has no trade submission or profitability grading.

A useful review note is specific: “In this 60-second range, known buy-aggressor delta increased; coverage was 98%; the book became unavailable during a gap.” It is stronger evidence than “the green cells mean the market must rise.”

## Three guided sample exercises

| Recording | What to do | What to learn |
|---|---|---|
| Two-sided auction | Compare the same cursor under Observed recording and Last 60 seconds | How scope changes POC, profile, VWAP and CVD |
| Initiative buying | Use Footprint, 10s, 0.50, 3:1; verify scanner bars in the microscope | How diagonal comparisons and consecutive stacks differ from ordinary bar delta |
| Interrupted recording | Seek approximately 275 seconds after the start (03:49:35 UTC), then 283 seconds (03:49:43 UTC) | Depth is unavailable during the known gap and returns with a new full snapshot |

The sample names describe generated scenarios. They are not market forecasts or examples of a strategy proven to work.

## Controls and sensible starting choices

| Control | How to use it | Why it matters |
|---|---|---|
| Bars | Start with 10s on the sample; compare 5s or 30s while paused | Changes which trades are combined in a bar |
| Price step | Start at 0.50 on the sample; compare another allowed tick multiple | Changes price bins and diagonal neighbors |
| Imbalance ratio | Start at 3:1 for the exercise; change one variable at a time | Changes the comparison threshold, not forecast certainty |
| Settings | Review minimum quantity, stack count, visible bars and bubble threshold | Thresholds depend on instrument units and recording activity |
| Wheel / pinch | Zoom to readable cells; drag in inspect mode to pan; Fit returns to latest bars | Prevents interpreting density shading as exact numbers |
| Drawings | Mark a horizontal level or select two points for a trend line; undo/clear as needed | Records your references without creating orders |
| Time & sales filter | Select All or a displayed minimum quantity | Filters only the latest 100 observed prints, not full historical volume |
| Replay | Pause, step by timestamp, scrub or change speed; Space/arrow keys work outside inputs | Keeps all panels on one cursor; fast playback can skip visual detail between updates |

There is no universal “best” ratio, interval, size threshold or grouping. The sample's units and activity do not calibrate another instrument. Change one setting at a time and compare the underlying quantities.

## Imports, saving and mobile use

Use **Import** for a documented recording JSON or exported workspace. Invalid inputs leave the prior session intact. Native Jainam/XTS/Kite connections are not bundled; a developer must normalize a permissioned source into the documented events. Unknown sides should remain unknown.

**Export workspace** includes the full retained recording, even events beyond the current replay cursor, plus settings and drawings. It is not an anonymized image or a future-redacted training file. Review imports and exports for sensitive data before sharing. The retained event cap can remove older history; inspect eviction notices instead of assuming full-session coverage.

Workspace exports preserve a calculation snapshot. After importing a saved rolling-range view, verify the selector and actual analysis range before advancing or comparing: the stored range start can be restored as a fixed boundary. Select your desired range again if you want a fresh rolling view.

On phones, use the top mode buttons, portrait/landscape layouts, pinch zoom and numeric microscope. In inspect mode, dragging inside the canvas pans the chart rather than scrolling the page; scroll from outside the canvas. Use fit/zoom when labels become dense. Reloading discards in-memory drawings, imports and settings unless you exported them.

## Common mistakes and troubleshooting

| What you notice | What to check |
|---|---|
| Footprint numbers are missing | Zoom in or use the microscope; the density view hides text when cells cannot fit |
| CVD changed after a setting change | Confirm the same analysis range, retained history and aggressor coverage |
| Profile disagrees with the visible candles | The selected profile range can exceed the viewport; check its selector |
| A different platform has different VAH/VAL | Match feed, range, tick grouping, completeness and value-area algorithm |
| No imbalance flags | Check ratio, minimum quantity, consecutive bins and unknown opposing volume; no flag can be a correct result |
| No depth or heatmap | Check gap, stale age and full-snapshot availability; do not substitute a trade print for a missing book |
| Imported quote data has no reliable footprint | Last-price quotes alone cannot establish executed aggressor volume |
| A small fractional quantity looks like zero | Current UI quantity labels round to whole units; inspect raw events/export for fractional sizes |
| The simulator looks live | Its events are generated locally through the append API; the badge explicitly says synthetic |

## Learn the conventions

This guide explains this application's behavior. For exact formulas, defaults and data contracts, use [Methodology](METHODOLOGY.md), [Recording/workspace format](FORMAT.md) and [Feed adapter guidance](FEEDS.md).

For broader terminology, [Bookmap's main-chart documentation](https://bookmap.com/knowledgebase/docs/KB-SettingUpAndOperating-HeatmapMainChart) explains displayed liquidity and trade-volume views, and [Sierra Chart's Numbers Bars documentation](https://www.sierrachart.com/index.php?page=doc/NumbersBars.php) illustrates configurable volume-at-price comparisons. These are external product references, not claims that colors, algorithms or features match Malkari Orderflow.
