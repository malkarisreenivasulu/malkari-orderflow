# Connecting a data source

The SDK is provider-neutral. v0.1 ships normalized JSON ingestion and a clearly labeled synthetic streaming simulator. It does not ship a live Jainam/XTS/Kite/Binance connection, access private feed servers, or place orders.

A host adapter should:

1. Normalize timestamps to UTC integer milliseconds and preserve exchange/capture ordering. Handle late/out-of-order events upstream rather than silently changing them.
2. Emit globally unique IDs. Supply aggressor side only if known from source fields or an independently documented classifier; otherwise use unknown.
3. Reconstruct native book deltas into valid full snapshots upstream, if the source requires it. Do not treat partial changes as complete snapshots.
4. Detect source-native sequence discontinuities, disconnects or dropped capture messages and emit gap markers. Reset/rebuild book state before emitting a new full snapshot.
5. Batch ordered events with `store.append(batch)`. Select an analytics range/cursor and call `chart.setFrame(store.snapshot(options))` at an appropriate cadence. New data does not trigger snapshot computation automatically.
6. Monitor evictions and expose retained-window scope. Use a current data clock for staleness; the default last-event timestamp alone cannot detect a silent connection.
7. Keep credentials out of browser bundles/public repositories. Follow provider/exchange licensing; software MIT terms do not grant feed redistribution rights.

A broker quote stream that lacks trade prints or aggressor classification cannot reproduce true executed bid/ask footprints. Top-five depth cannot recreate full-market depth. Never label inferred metrics as exchange-observed facts.

The demo's Stream simulator appends deterministic generated events in small batches, uses a clearly synthetic badge, and disconnects no real services. Stopping it leaves the observed synthetic prefix available for replay/export. No external market request is made by the demo.
