import { chromium } from "@playwright/test";
import { writeFileSync, mkdirSync } from "node:fs";
import { strict as assert } from "node:assert";
const dir = process.argv[2];
mkdirSync(dir);
const result = {
  url: "http://127.0.0.1:3000/react-laboratory/#/experiments/white-descent/trial",
  views: [],
};
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
result.chromium = browser.version();
try {
  for (const [width, height] of [
    [844, 390],
    [1180, 820],
  ]) {
    const context = await browser.newContext({
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
      viewport: { width, height },
    });
    const page = await context.newPage(),
      errors = [];
    const view = {
      width,
      height,
      isMobile: true,
      deviceScaleFactor: 2,
      errors,
    };
    result.views.push(view);
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const shot = async (stage) =>
      page.screenshot({
        path: dir + "/" + width + "-" + stage + ".png",
        scale: "css",
      });
    const tap = async (name) =>
      page.getByRole("button", { name, exact: true }).tap();
    page.setDefaultTimeout(30000);
    const phase = async (p) => {
      await page
        .locator('[data-phase="' + p + '"]')
        .waitFor({ state: "attached" });
      const name = {
        ready: "滑走をはじめる",
        skiing: "一時停止",
        paused: "リトライ",
      }[p];
      await page
        .getByRole("button", { name, exact: true })
        .waitFor({ state: "visible" });
    };
    await page.goto(result.url);
    await page.locator("canvas").waitFor();
    await phase("ready");
    view.api = await page.evaluate(() => "__WHITE_DESCENT__" in window);
    assert.equal(view.api, false);
    await shot("ready");
    await tap("滑走をはじめる");
    await phase("skiing");
    const cdp = await context.newCDPSession(page);
    const b = await page.getByTestId("steering-stick").boundingBox();
    const a = await page
      .getByRole("button", { name: "前傾", exact: true })
      .boundingBox();
    const stick = { id: 1, x: b.x + b.width * 0.65, y: b.y + b.height * 0.5 };
    const tuck = { id: 2, x: a.x + a.width * 0.5, y: a.y + a.height * 0.5 };
    const gesture = async (type, touchPoints) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    await gesture("touchStart", [tuck]);
    await gesture("touchStart", [tuck, stick]);
    await page.waitForFunction(
      () =>
        Number(
          document.querySelector('[data-testid="wd-speed"]')?.textContent,
        ) > 68,
    );
    await shot("ski");
    await gesture("touchEnd", []);
    view.sampling = await page.evaluate(async () => {
      const canvas = document.querySelector("canvas");
      const rates = [];
      let prev = performance.now();
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const now = performance.now();
        if (i) rates.push(now - prev);
        prev = now;
      }
      return {
        frames: rates.length,
        rafMs: rates,
        fps: (1000 * rates.length) / rates.reduce((s, v) => s + v, 0),
        canvas: [canvas.width, canvas.height],
        diagnostic:
          canvas.hasAttribute("data-render-tick") ||
          canvas.hasAttribute("data-spray"),
      };
    });
    assert.equal(view.sampling.diagnostic, false);
    await tap("一時停止");
    await phase("paused");
    await tap("リトライ");
    await phase("skiing");
    await tap("一時停止");
    await phase("paused");
    assert.deepEqual(errors, []);
    view.retry = true;
    await context.close();
  }
} finally {
  writeFileSync(
    dir + "/landscape.json",
    JSON.stringify(result, null, 2) + "\n",
  );
  await browser.close();
}
