// #150 phase 2 art: same seed, ticks, input and quality, before vs after.
// URL_BASE=... node shots.mjs <out-dir> <label>
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const [out = "artifacts/white-descent-art", label = "after"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
);
const report = { label, version: b.version(), shots: [] };
for (const [device, viewport, touch] of [
  ["phone", { width: 390, height: 844 }, true],
  ["pc", { width: 1280, height: 720 }, false],
]) {
  for (const sky of ["sunrise", "sunset"]) {
    const c = await b.newContext({ viewport, hasTouch: touch, isMobile: touch });
    const p = await c.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await p.goto(base + "?wdSeed=147#/experiments/white-descent");
    await p.getByRole("button", { name: "滑走をはじめる" }).waitFor();
    await p.getByLabel("空", { exact: true }).selectOption(sky);
    await p.waitForTimeout(500);
    await p.waitForFunction(() => !!window.__WHITE_DESCENT__);
    await p.evaluate(() => window.__WHITE_DESCENT__.clock("manual"));
    await p.getByRole("button", { name: "滑走をはじめる" }).click();
    // Forest section near the top, a mid-course carve, and the lower run.
    for (const [name, ticks, input] of [
      ["top", 480, { steer: 0.25, tuck: true, brake: false }],
      ["mid", 2400, { steer: -0.35, tuck: false, brake: false }],
      ["low", 3600, { steer: 0.3, tuck: true, brake: false }],
    ]) {
      const s = await p.evaluate(
        ([ticks, input]) => {
          const api = window.__WHITE_DESCENT__;
          api.setInput(input);
          api.stepTicks(ticks - api.snapshot().tick);
          return api.snapshot();
        },
        [ticks, input],
      );
      await p.waitForTimeout(400);
      await p.screenshot({ path: `${out}/${label}-${device}-${sky}-${name}.jpg`, quality: 82 });
      report.shots.push({ device, sky, name, tick: s.tick, z: Math.round(s.z), x: Math.round(s.x) });
    }
    // Close look at the first rock (seed 147: x -22, z 221). Retry, then
    // steer toward it with small fixed steps and stop about 15 m short.
    await p.evaluate(() => window.__WHITE_DESCENT__.restart());
    const rock = await p.evaluate(() => {
      const api = window.__WHITE_DESCENT__;
      api.clock("manual");
      for (let i = 0; i < 2000 && api.snapshot().z < 206; i++) {
        const s = api.snapshot();
        api.setInput({ steer: Math.max(-1, Math.min(1, (-17 - s.x) / 8)), tuck: false, brake: s.speed > 16 });
        api.stepTicks(6);
      }
      return api.snapshot();
    });
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${out}/${label}-${device}-${sky}-rock.jpg`, quality: 82 });
    report.shots.push({ device, sky, name: "rock", tick: rock.tick, z: Math.round(rock.z), x: Math.round(rock.x) });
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
      return { p50: times[45], p95: times[85] };
    });
    report.shots.push({ device, sky, perf, errors });
    await c.close();
  }
}
await b.close();
writeFileSync(`${out}/${label}.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.shots.filter((s) => s.perf)));
