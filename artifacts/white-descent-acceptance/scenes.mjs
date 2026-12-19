// #150 acceptance: the five representative scenes (summit, forest, fast
// turn, jump, goal) on four screens, with the canvas state at each shot.
// URL_BASE=... node scenes.mjs <out-dir>
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const [out = "artifacts/white-descent-acceptance"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
);
const shots = [];
// Steer toward x on the manual clock until `until(snapshot)` holds.
const ride = (p, plan) =>
  p.evaluate((plan) => {
    const api = window.__WHITE_DESCENT__;
    const until = new Function("s", `return ${plan.until}`);
    for (let i = 0; i < 30000 && api.snapshot().phase === "skiing" && !until(api.snapshot()); i++) {
      const s = api.snapshot();
      const steer = plan.steer ?? Math.max(-1, Math.min(1, ((plan.x - s.x) / 12) * 3));
      api.setInput({ steer, tuck: !!plan.tuck, brake: plan.max ? s.speed > plan.max : false });
      api.stepTicks(1);
    }
    return api.snapshot();
  }, plan);
const restart = (p) =>
  p.evaluate(() => {
    const api = window.__WHITE_DESCENT__;
    api.restart();
    api.clock("manual");
  });
for (const [device, viewport, touch] of [
  ["pc", { width: 1280, height: 720 }, false],
  ["tablet", { width: 820, height: 1180 }, true],
  ["phone", { width: 390, height: 844 }, true],
  ["phone-landscape", { width: 844, height: 390 }, true],
]) {
  const c = await b.newContext({ viewport, hasTouch: touch, isMobile: touch });
  const p = await c.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.goto(base + "?wdSeed=147#/experiments/white-descent");
  await p.getByRole("button", { name: "滑走をはじめる" }).click();
  await p.waitForFunction(() => !!window.__WHITE_DESCENT__);
  const canvas = p.locator(".white-descent canvas");
  const shot = async (scene, s) => {
    await p.waitForTimeout(400);
    const path = `${out}/${device}-${scene}.jpg`;
    await p.screenshot({ path, quality: 80 });
    shots.push({
      device,
      scene,
      phase: s.phase,
      z: +s.z.toFixed(1),
      x: +s.x.toFixed(1),
      speedKmh: Math.round(s.speed * 3.6),
      grounded: s.grounded,
      snow: s.snow,
      spray: Number(await canvas.getAttribute("data-spray")),
      camera: await canvas.getAttribute("data-camera"),
      quality: await canvas.getAttribute("data-quality"),
      resolution: Number(await canvas.getAttribute("data-resolution")),
    });
  };
  await restart(p);
  await shot("summit", await ride(p, { x: 0, until: "s.z >= 12" }));
  await restart(p);
  await shot("forest", await ride(p, { x: -58, max: 20, until: "s.z >= 700 && Math.abs(s.x + 58) < 1.5 && Math.abs(s.boardHeading) < 0.15" }));
  await restart(p);
  await ride(p, { x: 0, max: 24, until: "s.z >= 1060" });
  await shot("fast-turn", await ride(p, { steer: 1, tuck: true, until: "Math.abs(s.edgeAngle) > 0.5 && s.z >= 1075" }));
  await restart(p);
  await shot("jump", await ride(p, { x: 0, tuck: true, until: "!s.grounded && s.z >= 488" }));
  await restart(p);
  const s = await ride(p, { x: 0, max: 22, until: "false" });
  await p.evaluate(() => window.__WHITE_DESCENT__.clock("realtime"));
  await p.waitForTimeout(500);
  await shot("goal", s);
  shots.push({ device, errors });
  await c.close();
}
await b.close();
writeFileSync(`${out}/scenes.json`, JSON.stringify({ version: b.version(), shots }, null, 1));
console.log(JSON.stringify(shots.filter((s) => s.errors)));
