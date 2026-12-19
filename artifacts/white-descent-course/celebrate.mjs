// #150 phase 4b: the fox and the finish celebration on the full course.
// URL_BASE=... node celebrate.mjs <out-dir>
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const [out = "artifacts/white-descent-course"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
);
const report = { version: b.version(), shots: [], fox: [] };
const ride = (p, z, x = 0, lowMotion = false) =>
  p.evaluate(
    ({ z, x }) => {
      const api = window.__WHITE_DESCENT__;
      for (let i = 0; i < 20000 && api.snapshot().z < z && api.snapshot().phase === "skiing"; i++) {
        const s = api.snapshot();
        api.setInput({ steer: Math.max(-1, Math.min(1, (x - s.x) / 10)), tuck: false, brake: s.speed > 15 });
        api.stepTicks(2);
      }
      api.setInput({ steer: 0, tuck: false, brake: false });
      return api.snapshot();
    },
    { z, x, lowMotion },
  );
for (const [device, viewport, touch] of [
  ["pc", { width: 1280, height: 720 }, false],
  ["phone", { width: 390, height: 844 }, true],
]) {
  for (const low of [false, true]) {
    const c = await b.newContext({ viewport, hasTouch: touch, isMobile: touch });
    const p = await c.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await p.goto(base + "?wdSeed=147#/experiments/white-descent");
    await p.getByRole("button", { name: "滑走をはじめる" }).waitFor();
    if (low) await p.getByLabel("低モーション").check();
    await p.getByRole("button", { name: "滑走をはじめる" }).click();
    await p.waitForFunction(() => !!window.__WHITE_DESCENT__);
    await p.evaluate(() => window.__WHITE_DESCENT__.clock("manual"));
    if (!low) {
      // The fox crosses the z 640 line ahead, then bolts when the skier nears.
      for (const z of [575, 600, 625, 633]) {
        const s = await ride(p, z, 4);
        await p.waitForTimeout(300);
        await p.screenshot({ path: `${out}/4b-${device}-fox-${z}.jpg`, quality: 80 });
        report.shots.push({ device, name: `fox-${z}`, z: +s.z.toFixed(1), x: +s.x.toFixed(1) });
      }
    }
    const s = await ride(p, 1800);
    // Real-time clock for the celebration: it runs on frame time.
    await p.evaluate(() => window.__WHITE_DESCENT__.clock("realtime"));
    for (const at of low ? [1500] : [250, 900, 1600]) {
      await p.waitForTimeout(at - (report.last ?? 0));
      report.last = at;
      await p.screenshot({ path: `${out}/4b-${device}-${low ? "low-" : ""}goal-${at}.jpg`, quality: 80 });
    }
    report.last = 0;
    report.shots.push({ device, low, phase: s.phase, z: s.z, errors });
    await c.close();
  }
}
await b.close();
delete report.last;
writeFileSync(`${out}/4b-celebrate.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.shots));
