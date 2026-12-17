// Start a normal Vite preview first. No game API or CSS overrides.
import { chromium } from "@playwright/test";
import { strict as assert } from "node:assert";
import { writeFile } from "node:fs/promises";
const base = process.argv[2] ?? "http://127.0.0.1:4173/react-laboratory/";
const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE_PATH,
});
try {
  for (const [width, height, top, right, bottom, left] of [
    [390, 844, 47, 0, 34, 0],
    [844, 390, 0, 47, 21, 47],
    [820, 1180, 24, 0, 20, 0],
    [1180, 820, 24, 0, 20, 0],
    [320, 568, 20, 0, 20, 0],
  ]) {
    const page = await browser.newPage({
      isMobile: true,
      hasTouch: true,
      viewport: { width, height },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("requestfailed", (r) => errors.push(r.url()));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const c = await page.context().newCDPSession(page);
    const insets = { top, right, bottom, left };
    await c.send("Emulation.setSafeAreaInsetsOverride", { insets });
    await page.goto(base + "#/experiments/white-descent/trial-plus");
    await page.locator("canvas").waitFor();
    assert.equal(
      await page.evaluate(() => "__WHITE_DESCENT__" in window),
      false,
    );
    await page.getByRole("button", { name: "滑走をはじめる" }).tap();
    const pad = page.getByTestId("cross-pad");
    await pad.waitFor();
    const controls = [];
    for (const item of await page
      .locator(
        ".wd-cross,.wd-pedal,.wd-pass button,.wd-instruments,.wd-cross-wrap output",
      )
      .all()) {
      const r = await item.boundingBox();
      const id = await item.evaluate(
        (el) => el.getAttribute("aria-label") ?? el.className,
      );
      controls.push({ id, ...r });
    }
    console.log(JSON.stringify({ width, height, insets, controls, errors }));
    assert.deepEqual(errors, []);
    for (const { id, x, y, width: w, height: h } of controls) {
      assert.ok(
        x >= left - 0.2 &&
          x + w <= width - right + 0.2 &&
          y >= top - 0.2 &&
          y + h <= height - bottom + 0.2,
        id,
      );
    }
    if (process.argv[3])
      await writeFile(
        process.argv[3] + "/insets-" + width + ".png",
        await page.screenshot({ scale: "css" }),
      );
    await page.close();
  }
} finally {
  await browser.close();
}
