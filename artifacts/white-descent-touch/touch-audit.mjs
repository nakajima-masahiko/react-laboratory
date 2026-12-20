// #152 phase 3: every visible, uncovered control's size and position on
// the title and during a ride, in nine sizes. Run against a preview build:
//   BASE=http://127.0.0.1:4197/react-laboratory/ node artifacts/white-descent-touch/touch-audit.mjs <out-prefix>
// SETTINGS='{"padSide":"one","padSize":"large"}' measures a touch layout.
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = process.env.BASE ?? "http://127.0.0.1:4197/react-laboratory/";
const out = process.argv[2] ?? "artifacts/white-descent-touch/audit";
const report = [];
const settings = process.env.SETTINGS;
const sizes = [[390,844],[844,390],[360,800],[800,360],[820,1180],[1180,820],[800,1280],[1280,800],[1280,720,false]];
const browser = await chromium.launch(process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {});
const audit = () => {
  const r = [];
  for (const el of document.querySelectorAll("button, a, select, input, summary, [role=group]")) {
    const b = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (!b.width || s.visibility === "hidden" || s.pointerEvents === "none") continue;
    // Covered elements (the app shell under the fixed game) are not targets.
    const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    if (!top || !(el === top || el.contains(top) || top.contains(el))) continue;
    // A checkbox's target is its label.
    if (el.type === "checkbox" && el.closest("label")) continue;
    r.push({ name: (el.getAttribute("aria-label") || el.textContent || el.getAttribute("name") || el.tagName).trim().slice(0, 24), w: Math.round(b.width), h: Math.round(b.height), l: Math.round(b.left), t: Math.round(b.top), r: Math.round(innerWidth - b.right), b: Math.round(innerHeight - b.bottom) });
  }
  return r;
};
for (const [w, h, touch = true] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  if (settings) await page.addInitScript((v) => localStorage.setItem("white-descent.settings.v1", v), settings);
  await page.goto(base + "#/experiments/white-descent");
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(800);
  const title = await page.evaluate(audit);
  await page.screenshot({ path: `${out}-${w}x${h}-title.jpg`, quality: 70 });
  const start = page.getByRole("button", { name: "滑走をはじめる" });
  touch ? await start.tap() : await start.click();
  await page.locator('[data-phase="skiing"]').waitFor({ timeout: 10000 });
  await page.waitForTimeout(1200);
  const ride = await page.evaluate(audit);
  await page.screenshot({ path: `${out}-${w}x${h}-ride.jpg`, quality: 70 });
  const small = (list) => list.filter((e) => e.w < 44 || e.h < 44).map((e) => `${e.name} ${e.w}x${e.h}`);
  report.push({ size: `${w}x${h}`, touch, settings: settings ?? null, title, ride });
  console.log(`${w}x${h}`, "title<44:", JSON.stringify(small(title)), "ride<44:", JSON.stringify(small(ride)));
  console.log("  ride:", JSON.stringify(ride.map((e) => `${e.name}[${e.w}x${e.h} L${e.l} R${e.r} B${e.b}]`)));
  await ctx.close();
}
await browser.close();
writeFileSync(`${out}.json`, JSON.stringify(report, null, 1));
