// #150: graphics quality (high / standard / light) on the full course.
// The same player view per quality, plus frame-time samples while skiing.
// Headless Chromium here renders with SwiftShader (CPU), so the timings
// compare the settings with each other; they are not real-device numbers.
// URL_BASE=... node quality.mjs <out-dir>
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const [out = "artifacts/white-descent-quality"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {},
);
const rows = [];
for (const [device, viewport, scale, touch] of [
  ["pc", { width: 1280, height: 720 }, 1, false],
  ["tablet", { width: 820, height: 1180 }, 2, true],
  ["phone", { width: 390, height: 844 }, 3, true],
])
  for (const quality of ["high", "standard", "light"]) {
    const c = await b.newContext({ viewport, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
    const p = await c.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await p.goto(base + "?wdSeed=147#/experiments/white-descent");
    await p.getByLabel("画質").selectOption(quality);
    await p.getByRole("button", { name: "滑走をはじめる" }).click();
    await p.waitForFunction(() => !!window.__WHITE_DESCENT__);
    // Frame times over 4 s of real-clock skiing from the start.
    const frames = await p.evaluate(
      () =>
        new Promise((done) => {
          const api = window.__WHITE_DESCENT__;
          api.setInput({ steer: 0.3, tuck: false, brake: false });
          const t = [];
          let last = performance.now();
          const end = last + 4000;
          const tick = (now) => {
            t.push(now - last);
            last = now;
            if (now < end) requestAnimationFrame(tick);
            else done(t.slice(5));
          };
          requestAnimationFrame(tick);
        }),
    );
    frames.sort((a, b) => a - b);
    const canvas = p.locator(".white-descent canvas");
    const attr = (k) => canvas.getAttribute(k);
    const row = {
      device,
      viewport: `${viewport.width}x${viewport.height}`,
      deviceScaleFactor: scale,
      quality,
      frames: frames.length,
      medianMs: +frames[frames.length >> 1].toFixed(1),
      p95Ms: +frames[Math.floor(frames.length * 0.95)].toFixed(1),
      fps: +(1000 / (frames.reduce((a, b) => a + b, 0) / frames.length)).toFixed(1),
      resolutionAfter: Number(await attr("data-resolution")),
      drawCalls: Number(await attr("data-draw-calls")),
    };
    // The same view for the image: ride to z 600 on the manual clock.
    await p.evaluate(() => {
      const api = window.__WHITE_DESCENT__;
      api.restart();
      api.clock("manual");
      for (let i = 0; i < 20000 && api.snapshot().z < 600; i++) {
        const s = api.snapshot();
        api.setInput({ steer: Math.max(-1, Math.min(1, (-20 - s.x) / 5)), tuck: false, brake: s.speed > 22 });
        api.stepTicks(4);
      }
      api.setInput({ steer: 0, tuck: false, brake: false });
    });
    await p.waitForTimeout(500);
    row.resolutionShot = Number(await attr("data-resolution"));
    await p.screenshot({ path: `${out}/${device}-${quality}.jpg`, quality: 80 });
    row.errors = errors;
    rows.push(row);
    console.log(JSON.stringify(row));
    await c.close();
  }
await b.close();
writeFileSync(`${out}/quality.json`, JSON.stringify({ version: b.version(), note: "headless SwiftShader; relative only", rows }, null, 1));
