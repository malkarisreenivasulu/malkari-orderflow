import { makeRecording, scenarios } from "./data.js";
const { OrderflowStore, createOrderflowChart, parseRecording, parseWorkspace } =
  MalkariOrderflow;
const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const fmt = (n, d = 2) =>
  n === null || n === undefined
    ? "—"
    : n.toLocaleString("en-IN", {
        minimumFractionDigits: d,
        maximumFractionDigits: d,
      });
const utc = (t) => new Date(t).toISOString().slice(11, 19) + " UTC";
let recording,
  store,
  chart,
  frame,
  cursor = 0,
  playing = false,
  streaming = false,
  streamIndex = 0,
  lastTime = 0,
  lastRender = 0,
  speed = 5,
  mode = "footprint",
  theme = "dark",
  range = 0,
  restoredFrom = null,
  valueAreaPercent = 0.7,
  staleMs = 2000,
  intervalMs = 10000,
  priceStep = 0.5,
  ratio = 3,
  minVolume = 100,
  stackCount = 3,
  barCount = 14,
  bubbleSize = 300,
  selectedBar = null;
function toast(t) {
  $("#toast").textContent = t;
  $("#toast").classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $("#toast").classList.remove("show"), 2800);
}
function download(name, text, type = "application/json") {
  const blob = text instanceof Blob ? text : new Blob([text], { type }),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function fullStart() {
  return recording.events[0]?.ts ?? 0;
}
function fullEnd() {
  return recording.events.at(-1)?.ts ?? 0;
}
function load(raw) {
  const parsed = parseRecording(raw),
    next = new OrderflowStore(parsed.tickSize, 100000);
  next.setData(parsed.events);
  const proposedCursor = Math.min(
    next.end,
    Math.max(next.start, (parsed.events[0]?.ts ?? 0) + 350000),
  );
  next.snapshot({
    until: proposedCursor,
    from: next.start,
    priceStep: parsed.tickSize * 10,
    intervalMs,
    imbalanceRatio: ratio,
    minImbalanceVolume: minVolume,
    stackedLevels: stackCount,
  });
  chart?.destroy();
  recording = parsed;
  store = next;
  playing = false;
  streaming = false;
  cursor = Math.min(fullEnd(), Math.max(store.start, fullStart() + 350000));
  selectedBar = null;
  restoredFrom = null;
  valueAreaPercent = 0.7;
  staleMs = 2000;
  priceStep = parsed.tickSize * 10;
  $("#price-step").innerHTML = [1, 5, 10, 20]
    .map(
      (n) =>
        `<option value="${n * parsed.tickSize}" ${n === 10 ? "selected" : ""}>${fmt(n * parsed.tickSize, n * parsed.tickSize < 0.01 ? 4 : 2)}</option>`,
    )
    .join("");
  chart = createOrderflowChart($("#chart"), store, {
    mode,
    barCount,
    theme,
    profile: $("#profile").checked,
    ema: $("#ema").checked,
    vwap: $("#vwap").checked,
    largeTradeSize: bubbleSize,
  });
  $("#symbol").textContent = recording.symbol;
  $("#instrument-meta").textContent =
    recording.currency +
    " · " +
    (recording.synthetic ? "Synthetic recording" : "Local import") +
    " · UTC";
  $("#source").textContent = recording.synthetic
    ? "SYNTHETIC RECORDING"
    : "LOCAL RECORDING";
  setTool("inspect");
  render();
}
function setMode(m) {
  mode = m;
  chart?.setOptions({
    mode: m,
    barCount: m === "footprint" ? barCount : Math.max(barCount, 35),
  });
  document
    .querySelectorAll("[data-mode]")
    .forEach((b) => b.classList.toggle("active", b.dataset.mode === m));
  $("#chart-hint").textContent =
    m === "footprint"
      ? "Zoom in for numbers · drag to pan · UTC timestamps"
      : "Recorded snapshots and trades · drag to pan · UTC";
}
function stop() {
  playing = false;
  lastTime = 0;
}
function seek(t) {
  if (streaming) {
    toast("Stop the stream simulator before seeking.");
    return;
  }
  stop();
  cursor = Math.max(store.start, Math.min(fullEnd(), t));
  render();
}
function render() {
  const from = range
    ? Math.max(store.start, cursor - range * 1000)
    : Math.min(cursor, Math.max(store.start, restoredFrom ?? store.start));
  frame = store.snapshot({
    until: cursor,
    from,
    intervalMs,
    priceStep,
    imbalanceRatio: ratio,
    minImbalanceVolume: minVolume,
    stackedLevels: stackCount,
    valueAreaPercent,
    staleMs,
  });
  chart.setFrame(frame);
  const coverage = frame.volume
      ? (100 * frame.classifiedVolume) / frame.volume
      : 0,
    latest = frame.bars.at(-1),
    stacked = frame.bars.reduce(
      (n, b) =>
        n + b.levels.filter((l) => l.stackedBuy || l.stackedSell).length,
      0,
    );
  const metrics = [
    [
      "Last traded",
      fmt(frame.lastPrice),
      recording.currency + " · supplied prints",
    ],
    [
      "Range delta",
      (frame.delta >= 0 ? "+" : "") + fmt(frame.delta, 0),
      fmt(coverage, 1) + "% aggressor coverage",
    ],
    [
      "Traded volume",
      fmt(frame.volume, 0),
      range ? "Last " + range + " seconds" : "Observed recording",
    ],
    [
      "Range POC",
      fmt(frame.poc),
      "Contiguous " + fmt(valueAreaPercent * 100, 0) + "% value area",
    ],
    [
      "Displayed spread",
      fmt(frame.spread),
      frame.book
        ? "Snapshot " + fmt(frame.bookAgeMs, 0) + " ms old"
        : "No current valid book",
    ],
    [
      "Stacked levels",
      fmt(stacked, 0),
      ratio + ":1 · ≥" + stackCount + " consecutive",
    ],
  ];
  $("#metrics").innerHTML = metrics
    .map(
      (v, i) =>
        `<div class="metric"><span>${v[0]}</span><strong class="${i === 1 ? (frame.delta >= 0 ? "buy-text" : "sell-text") : i === 3 ? "gold-text" : ""}">${esc(v[1])}</strong><small>${esc(v[2])}</small></div>`,
    )
    .join("");
  $("#last-price").textContent = fmt(frame.lastPrice);
  $("#clock").textContent = utc(cursor);
  $("#progress").textContent = streaming
    ? "SIMULATED STREAM"
    : Math.round((cursor - fullStart()) / 1000) +
      " / " +
      Math.round((fullEnd() - fullStart()) / 1000) +
      "s";
  $("#scrub").value = String(
    (1000 * (cursor - fullStart())) / Math.max(1, fullEnd() - fullStart()),
  );
  $("#play").textContent = playing ? "Ⅱ" : "▶";
  $("#play").setAttribute(
    "aria-label",
    playing ? "Pause recording" : "Play recording",
  );
  $("#simulate").textContent = streaming
    ? "Stop simulator"
    : "Stream simulator";
  $("#scrub").disabled = streaming;
  ["beginning", "step-back", "step", "play", "speed"].forEach(
    (id) => ($("#" + id).disabled = streaming),
  );
  renderDepth();
  renderProfile();
  renderScanner();
  renderTape();
  renderMicroscope();
  $("#imbalance-config").textContent = ratio + ":1 · " + stackCount + " LEVELS";
  const warnings = [];
  if (!frame.book)
    warnings.push("Depth unavailable: gap, missing or stale snapshot.");
  if (frame.gaps)
    warnings.push(frame.gaps + " explicit gap marker(s) in this range.");
  if (frame.dropped)
    warnings.push(
      frame.dropped +
        " old events evicted; analytics cover retained events only.",
    );
  if (coverage < 100)
    warnings.push(
      fmt(100 - coverage, 1) + "% of volume has unknown aggressor side.",
    );
  $("#quality").className =
    "quality" + (!frame.book || frame.gaps || frame.dropped ? " warning" : "");
  $("#quality").innerHTML =
    "<strong>" +
    (!frame.book ? "Recording needs context" : "Data context") +
    "</strong>" +
    warnings.map(esc).join("<br>") +
    '<p style="margin-top:8px">' +
    esc(recording.source) +
    "</p>";
}
function renderDepth() {
  const book = frame.book;
  $("#book-status").textContent = book
    ? "SNAPSHOT ≤ " + fmt(staleMs / 1000, 1) + "s"
    : "UNAVAILABLE";
  if (!book) {
    $("#dom").innerHTML =
      '<div class="empty">No valid depth at this cursor. A full snapshot is required after a gap. Stale quotes are not carried forward.</div>';
    $("#book-foot").textContent = "No fabricated depth or queue position.";
    return;
  }
  const bids = book.bids.slice(0, 8),
    asks = book.asks.slice(0, 8),
    max = Math.max(...bids.map((l) => l[1]), ...asks.map((l) => l[1]));
  const row = (l, bid) =>
    `<div class="dom-row"><i class="bar ${bid ? "" : "ask"}" style="width:${(33 * l[1]) / max}%"></i><span class="${bid ? "buy-text" : ""}">${bid ? fmt(l[1], 0) : ""}</span><span>${fmt(l[0])}</span><span class="${bid ? "" : "sell-text"}">${bid ? "" : fmt(l[1], 0)}</span></div>`;
  $("#dom").innerHTML =
    '<div class="dom-head"><span>BID QTY</span><span>PRICE</span><span>ASK QTY</span></div>' +
    asks
      .reverse()
      .map((l) => row(l, false))
      .join("") +
    '<div class="dom-row mid"><span></span><span>' +
    "SPREAD " +
    fmt(frame.spread) +
    "</span><span></span></div>" +
    bids.map((l) => row(l, true)).join("");
  $("#book-foot").innerHTML =
    'Top-five imbalance <strong class="' +
    (frame.bookImbalance >= 0 ? "buy-text" : "sell-text") +
    '">' +
    fmt(frame.bookImbalance * 100, 1) +
    "%</strong><br>Displayed snapshots, not order-level queue data.";
}
function renderProfile() {
  $("#profile-summary").innerHTML = [
    ["POC", frame.poc],
    ["VAH", frame.valueAreaHigh],
    ["VAL", frame.valueAreaLow],
  ]
    .map(
      ([label, value]) => "<span>" + label + "<b>" + fmt(value) + "</b></span>",
    )
    .join("");
  const rows = [...frame.profile].reverse(),
    max = Math.max(1, ...rows.map((l) => l.volume));
  $("#profile-bars").innerHTML =
    rows
      .map(
        (l) =>
          `<div class="profile-row ${l.price === frame.poc ? "poc-row" : ""}"><span>${fmt(l.price)}</span><div class="bars"><i class="buy" style="width:${(100 * l.buy) / max}%"></i><i class="sell" style="width:${(100 * l.sell) / max}%"></i><i style="background:#8893aa;width:${(100 * l.unknown) / max}%"></i></div><em>${fmt(l.volume, 0)}</em></div>`,
      )
      .join("") || '<p class="empty">No observed trade volume.</p>';
}
function renderScanner() {
  const rows = frame.bars
    .filter((b) => b.levels.some((l) => l.stackedBuy || l.stackedSell))
    .slice(-5)
    .reverse();
  $("#scanner").innerHTML = rows.length
    ? rows
        .map((b) => {
          const buy = b.levels.filter((l) => l.stackedBuy),
            sell = b.levels.filter((l) => l.stackedSell);
          return `<div class="scan-row"><span>${utc(b.time)}<b class="${buy.length ? "buy-text" : "sell-text"}">${buy.length ? buy.length + " stacked buy levels" : sell.length + " stacked sell levels"}</b></span><button data-focus="${b.time + intervalMs - 1}">Inspect bar</button></div>`;
        })
        .join("")
    : '<div class="empty">No stacked diagonal imbalances at these settings. Try the Initiative buying recording, or inspect the price-level table below.</div>';
}
function renderMicroscope() {
  const bars = frame.bars;
  if (!bars.some((b) => b.time === selectedBar)) selectedBar = null;
  const active =
    selectedBar === null
      ? bars.at(-1)
      : bars.find((b) => b.time === selectedBar);
  $("#bar-inspect").innerHTML =
    '<option value="latest">Latest observed bar</option>' +
    bars
      .slice(-100)
      .reverse()
      .map(
        (b) =>
          `<option value="${b.time}" ${b.time === selectedBar ? "selected" : ""}>${utc(b.time)}</option>`,
      )
      .join("");
  $("#bar-levels").innerHTML = active
    ? "<table><thead><tr><th>Price</th><th>Sell</th><th>Buy</th><th>Unknown</th><th>Delta</th><th>Structure</th></tr></thead><tbody>" +
      [...active.levels]
        .reverse()
        .map(
          (l) =>
            `<tr><td class="${l.price === active.poc ? "gold-text" : ""}">${fmt(l.price)}${l.price === active.poc ? " · POC" : ""}</td><td class="sell-text">${fmt(l.sell, 0)}</td><td class="buy-text">${fmt(l.buy, 0)}</td><td>${fmt(l.unknown, 0)}</td><td>${fmt(l.buy - l.sell, 0)}</td><td>${l.stackedBuy ? "Stacked buy" : l.stackedSell ? "Stacked sell" : l.buyImbalance ? "Buy imbalance" : l.sellImbalance ? "Sell imbalance" : "—"}</td></tr>`,
        )
        .join("") +
      "</tbody></table>"
    : '<p class="empty">No observed bar to inspect.</p>';
}
function renderTape() {
  const min = Number($("#tape-filter").value),
    rows = frame.tape
      .filter((t) => t.size >= min)
      .slice(-12)
      .reverse();
  $("#tape").innerHTML =
    '<div class="tape-row" style="color:var(--muted)"><span>TIME · UTC</span><span>PRICE</span><span>SIZE</span></div>' +
    rows
      .map(
        (t) =>
          `<div class="tape-row ${t.side === "buy" ? "buy-text" : t.side === "sell" ? "sell-text" : ""}"><span>${new Date(t.ts).toISOString().slice(11, 19)}</span><span>${fmt(t.price)}</span><span>${fmt(t.size, 0)}</span></div>`,
      )
      .join("") +
    (rows.length
      ? ""
      : '<p class="empty">No matching prints among the latest 100 observed trades.</p>');
}
$("#bar-inspect").onchange = (e) => {
  selectedBar = e.target.value === "latest" ? null : Number(e.target.value);
  renderMicroscope();
};
$("#chart").addEventListener("orderflow:select", (e) => {
  selectedBar = e.detail.time;
  renderMicroscope();
});
$("#scenario").innerHTML =
  scenarios
    .map((s) => `<option value="${s.id}">${esc(s.name)}</option>`)
    .join("") +
  '<option value="local" hidden>Local recording</option><option value="stream" hidden>Synthetic event stream</option>';
$("#scenario").onchange = (e) => {
  if (scenarios.some((s) => s.id === e.target.value))
    load(makeRecording(e.target.value));
};
for (const b of document.querySelectorAll("[data-mode]"))
  b.onclick = () => setMode(b.dataset.mode);
$("#interval").onchange = (e) => {
  intervalMs = Number(e.target.value);
  render();
};
$("#price-step").onchange = (e) => {
  priceStep = Number(e.target.value);
  render();
};
$("#ratio").onchange = (e) => {
  ratio = Number(e.target.value);
  render();
};
$("#profile-range").onchange = (e) => {
  range = Number(e.target.value);
  restoredFrom = null;
  render();
};
["vwap", "ema", "profile"].forEach(
  (id) =>
    ($("#" + id).onchange = (e) =>
      chart.setOptions({ [id]: e.target.checked })),
);
$("#tape-filter").onchange = renderTape;
$("#play").onclick = () => {
  if (streaming) return;
  if (cursor >= fullEnd()) cursor = store.start;
  playing = !playing;
  lastTime = 0;
  render();
};
$("#beginning").onclick = () => seek(fullStart());
$("#step").onclick = () =>
  seek(recording.events.find((e) => e.ts > cursor)?.ts ?? fullEnd());
$("#step-back").onclick = () =>
  seek(recording.events.filter((e) => e.ts < cursor).at(-1)?.ts ?? fullStart());
$("#speed").onchange = (e) => (speed = Number(e.target.value));
$("#scrub").oninput = (e) =>
  seek(
    fullStart() + ((fullEnd() - fullStart()) * Number(e.target.value)) / 1000,
  );
$("#simulate").onclick = () => {
  if (streaming) {
    streaming = false;
    playing = false;
    recording = { ...recording, events: store.exportEvents() };
    $("#source").textContent = "CAPTURED SYNTHETIC STREAM";
    render();
    return;
  }
  load(makeRecording("rotation"));
  cursor = fullStart() + 30000;
  streamIndex = recording.events.findIndex((e) => e.ts > cursor);
  store.setData(recording.events.slice(0, streamIndex));
  streaming = true;
  playing = false;
  lastTime = 0;
  $("#scenario").value = "stream";
  $("#source").textContent = "SYNTHETIC STREAM";
  chart.fit();
  render();
  toast(
    "Synthetic events now arrive through store.append(). No live exchange connection.",
  );
};
function setTool(tool) {
  chart?.setOptions({ drawingTool: tool });
  ["inspect", "horizontal", "trend"].forEach((t) =>
    $("#tool-" + t).classList.toggle("active", t === tool),
  );
}
["inspect", "horizontal", "trend"].forEach(
  (t) =>
    ($("#tool-" + t).onclick = () => {
      setTool(t);
      if (t === "trend") toast("Select two chart points to draw a trend line.");
      if (t === "horizontal")
        toast("Select a chart price to draw a horizontal level.");
    }),
);
$("#undo").onclick = () => chart.undoDrawing();
$("#clear").onclick = () => chart.clearDrawings();
$("#fit").onclick = () => chart.fit();
$("#png").onclick = async () =>
  download("malkari-orderflow-chart.png", await chart.exportPNG());
$("#theme").onclick = () => {
  theme = theme === "dark" ? "light" : "dark";
  document.body.classList.toggle("light", theme === "light");
  chart.setOptions({ theme });
};
$("#settings-open").onclick = () => {
  $("#bar-count").value = chart.getOptions().barCount;
  $("#settings-error").textContent = "";
  $("#settings-dialog").showModal();
};
$("#apply-settings").onclick = () => {
  try {
    const next = {
      min: Number($("#min-volume").value),
      stack: Number($("#stack-count").value),
      bars: Number($("#bar-count").value),
      bubble: Number($("#bubble-size").value),
    };
    if (
      !Number.isFinite(next.min) ||
      next.min < 1 ||
      next.min > 1e9 ||
      !Number.isInteger(next.stack) ||
      next.stack < 2 ||
      next.stack > 10 ||
      !Number.isInteger(next.bars) ||
      next.bars < 4 ||
      next.bars > 300 ||
      !Number.isFinite(next.bubble) ||
      next.bubble < 1 ||
      next.bubble > 1e9
    )
      throw Error("Use values within the displayed limits.");
    minVolume = next.min;
    stackCount = next.stack;
    barCount = next.bars;
    bubbleSize = next.bubble;
    chart.setOptions({ barCount, largeTradeSize: bubbleSize });
    render();
    $("#settings-dialog").close();
  } catch (e) {
    $("#settings-error").textContent = e.message;
  }
};
$("#import-open").onclick = () => {
  $("#import-error").textContent = "";
  $("#import-dialog").showModal();
};
$("#import-file").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    if (f.size > 30000000) throw Error("File exceeds 30 MB limit");
    const raw = JSON.parse(await f.text());
    if (raw.recording) {
      const w = parseWorkspace(raw);
      load(w.recording);
      cursor = w.cursor;
      intervalMs = w.analytics.intervalMs;
      priceStep = w.analytics.priceStep;
      ratio = w.analytics.imbalanceRatio;
      minVolume = w.analytics.minImbalanceVolume;
      stackCount = w.analytics.stackedLevels;
      barCount = w.chart.barCount;
      bubbleSize = w.chart.largeTradeSize;
      range = 0;
      restoredFrom = w.analytics.from ?? store.start;
      valueAreaPercent = w.analytics.valueAreaPercent;
      staleMs = w.analytics.staleMs;
      mode = w.chart.mode;
      theme = w.chart.theme;
      chart.setOptions(w.chart);
      for (const d of w.drawings) chart.addDrawing(d);
      $("#interval").value = String(intervalMs);
      $("#ratio").value = String(ratio);
      $("#profile-range").value = "0";
      if (
        ![...$("#price-step").options].some(
          (o) => Number(o.value) === priceStep,
        )
      )
        $("#price-step").add(new Option(fmt(priceStep), String(priceStep)));
      $("#price-step").value = String(priceStep);
      ["vwap", "ema", "profile"].forEach(
        (k) => ($("#" + k).checked = w.chart[k]),
      );
      document.body.classList.toggle("light", theme === "light");
      document
        .querySelectorAll("[data-mode]")
        .forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
      render();
    } else load(parseRecording(raw));
    $("#scenario").value = "local";
    $("#import-dialog").close();
    toast("Recording loaded locally. No upload.");
  } catch (error) {
    $("#import-error").textContent = error.message;
  } finally {
    e.target.value = "";
  }
};
$("#export").onclick = () =>
  download(
    "malkari-orderflow-workspace.json",
    JSON.stringify(
      {
        version: 1,
        recording: { ...recording, events: store.exportEvents() },
        cursor,
        analytics: frame.options,
        chart: chart.getOptions(),
        drawings: chart.getDrawings(),
      },
      null,
      2,
    ),
  );
