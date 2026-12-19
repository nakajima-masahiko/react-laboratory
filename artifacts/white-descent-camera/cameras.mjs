// #150 phase 3: the four full-course views at the same seed, ticks and input.
// URL_BASE=... node cameras.mjs <out-dir>
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const [out = "artifacts/white-descent-camera"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
);
const modes = ["chase", "action", "first", "drone"];
const report = { version: b.version(), shots: [], perf: [], switching: [] };
for (const [device, viewport, touch] of [
  ["phone", { width: 390, height: 844 }, true],
  ["tablet", { width: 820, height: 1180 }, true],
  ["pc", { width: 1280, height: 720 }, false],
]) {
  for (const mode of modes) {
    const c = await b.newContext({ viewport, hasTouch: touch, isMobile: touch });
    const p = await c.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await p.goto(base + "?wdSeed=147#/experiments/white-descent");
    await p.getByRole("button", { name: "滑走をはじめる" }).waitFor();
    await p.getByLabel("視点").selectOption(mode);
    await p.waitForFunction(() => !!window.__WHITE_DESCENT__);
    await p.evaluate(() => window.__WHITE_DESCENT__.clock("manual"));
    await p.getByRole("button", { name: "滑走をはじめる" }).click();
    // Summit and forest, a fast carve, a jump (first airborne tick) and the finish.
    for (const [name, run] of [
      ["top", { ticks: 480, input: { steer: 0.25, tuck: true, brake: false } }],
      ["turn", { ticks: 2400, input: { steer: -0.45, tuck: false, brake: false } }],
      ["jump", { air: true, input: { steer: 0, tuck: true, brake: false, jump: true } }],
      ["goal", { finish: true, input: { steer: 0, tuck: true, brake: false } }],
    ]) {
      const s = await p.evaluate((run) => {
        const api = window.__WHITE_DESCENT__;
        api.setInput(run.input);
        if (run.ticks) api.stepTicks(run.ticks - api.snapshot().tick);
        if (run.air)
          for (let i = 0; i < 200 && api.snapshot().grounded; i++) api.stepTicks(1);
        if (run.air) api.stepTicks(8);
        if (run.finish) {
          api.setInput({ steer: 0, tuck: true, brake: false });
          for (let i = 0; i < 4000 && api.snapshot().remaining > 18; i++) {
            const s = api.snapshot();
            api.setInput({ steer: Math.max(-1, Math.min(1, -s.x / 10)), tuck: true, brake: false });
            api.stepTicks(6);
          }
        }
        return api.snapshot();
      }, run);
      await p.waitForTimeout(350);
      const shown = await p.locator("canvas").getAttribute("data-camera");
      await p.screenshot({ path: `${out}/${device}-${mode}-${name}.jpg`, quality: 80 });
      report.shots.push({ device, mode, name, shown, tick: s.tick, z: Math.round(s.z), grounded: s.grounded, phase: s.phase });
    }
    const perf = await p.evaluate(async () => {
      const times = [];
      let last = performance.now();
      for (let i = 0; i < 90; i++) {
        await new Promise(requestAnimationFrame);
        const t = performance.now();
        times.push(t - last);
        last = t;
      }
      times.sort((a, b) => a - b);
      const canvas = document.querySelector("canvas");
      return { p50: +times[45].toFixed(1), p95: +times[85].toFixed(1), dpr: devicePixelRatio, resolution: canvas.dataset.resolution, draws: canvas.dataset.drawCalls };
    });
    report.perf.push({ device, mode, ...perf, errors });
    await c.close();
  }
}
// Mid-run switching on a PC: V cycles the view, pause keeps the choice,
// resume and retry keep it too.
{
  const c = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await c.newPage();
  await p.goto(base + "?wdSeed=147#/experiments/white-descent");
  await p.getByRole("button", { name: "滑走をはじめる" }).click();
  await p.waitForTimeout(600);
  const read = () => p.locator("canvas").getAttribute("data-camera");
  const seen = [await read()];
  for (let i = 0; i < 4; i++) {
    await p.keyboard.press("KeyV");
    await p.waitForTimeout(250);
    seen.push(await read());
  }
  await p.keyboard.press("KeyV");
  await p.keyboard.press("Escape");
  await p.getByLabel("視点").selectOption("drone");
  await p.waitForTimeout(250);
  const paused = await read();
  await p.getByRole("button", { name: "滑走を再開" }).click();
  await p.waitForTimeout(250);
  const resumed = await read();
  await p.keyboard.press("KeyR");
  await p.waitForTimeout(250);
  report.switching = { seen, paused, resumed, retried: await read() };
  await c.close();
}
await b.close();
writeFileSync(`${out}/cameras.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ perf: report.perf.map((r) => [r.device, r.mode, r.p50, r.errors.length]), switching: report.switching, bad: report.shots.filter((s) => s.shown !== s.mode) }));
