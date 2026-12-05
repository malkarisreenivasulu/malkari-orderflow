import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { devices } from "playwright";
import { testHost, testBrowser } from "./harness.mjs";
import { makeRecording } from "../demo/data.js";
const host = await testHost(),
  browser = await testBrowser();
try {
  const p = await browser.newPage({
      viewport: { width: 1700, height: 1400 },
      deviceScaleFactor: 1,
    }),
    errors = [],
    network = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (
      r.resourceType() === "fetch" ||
      r.resourceType() === "xhr" ||
      r.method() !== "GET"
    )
      network.push(r.url());
  });
  await p.goto(host.base, { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.orderflowLab?.frame.volume > 0);
  assert.equal(await p.locator(".metric").count(), 6);
  assert.ok(
    await p.evaluate(() =>
      orderflowLab.frame.bars.every(
        (b) => b.levels.reduce((s, l) => s + l.volume, 0) === b.volume,
      ),
    ),
  );
  const canvas = p.locator("#chart canvas"),
    box = await canvas.boundingBox();
  assert.ok(box.width > 500);
  await p.locator('.mode-switch [data-mode="heatmap"]').click();
  assert.equal(
    await p.evaluate(() => orderflowLab.chart.getOptions().mode),
    "heatmap",
  );
  await p.locator('.mode-switch [data-mode="candles"]').click();
  await p.locator('.mode-switch [data-mode="footprint"]').click();
  await p.locator("#tool-horizontal").click();
  await p.mouse.click(box.x + box.width * 0.4, box.y + 150);
  assert.equal(
    await p.evaluate(() => orderflowLab.chart.getDrawings().length),
    1,
  );
  await p.locator("#tool-trend").click();
  await p.mouse.click(box.x + 100, box.y + 160);
  await p.mouse.click(box.x + 300, box.y + 220);
  assert.equal(
    await p.evaluate(() => orderflowLab.chart.getDrawings().length),
    2,
  );
  await p.locator("#undo").click();
  assert.equal(
    await p.evaluate(() => orderflowLab.chart.getDrawings().length),
    1,
  );
  await p.locator("#clear").click();
  assert.equal(
    await p.evaluate(() => orderflowLab.chart.getDrawings().length),
    0,
  );
  await p.locator("#tool-inspect").click();
  const initial = await p.evaluate(() => orderflowLab.cursor);
  await p.locator("#step").click();
  assert.ok((await p.evaluate(() => orderflowLab.cursor)) > initial);
  await p.locator("#step-back").click();
  assert.equal(await p.evaluate(() => orderflowLab.cursor), initial);
  await p.locator("#play").click();
  await p.waitForTimeout(250);
  await p.locator("#play").click();
  assert.ok((await p.evaluate(() => orderflowLab.cursor)) > initial);
  await p.locator("#interval").selectOption("5000");
  assert.equal(
    await p.evaluate(() => orderflowLab.frame.options.intervalMs),
    5000,
  );
  await p.locator("#ratio").selectOption("4");
  assert.equal(
    await p.evaluate(() => orderflowLab.frame.options.imbalanceRatio),
    4,
  );
  await p.locator("#profile-range").selectOption("60");
  assert.ok((await p.evaluate(() => orderflowLab.frame.bars.length)) <= 13);
  await p.locator("#profile-range").selectOption("0");
  await p.locator("#interval").selectOption("10000");
  await p.locator("#ratio").selectOption("3");
  await p.locator("#settings-open").click();
  await p.locator("#stack-count").fill("1");
  await p.locator("#apply-settings").click();
  assert.ok((await p.locator("#settings-error").innerText()).length > 0);
  await p.locator("#stack-count").fill("3");
  await p.locator("#apply-settings").click();
  assert.equal(await p.locator("#settings-dialog").isVisible(), false);
  await p.locator("#scenario").selectOption("gap");
  await p.evaluate(() => orderflowLab.seek(orderflowLab.store.start + 275000));
  assert.equal(await p.evaluate(() => orderflowLab.frame.book), null);
  assert.ok((await p.locator("#dom").innerText()).includes("No valid depth"));
  await p.evaluate(() => orderflowLab.seek(orderflowLab.store.start + 283000));
  assert.ok(await p.evaluate(() => !!orderflowLab.frame.book));
  await p.locator("#import-open").click();
  await p.locator("#import-file").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"version":2}'),
  });
  await p.waitForFunction(
    () => document.querySelector("#import-error").textContent.length > 0,
  );
  const local = makeRecording();
  local.synthetic = false;
  local.symbol = '<img src=x onerror="window.INJECTED=1">';
  await p.locator("#import-file").setInputFiles({
    name: "local.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(local)),
  });
  await p.waitForFunction(
    () => document.querySelector("#source").textContent === "LOCAL RECORDING",
  );
  assert.equal(await p.evaluate(() => window.INJECTED), undefined);
  assert.deepEqual(network, []);
  let d = p.waitForEvent("download");
  await p.locator("#png").click();
  assert.equal((await d).suggestedFilename(), "malkari-orderflow-chart.png");
  d = p.waitForEvent("download");
  await p.locator("#export").click();
  const workspaceDownload = await d;
  assert.equal(
    workspaceDownload.suggestedFilename(),
    "malkari-orderflow-workspace.json",
  );
  let workspaceText = "";
  for await (const chunk of await workspaceDownload.createReadStream())
    workspaceText += chunk.toString();
  await p.locator("#import-open").click();
  await p.locator("#import-file").setInputFiles({
    name: "workspace.json",
    mimeType: "application/json",
    buffer: Buffer.from(workspaceText),
  });
  await p.waitForFunction(() => !document.querySelector("#import-dialog").open);
  assert.equal(
    await p.evaluate(() => orderflowLab.frame.volume),
    JSON.parse(workspaceText)
      .recording.events.filter(
        (e) => e.type === "trade" && e.ts <= JSON.parse(workspaceText).cursor,
      )
      .reduce((sum, e) => sum + e.size, 0),
  );
  await p.locator("#simulate").click();
  await p.waitForFunction(() => orderflowLab.streaming);
  const size = await p.evaluate(() => orderflowLab.store.size);
  await p.waitForTimeout(400);
  assert.ok((await p.evaluate(() => orderflowLab.store.size)) > size);
  assert.equal(await p.locator("#scrub").isDisabled(), true);
  await p.locator("#simulate").click();
  assert.equal(await p.evaluate(() => orderflowLab.streaming), false);
  if (!process.env.DEMO_URL) {
    mkdirSync("demo/shots", { recursive: true });
    await p.locator("#scenario").selectOption("initiative");
    await p.locator("#toast").evaluate((el) => el.classList.remove("show"));
    await p.waitForTimeout(300);
    await p.mouse.move(0, 0);
    await p.screenshot({ path: "demo/shots/footprint.png" });
    await p.locator('.mode-switch [data-mode="heatmap"]').click();
    await p.locator("#vwap").check();
    await p.locator("#profile").check();
    await p.screenshot({ path: "demo/shots/heatmap.png" });
    await p.locator("#theme").click();
    await p.waitForFunction(
      () =>
        orderflowLab.chart.canvas.getContext("2d").getImageData(0, 0, 1, 1)
          .data[0] > 200,
    );
    await p.screenshot({ path: "demo/shots/light.png" });
    await p.locator("#theme").click();
    await p.locator('.mode-switch [data-mode="footprint"]').click();
    await p.locator("#settings-open").click();
    await p.screenshot({ path: "demo/shots/settings.png" });
    await p.locator("#settings-dialog .close").click();
    await p.locator("#scenario").selectOption("gap");
    await p.evaluate(() =>
      orderflowLab.seek(orderflowLab.store.start + 275000),
    );
    await p.screenshot({ path: "demo/shots/gap.png" });
  }
  // Sparse time series must not invent a bar when hovering through a gap.
  await p.evaluate(() => {
    const host = document.createElement("div");
    host.id = "sdk-probe";
    host.style.cssText =
      "position:fixed;left:80px;top:100px;width:500px;height:300px;z-index:99";
    document.body.appendChild(host);
    const s = new MalkariOrderflow.OrderflowStore(0.5);
    const t = 1796010300000;
    s.setData([
      { id: "a", ts: t + 100, type: "trade", price: 100, size: 1, side: "buy" },
      {
        id: "b",
        ts: t + 60000,
        type: "trade",
        price: 101,
        size: 1,
        side: "sell",
      },
    ]);
    const c = MalkariOrderflow.createOrderflowChart(host, s, {
      profile: false,
      barCount: 4,
    });
    window.probeChart = c;
    window.probeLabels = [];
    const ctx = c.canvas.getContext("2d"),
      original = ctx.fillText.bind(ctx);
    ctx.fillText = (...args) => {
      window.probeLabels.push(args[0]);
      return original(...args);
    };
    c.setFrame(s.snapshot());
  });
  await p.mouse.move(290, 180);
  await p.waitForFunction(() =>
    window.probeLabels.some((t) => t.includes("No recorded bar")),
  );
  await p.evaluate(() => {
    probeChart.destroy();
    probeChart.destroy();
    document.querySelector("#sdk-probe").remove();
  });
  const guide = await p.goto(host.base + "guide.html");
  assert.equal(guide.status(), 200);
  assert.ok(await p.locator("h1").count());
  assert.deepEqual(errors, []);
  for (const device of ["iPhone 13", "Pixel 7", "iPad Mini"]) {
    const ctx = await browser.newContext({ ...devices[device] }),
      m = await ctx.newPage(),
      errs = [];
    m.on("pageerror", (e) => errs.push(e.message));
    await m.goto(host.base, { waitUntil: "networkidle" });
    await m.waitForFunction(() => window.orderflowLab?.frame.volume > 0);
    assert.ok(
      await m.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      device + " portrait overflow",
    );
    await m.locator('.mode-switch [data-mode="heatmap"]').tap();
    if (device === "Pixel 7" && process.env.PLAYWRIGHT_BROWSER !== "webkit") {
      await m.locator("#chart canvas").scrollIntoViewIfNeeded();
      const b = await m.locator("#chart canvas").boundingBox();
      const before = await m.evaluate(
        () => orderflowLab.chart.getOptions().barCount,
      );
      const client = await ctx.newCDPSession(m);
      const x = b.x + b.width * 0.45,
        y = b.y + 100;
      await client.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [
          { x: x - 20, y, id: 1 },
          { x: x + 20, y, id: 2 },
        ],
      });
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [
          { x: x - 45, y, id: 1 },
          { x: x + 45, y, id: 2 },
        ],
      });
      await client.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      assert.ok(
        (await m.evaluate(() => orderflowLab.chart.getOptions().barCount)) <
          before,
      );
      await client.detach();
    }
    await m.locator("#step").tap();
    await m.locator("#settings-open").tap();
    await m.locator("#apply-settings").tap();
    if (!process.env.DEMO_URL && device === "iPhone 13") {
      await m.evaluate(() =>
        scrollTo(
          0,
          document.querySelector(".chart-card").getBoundingClientRect().top +
            scrollY -
            10,
        ),
      );
      await m.screenshot({ path: "demo/shots/mobile.png" });
    }
    await m.setViewportSize({
      width: devices[device].viewport.height,
      height: devices[device].viewport.width,
    });
    assert.ok(
      await m.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      device + " landscape overflow",
    );
    assert.deepEqual(errs, []);
    await ctx.close();
    console.log(
      device + ": modes, replay, settings and portrait/landscape passed.",
    );
  }
  console.log(
    "Browser checks passed: chart lifecycle, modes, drawings, replay, settings, aggregation, gaps, local imports, escaping, exports, streaming simulator and responsive layouts.",
  );
} finally {
  await browser.close();
  await host.close();
}
