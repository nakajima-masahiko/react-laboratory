// #151 phase 1: the game flow screens (title with best, countdown, result)
// on four screens. URL_BASE=... node flow.mjs <out-dir>
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const [out = "artifacts/white-descent-game"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
);
const report = [];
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
  const begin = p.getByRole("button", { name: "滑走をはじめる" });
  await begin.waitFor();
  // Countdown from the real button.
  if (touch) await begin.tap();
  else await begin.click();
  await p.getByTestId("wd-countdown").waitFor();
  await p.screenshot({ path: `${out}/${device}-countdown.jpg`, quality: 80 });
  await p.getByTestId("white-descent").locator("canvas").waitFor();
  await p.waitForFunction(() => document.querySelector("[data-phase]")?.getAttribute("data-phase") === "skiing");
  // Finish on the manual clock with one fall-free tucked line.
  const time = await p.evaluate(() => {
    const api = window.__WHITE_DESCENT__;
    api.clock("manual");
    api.restart();
    api.setInput({ steer: 0, tuck: true, brake: false });
    for (let i = 0; i < 200 && api.snapshot().phase === "skiing"; i++) api.stepTicks(120);
    api.setInput({ steer: 0, tuck: false, brake: false });
    api.clock("realtime");
    return api.snapshot().time;
  });
  await p.getByTestId("wd-result").waitFor();
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${out}/${device}-result.jpg`, quality: 80 });
  await p.reload();
  await p.getByTestId("wd-best").waitFor();
  await p.screenshot({ path: `${out}/${device}-title-best.jpg`, quality: 80 });
  report.push({ device, time, errors });
  await c.close();
}
await b.close();
writeFileSync(`${out}/flow.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
