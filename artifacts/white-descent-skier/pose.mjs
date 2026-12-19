// #150 phase 5: the skier's fit to the snow, poles and skis. Same seed,
// ticks, input and view for each build. URL_BASE=... node pose.mjs <out-dir> <label>
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const [out = "artifacts/white-descent-skier", label = "after"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
);
const report = { label, version: b.version(), shots: [] };
for (const [device, viewport, touch] of [
  ["pc", { width: 1280, height: 720 }, false],
  ["phone", { width: 390, height: 844 }, true],
]) {
  const c = await b.newContext({ viewport, hasTouch: touch, isMobile: touch });
  const p = await c.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(base + "?wdSeed=147#/experiments/white-descent");
  await p.getByRole("button", { name: "滑走をはじめる" }).waitFor();
  await p.getByLabel("視点").selectOption("action").catch(() => {});
  await p.getByRole("button", { name: "滑走をはじめる" }).click();
  await p.waitForFunction(() => !!window.__WHITE_DESCENT__);
  for (const [name, plan] of [
    ["tuck", { ticks: 900, steer: 0, tuck: true }],
    ["turn", { ticks: 1500, steer: 0.8, tuck: false, settle: 90 }],
    ["air", { ticks: 1800, steer: 0, tuck: false, jump: true, settle: 30 }],
    ["side-slope", { ticks: 3300, steer: 0, tuck: false, x: 42 }],
  ]) {
    const s = await p.evaluate((plan) => {
      const api = window.__WHITE_DESCENT__;
      api.restart();
      api.clock("manual");
      for (let t = 0; t < plan.ticks; t += 4) {
        const s = api.snapshot();
        const steer = plan.x === undefined ? 0 : Math.max(-1, Math.min(1, (plan.x - s.x) / 12));
        api.setInput({ steer, tuck: plan.tuck, brake: false });
        api.stepTicks(4);
      }
      api.setInput({ steer: plan.steer, tuck: plan.tuck, brake: false, jump: !!plan.jump });
      api.stepTicks(plan.settle ?? 1);
      return api.snapshot();
    }, plan);
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${out}/${label}-${device}-${name}.jpg`, quality: 82 });
    report.shots.push({ device, name, tick: s.tick, x: +s.x.toFixed(1), z: +s.z.toFixed(1), grounded: s.grounded, edge: +s.edgeAngle.toFixed(2) });
  }
  report.shots.push({ device, errors });
  await c.close();
}
await b.close();
writeFileSync(`${out}/${label}.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.shots));
