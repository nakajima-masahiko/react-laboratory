// #150: the line choice read from the snow surface alone. Paired player
// views at the same z: the fast line (centre, packed/ice) and the safe line
// (powder shoulder), each about 2 s at top speed (56 m) before the snow
// changes. URL_BASE=... node views.mjs <out-dir> <tag>
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const [out = "artifacts/white-descent-snow", tag = "after"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
);
const shots = [];
const ride = (p, { x, z }) =>
  p.evaluate(
    ({ x, z }) => {
      const api = window.__WHITE_DESCENT__;
      api.restart();
      api.clock("manual");
      for (let i = 0; i < 20000 && api.snapshot().z < z; i++) {
        const s = api.snapshot();
        api.setInput({ steer: Math.max(-1, Math.min(1, ((x - s.x) / 14) * 3)), tuck: false, brake: s.speed > 24 });
        api.stepTicks(4);
      }
      api.setInput({ steer: 0, tuck: false, brake: false });
      return api.snapshot();
    },
    { x, z },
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
  for (const [point, z] of [
    ["ice1", 234], // ice band z 290-370 ahead
    ["ice1-on", 304], // on the ice itself
    ["packed", 640], // groomed middle section
    ["ice2", 834], // ice band z 890-970 ahead
    ["ice3", 1434], // ice band z 1490-1570 ahead
  ])
    for (const [line, x] of [
      ["fast", 0],
      ["safe", -44],
    ]) {
      const s = await ride(p, { x, z });
      await p.waitForTimeout(350);
      const name = `${tag}-${device}-${point}-${line}`;
      await p.screenshot({ path: `${out}/${name}.jpg`, quality: 80 });
      shots.push({ name, z: +s.z.toFixed(1), x: +s.x.toFixed(1), speed: +s.speed.toFixed(1) });
    }
  shots.push({ device, errors });
  await c.close();
}
await b.close();
writeFileSync(`${out}/${tag}-views.json`, JSON.stringify(shots, null, 1));
console.log(JSON.stringify(shots.filter((s) => s.errors)));
