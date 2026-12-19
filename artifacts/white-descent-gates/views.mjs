// #151 phase 2: gates on the full course from the player's view, the split
// readout (against the best and on a miss) and the scored result.
// URL_BASE=... node views.mjs <out-dir>
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const [out = "artifacts/white-descent-gates"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
);
const report = [];
// Steer for each gate (plus a detour round the first crack) up to `untilZ`,
// on the manual clock. `skip` lists gates aimed wide on purpose.
const ride = (p, opts) =>
  p.evaluate(({ untilZ, vmax, skip }) => {
    const api = window.__WHITE_DESCENT__;
    const gates = [[-14, 188], [14, 320], [-14, 452], [14, 584], [-12, 716], [14, 848], [10, 940], [-14, 1060], [12, 1192], [-14, 1324], [14, 1456], [-14, 1588], [8, 1720]]
      .map(([x, z], i) => ({ x: skip.includes(i + 1) ? -x * 1.9 : x, z }));
    const route = [...gates, { x: -15, z: 495 }].sort((a, b) => a.z - b.z);
    let w = 0;
    for (let i = 0; i < 30000 && api.snapshot().phase === "skiing" && api.snapshot().z < untilZ; i++) {
      const s = api.snapshot();
      while (w < route.length && s.z >= route[w].z) w++;
      const t = route[w] ?? { x: 0, z: 1800 };
      const err = Math.atan2(t.x - s.x, Math.max(14, t.z - s.z)) - s.heading;
      api.setInput({ steer: Math.max(-1, Math.min(1, err * 2.5)), tuck: Math.abs(err) < 0.12 && s.speed < vmax, brake: s.speed > vmax + 3 });
      api.stepTicks(1);
    }
    api.setInput({ steer: 0, tuck: false, brake: false });
    const s = api.snapshot();
    return { z: +s.z.toFixed(1), x: +s.x.toFixed(1), time: +s.time.toFixed(2), phase: s.phase };
  }, opts);
for (const [device, viewport, touch] of [
  ["pc", { width: 1280, height: 720 }, false],
  ["phone", { width: 390, height: 844 }, true],
  ["phone-landscape", { width: 844, height: 390 }, true],
]) {
  const c = await b.newContext({ viewport, hasTouch: touch, isMobile: touch });
  const p = await c.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.goto(base + "?wdSeed=147#/experiments/white-descent");
  await p.getByRole("button", { name: "滑走をはじめる" }).waitFor();
  await p.evaluate(() => window.__WHITE_DESCENT__.clock("manual"));
  await p.getByRole("button", { name: "滑走をはじめる" }).click();
  const shot = async (name, info) => {
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/${device}-${name}.jpg`, quality: 80 });
    report.push({ device, name, ...info, split: await p.getByTestId("wd-split").textContent().catch(() => null) });
  };
  // 1: the first gates ahead from the start.
  await shot("approach", await ride(p, { untilZ: 120, vmax: 99, skip: [] }));
  // 2: a clean, fast run sets the best (gold).
  await shot("result-gold", await ride(p, { untilZ: 1e9, vmax: 99, skip: [] }));
  // 3: a slower run shows its split against the best at gate 3.
  await p.evaluate(() => window.__WHITE_DESCENT__.restart());
  await shot("split-slower", await ride(p, { untilZ: 455, vmax: 20, skip: [] }));
  // 4: a deliberate miss at gate 4.
  await shot("split-miss", await ride(p, { untilZ: 587, vmax: 20, skip: [4] }));
  await shot("result-miss", await ride(p, { untilZ: 1e9, vmax: 20, skip: [4] }));
  report.push({ device, errors });
  await c.close();
}
await b.close();
writeFileSync(`${out}/views.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.filter((r) => r.errors || r.name?.startsWith("split") || r.name?.startsWith("result"))));