$("#scanner").onclick = (e) => {
  const b = e.target.closest("[data-focus]");
  if (b) {
    seek(Number(b.dataset.focus));
    chart.fit();
  }
};
window.addEventListener("keydown", (e) => {
  if (
    e.target.closest("input,select,button,dialog") ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey
  )
    return;
  if (e.code === "Space") {
    e.preventDefault();
    $("#play").click();
  }
  if (e.key === "ArrowRight") {
    e.preventDefault();
    $("#step").click();
  }
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    $("#step-back").click();
  }
});
function animate(now) {
  if (playing || streaming) {
    if (lastTime) {
      const advance = Math.min(250, now - lastTime) * (streaming ? 5 : speed);
      cursor = Math.min(fullEnd(), cursor + advance);
      if (streaming) {
        let end = streamIndex;
        while (
          end < recording.events.length &&
          recording.events[end].ts <= cursor
        )
          end++;
        if (end > streamIndex) {
          store.append(recording.events.slice(streamIndex, end));
          streamIndex = end;
        }
      }
    }
    if (now - lastRender >= 120 || cursor >= fullEnd()) {
      render();
      lastRender = now;
    }
    if (cursor >= fullEnd()) {
      playing = false;
      if (streaming) {
        streaming = false;
        $("#source").textContent = "SYNTHETIC STREAM ENDED";
      }
      render();
    }
    lastTime = now;
  }
  requestAnimationFrame(animate);
}
load(makeRecording());
requestAnimationFrame(animate);
window.orderflowLab = {
  get frame() {
    return structuredClone(frame);
  },
  get cursor() {
    return cursor;
  },
  get chart() {
    return chart;
  },
  get store() {
    return store;
  },
  get streaming() {
    return streaming;
  },
  seek,
  load,
  setMode,
};
