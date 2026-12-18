// #150 sky presets: same seed, tick, camera, quality for every preset.
// URL_BASE=http://127.0.0.1:4197/react-laboratory/ node compare.mjs <out>
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const out = process.argv[2] || "artifacts/white-descent-sky";
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const skies = ["blue", "sunrise", "dawn", "cloudsea", "sunset", "overcast"];
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
);
const report = { version: b.version(), shots: [] };
for (const [name, viewport, touch] of [
  ["phone", { width: 390, height: 844 }, true],
  ["landscape", { width: 844, height: 390 }, true],
  ["tablet", { width: 820, height: 1180 }, true],
  ["pc", { width: 1280, height: 720 }, false],
]) {
  const c = await b.newContext({ viewport, hasTouch: touch, isMobile: touch });
  const p = await c.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.goto(base + "?wdSeed=147#/experiments/white-descent");
  for (const sky of skies) {
    await p.getByLabel("空", { exact: true }).selectOption(sky);
    await p.waitForFunction(() => !!window.__WHITE_DESCENT__);
    await p.waitForTimeout(600);
    await p.screenshot({ path: `${out}/${name}-${sky}-ready.jpg`, quality: 82 });
    // Same tick and input for every sky: manual clock, fixed steps.
    // Manual clock before start: every sky is captured at the same tick.
    await p.evaluate(() => window.__WHITE_DESCENT__.clock("manual"));
    await p.getByRole("button", { name: "滑走をはじめる" }).click();
    const frames = await p.evaluate(async () => {
      const api = window.__WHITE_DESCENT__;
      api.setInput({ steer: 0.3, tuck: true, brake: false });
      api.stepTicks(600);
      const times = [];
      let last = performance.now();
      for (let i = 0; i < 90; i++) {
        await new Promise(requestAnimationFrame);
        const t = performance.now();
        times.push(t - last);
        last = t;
      }
      times.sort((a, b) => a - b);
      return {
        tick: api.snapshot().tick,
        p50: times[45],
        p95: times[85],
      };
    });
    await p.screenshot({ path: `${out}/${name}-${sky}-ride.jpg`, quality: 82 });
    report.shots.push({ device: name, viewport, sky, ...frames });
    await p.evaluate(() => {
      const api = window.__WHITE_DESCENT__;
      api.clock("realtime");
    });
    await p.reload();
  }
  report.shots.push({ device: name, errors });
  await c.close();
}
await b.close();
writeFileSync(out + "/compare.json", JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.shots.filter((s) => s.errors || s.sky === "blue")));
