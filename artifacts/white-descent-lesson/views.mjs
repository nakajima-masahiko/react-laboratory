// #151 phase 3: the title's mode picker, each lesson step, the Free Ride
// HUD and the unscored results. Inputs go through the test API on the
// manual clock; the lesson reads the same held input as the controls.
// URL_BASE=... node views.mjs <out-dir>
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const [out = "artifacts/white-descent-lesson"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
);
const report = [];
// Hold an input for `ticks` (120 per second), then let go.
// The lesson wants tuck and brake held without a break, so `keep` leaves
// the input held (for a screenshot mid-hold).
const hold = (p, input, ticks, keep = false) =>
  p.evaluate(({ input, ticks, keep }) => {
    const api = window.__WHITE_DESCENT__;
    api.setInput({ steer: 0, tuck: false, brake: false, ...input });
    api.stepTicks(ticks);
    if (keep) return;
    api.setInput({ steer: 0, tuck: false, brake: false });
    api.stepTicks(1);
  }, { input, ticks, keep });
// Ride straight down the middle to the finish.
const finish = (p) =>
  p.evaluate(() => {
    const api = window.__WHITE_DESCENT__;
    for (let i = 0; i < 30000 && api.snapshot().phase === "skiing"; i++) {
      const s = api.snapshot();
      api.setInput({ steer: Math.max(-1, Math.min(1, -s.x * 0.05 - s.heading)), tuck: true, brake: false });
      api.stepTicks(1);
    }
    api.step(0);
  });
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
  const shot = async (name) => {
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/${device}-${name}.jpg`, quality: 80 });
    report.push({
      device,
      name,
      phase: await p.getByTestId("white-descent").getAttribute("data-phase"),
      mode: await p.getByTestId("white-descent").getAttribute("data-mode"),
      step: await p.getByTestId("wd-lesson").getAttribute("data-step").catch(() => null),
    });
  };
  await shot("title");
  await p.getByTestId("wd-mode-lesson").click();
  await shot("title-lesson");
  await p.getByRole("button", { name: "練習をはじめる" }).click();
  await hold(p, { steer: -1 }, 90);
  await shot("lesson-steer");
  await hold(p, { steer: 1 }, 30);
  await hold(p, { tuck: true }, 70, true);
  await shot("lesson-tuck");
  await hold(p, { tuck: true }, 90);
  await hold(p, { brake: true }, 110);
  await shot("lesson-jump");
  await hold(p, { jump: true }, 10);
  await shot("lesson-done");
  await finish(p);
  await shot("lesson-result");
  await p.getByRole("button", { name: "タイトルへ" }).click();
  await p.getByTestId("wd-mode-free").click();
  await shot("title-free");
  await p.getByRole("button", { name: "フリーライドへ" }).click();
  await hold(p, { tuck: true }, 600);
  await shot("free");
  await finish(p);
  await shot("free-result");
  report.push({ device, errors });
  await c.close();
}
await b.close();
writeFileSync(`${out}/views.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
