# Recording and workspace formats

## Recording v1

```json
{"version":1,"symbol":"DEMO","currency":"INR","tickSize":0.05,"synthetic":true,"source":"Synthetic sample","events":[
 {"id":"B1","ts":1796010300000,"type":"book","bids":[[100,500]],"asks":[[100.05,600]]},
 {"id":"T1","ts":1796010300100,"type":"trade","price":100.05,"size":20,"side":"buy"},
 {"id":"G1","ts":1796010302000,"type":"gap","reason":"Known capture discontinuity"}
]}
```

- `version`: 1. `symbol`: nonempty <=80 chars; `currency`: descriptive unit label <=8 chars, not FX conversion. `tickSize`: 0.000001–100000. `synthetic`: explicit boolean; `source`: <=500 chars.
- `events`: 0–200000 chronological events. Unique IDs in each loaded recording, <=100 chars. UTC integer epoch milliseconds in range 2000-01-01 through 2100-01-01 boundary. Equal timestamps are processed as one cutoff group.
- Trade: positive finite price <=1e12, positive size <=1e9, side buy/sell/unknown. Unknown classification remains unknown.
- Book: 1–50 bids descending and asks ascending, no duplicate prices. Positive finite prices/quantities, bid < ask. A full snapshot; deltas are not accepted.
- Gap: nonempty reason <=500 chars. Invalidates depth until the next full snapshot.

Browser file limit: 30,000,000 bytes; JSON parser text limit: 30,000,000 characters. Object-based SDK ingestion is row-bounded rather than serialized-byte-bounded. Limits do not guarantee all devices can render the maximum input at every setting.

Unknown object fields are discarded by recording validation. This is not general PII anonymization: names/source/reasons may still contain private data. Metadata is not independently verified.

## Retention

`OrderflowStore` defaults to 100000 resident events; configured capacity is integer 100–200000. Oversized loads retain the newest capacity events and report evictions. Append batches validate before mutation and reject old timestamps or IDs duplicated among resident events. Use globally unique IDs in your adapter; eviction removes old IDs from the resident guard. Gaps/books evicted from the buffer cannot be reconstructed. A missing retained book stays unavailable.

## Workspace v1

Export workspace creates `{version,recording,cursor,analytics,chart,drawings}`. It includes the **full retained recording**, including events after the cursor. It is not a cursor-redacted training export or an anonymous share card.

The same import dialog accepts workspace exports. Validation checks the recording, cursor, analytics, chart settings and <=100 drawings before replacing the current data. `parseWorkspace` is also exported for developers. Drawings are horizontal price levels or two-point trend coordinates, with finite positive values and unique bounded IDs.

The UI exposes a subset of all SDK analytic settings. For custom SDK-built workspaces, use supported UI selector values for the most predictable control display; the renderer/engine accept their documented broader validated ranges. Cursor restoration must fall within the retained window.

## Public samples

`examples/rotation.json`, `initiative.json`, `gap.json` are generated deterministically by `demo/data.js`. They contain no exchange or broker recordings. Use synthetic or redistribution-permitted data in contributions and screenshots.
