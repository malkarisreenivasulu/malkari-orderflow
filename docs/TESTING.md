# Verification

`npm test` covers hand-computed volume/VWAP/delta, intrabar CVD extrema, profile/footprint conservation, range resets, cursor boundaries, gaps/staleness, atomic append, retained-buffer compaction, contiguous value area, diagonal/stacked flags, unknown-volume suppression, schema failures, workspace/drawing validation and empty data.

Browser checks cover three chart modes, drawing creation/undo/clear, event stepping/playback, interval/grouping settings, rejected imports and escaped labels, workspace roundtrip, PNG/JSON downloads, synthetic append-based streaming and data gaps. Chromium/WebKit run with phone/tablet portrait/landscape emulation; Chromium also exercises a two-touch pinch through DevTools input events. These are emulations, not physical-device certification.

Packed-consumer checks install a fresh tarball, import ESM/CommonJS and compile strict TS/CTS NodeNext consumers. CI runs engine checks on Linux/macOS/Windows and browser checks in Chromium/WebKit. Generated synthetic samples must regenerate without a Git diff.

`npm run bench` reports local Node timings for 1000-event append batches and snapshots over a 100000-event synthetic recording. This measures computation, not rendering FPS, exchange latency or platform superiority. Browser rendering and maximum input behavior depend on device, price cardinality, grouping and visible bar count.

Local browser tests produce actual synthetic screenshots. `DEMO_URL=... npm run test:browser` checks a deployed site without rewriting captures. The heuristic secret scan does not establish that arbitrary imported/exported content is anonymized.
