// #152 phase 1: frame time, draw calls and memory per device size and
// quality, on the full course in real time. Headless Chromium draws with
// SwiftShader (software), so these numbers compare sizes and quality
// levels with each other; they are not a device's frame rate. The summary
// carries the renderer name and a software flag for that reason.
// URL_BASE=... node measure.mjs <out-dir> [label]
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const [out = "artifacts/white-descent-perf", label = "baseline"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const qualities = (process.env.QUALITIES || "ultra,high,balanced,lite,auto").split(",");
const WARM = 2000,
  MEASURE = Number(process.env.MEASURE_MS || 10000);
// The device sizes #152 lists, at their usual pixel ratios.
const devices = [
  ["iphone", 390, 844, 3, true],
  ["iphone-land", 844, 390, 3, true],
  ["android", 360, 800, 3, true],
  ["android-land", 800, 360, 3, true],
  ["ipad", 820, 1180, 2, true],
  ["ipad-land", 1180, 820, 2, true],
  ["android-tab", 800, 1280, 2, true],
  ["android-tab-land", 1280, 800, 2, true],
  ["pc", 1280, 720, 1, false],
].filter(([name]) => !process.env.DEVICES || process.env.DEVICES.split(",").includes(name));
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
);
const rows = [];
for (const [name, width, height, dpr, touch] of devices) {
  for (const quality of qualities) {
    const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch });
    const p = await c.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(base + "?wdSeed=147&wdPerf=1#/experiments/white-descent");
    await p.getByLabel("画質").selectOption(quality);
    await p.getByRole("button", { name: "滑走をはじめる" }).click();
    await p.waitForFunction(() => document.querySelector("[data-testid=white-descent]")?.dataset.phase === "skiing");
    // The same autopilot as the demo: one gate after another.
    await p.evaluate(() => {
      const api = window.__WHITE_DESCENT__;
      const gates = [[-14, 188], [14, 320], [-14, 452], [14, 584], [-12, 716], [14, 848], [10, 940], [-14, 1060], [12, 1192], [-14, 1324], [14, 1456], [-14, 1588], [8, 1720]];
      const route = [...gates, [-15, 495]].map(([x, z]) => ({ x, z })).sort((a, b) => a.z - b.z);
      let w = 0;
      const drive = () => {
        const s = api.snapshot();
        if (s.phase !== "skiing") return;
        while (w < route.length && s.z >= route[w].z) w++;
        const t = route[w] ?? { x: 0, z: 1800 };
        const err = Math.atan2(t.x - s.x, Math.max(14, t.z - s.z)) - s.heading;
        api.setInput({ steer: Math.max(-1, Math.min(1, err * 2.5)), tuck: Math.abs(err) < 0.12, brake: false });
        requestAnimationFrame(drive);
      };
      requestAnimationFrame(drive);
    });
    await p.waitForTimeout(WARM);
    await p.evaluate(() => window.__WHITE_DESCENT__.perfReset());
    await p.waitForTimeout(MEASURE);
    const perf = await p.evaluate(() => window.__WHITE_DESCENT__.perf());
    const z = await p.evaluate(() => window.__WHITE_DESCENT__.snapshot().z);
    if (quality === "auto") await p.screenshot({ path: `${out}/${label}-${name}.jpg`, quality: 70 });
    rows.push({ device: name, size: `${width}x${height}`, dpr, quality, z: Math.round(z), ...perf, errors });
    console.error(name, quality, perf.fps, "fps p95", perf.p95, "calls", perf.drawCalls, "res", perf.resolution);
    await c.close();
  }
}
await b.close();
writeFileSync(
  `${out}/${label}.json`,
  JSON.stringify({ label, environment: "headless Chromium, software WebGL (SwiftShader) in a cloud container; relative comparison only", warmMs: WARM, measureMs: MEASURE, rows }, null, 1),
);
