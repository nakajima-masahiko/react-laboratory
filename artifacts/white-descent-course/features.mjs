// #150 phase 4a: the full-course cracks and boulders, seen from the
// player's position on the approach, plus the physics outcome of each line.
// URL_BASE=... node features.mjs <out-dir>
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const [out = "artifacts/white-descent-course"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
);
const report = { version: b.version(), shots: [], lines: [] };
// Ride toward (x, z) with small fixed steps, then stop `before` metres short.
const approach = (p, { x, z, before, tuck = false, speed = 30 }) =>
  p.evaluate(
    ({ x, z, before, tuck, speed }) => {
      const api = window.__WHITE_DESCENT__;
      api.restart();
      api.clock("manual");
      for (let i = 0; i < 20000 && api.snapshot().z < z - before; i++) {
        const s = api.snapshot();
        const ahead = Math.max(12, z - s.z);
        api.setInput({
          steer: Math.max(-1, Math.min(1, ((x - s.x) / ahead) * 3)),
          tuck,
          brake: s.speed > speed,
        });
        api.stepTicks(4);
      }
      api.setInput({ steer: 0, tuck, brake: false });
      return api.snapshot();
    },
    { x, z, before, tuck, speed },
  );
for (const [device, viewport, touch] of [
  ["pc", { width: 1280, height: 720 }, false],
  ["phone", { width: 390, height: 844 }, true],
]) {
  const c = await b.newContext({ viewport, hasTouch: touch, isMobile: touch });
  const p = await c.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.goto(base + "?wdSeed=147#/experiments/white-descent");
  await p.getByRole("button", { name: "滑走をはじめる" }).click();
  await p.waitForFunction(() => !!window.__WHITE_DESCENT__);
  for (const [name, plan] of [
    // Centre crack past the z 480 crest: both pole pairs, then the crack.
    ["crack1-50m", { x: 0, z: 490, before: 50, speed: 15 }],
    ["crack1-20m", { x: 0, z: 490, before: 20, speed: 15 }],
    ["crack1-12m", { x: 0, z: 490, before: 12, speed: 15 }],
    // Left crack past the z 980 crest; the right side is the way round.
    ["crack2-50m", { x: -10, z: 990, before: 50, speed: 15 }],
    ["crack2-14m", { x: -10, z: 990, before: 14, speed: 15 }],
    ["boulders1-35m", { x: -7, z: 760, before: 35, speed: 15 }],
    ["boulders2-35m", { x: 8, z: 1240, before: 35, speed: 15 }],
    // Aimed straight at it, the low rock sits behind the skier at 35 m; it
    // clears the head by about 15 m out.
    ["boulders1-15m", { x: -7, z: 760, before: 15, speed: 15 }],
  ]) {
    const s = await approach(p, plan);
    await p.waitForTimeout(350);
    await p.screenshot({ path: `${out}/${device}-${name}.jpg`, quality: 80 });
    report.shots.push({ device, name, z: +s.z.toFixed(1), x: +s.x.toFixed(1), speed: +s.speed.toFixed(1) });
  }
  report.shots.push({ device, errors });
  await c.close();
}
// Physics outcome of each line through the centre crack (Node-equivalent,
// in-page, manual clock): glide straight on, jump at the lip, tuck at speed,
// go around.
{
  const c = await b.newContext({ viewport: { width: 640, height: 360 } });
  const p = await c.newPage();
  await p.goto(base + "?wdSeed=147#/experiments/white-descent");
  await p.getByRole("button", { name: "滑走をはじめる" }).click();
  await p.waitForFunction(() => !!window.__WHITE_DESCENT__);
  for (const [line, rule] of [
    ["glide-straight", { tuck: false, jumpAt: null, x: 0 }],
    ["glide-jump-at-lip", { tuck: false, jumpAt: 482, x: 0 }],
    ["tuck-straight", { tuck: true, jumpAt: null, x: 0 }],
    ["glide-around", { tuck: false, jumpAt: null, x: 15 }],
  ]) {
    const r = await p.evaluate((rule) => {
      const api = window.__WHITE_DESCENT__;
      api.restart();
      api.clock("manual");
      let jumped = false;
      for (let i = 0; i < 6000 && api.snapshot().z < 530; i++) {
        const s = api.snapshot();
        const jump = rule.jumpAt !== null && !jumped && s.z >= rule.jumpAt;
        if (jump) jumped = true;
        api.setInput({ steer: Math.max(-1, Math.min(1, (rule.x - s.x) / 20)), tuck: rule.tuck, brake: false, jump });
        api.stepTicks(1);
      }
      const s = api.snapshot();
      return { z: +s.z.toFixed(1), x: +s.x.toFixed(1), speed: +s.speed.toFixed(1), time: +s.time.toFixed(2), falls: s.falls };
    }, rule);
    report.lines.push({ line, ...r });
  }
  await c.close();
}
await b.close();
writeFileSync(`${out}/features.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.lines), JSON.stringify(report.shots.filter((s) => s.errors)));
