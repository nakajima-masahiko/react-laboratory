import { writeFile, mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { TestAPI } from "../../src/experiments/white-descent/use-descent";
import { gates } from "../../src/experiments/white-descent/trial";
import { cardPressed, enter, openConditions, openGroup, pressCard } from "./white-descent-card";
declare global {
  interface Window {
    __WHITE_DESCENT__?: TestAPI;
  }
}
const artifactRoot = process.env.WD_ARTIFACT_ROOT
  ? `${process.env.WD_ARTIFACT_ROOT}/browser/curated`
  : "artifacts/white-descent";
test.beforeAll(async () => {
  await mkdir(artifactRoot, { recursive: true });
});
const game = (page: Page) => page.getByTestId("white-descent");
// The run's own canvas: the pause card's 3D map has another one.
const slope = (page: Page) => game(page).locator(".wd-scene canvas");
const snap = (page: Page) =>
  page.evaluate(() => window.__WHITE_DESCENT__!.snapshot());
const start = async (
  page: Page,
  touchMode = false,
  handle?: "cross" | "horizontal",
) => {
  await page.goto("./");
  const entry = page.getByRole("link", { name: /WHITE DESCENT/ });
  if (touchMode) await entry.tap();
  else await entry.click();
  await expect(game(page).locator("canvas")).toBeVisible();
  // #162 made the cross pad the default; the stick stays selectable.
  if (handle) {
    await enter(page);
    await openSettings(page);
    await page.getByLabel("ハンドル").selectOption(handle);
  }
  const begin = page.getByRole("button", { name: "滑走をはじめる" });
  if (touchMode) await pressCard(begin, "tap");
  else await pressCard(begin);
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
};
// Phones fold the settings under 「滑走設定」 (#152); open them if folded.
const openSettings = async (page: Page) => {
  const box = page.locator(".wd-settings-box");
  if (!(await box.evaluate((d) => (d as HTMLDetailsElement).open)))
    await box.locator(":scope > summary").click();
  await expect(box).toHaveAttribute("open", "");
};
const sizes = [
  [390, 844],
  [844, 390],
  [820, 1180],
  [1180, 820],
  [1280, 720],
];
for (const [width, height] of sizes)
  for (const colorScheme of ["light", "dark"] as const) {
    test(`layout ${width}x${height} ${colorScheme}`, async ({
      browser,
    }, info) => {
      const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: true,
        colorScheme,
        baseURL: info.project.use.baseURL,
      });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (e) => {
        if (e.type() === "error") errors.push(e.text());
      });
      page.on("requestfailed", (r) => errors.push(r.url()));
      await page.goto("./#/experiments/white-descent");
      await enter(page);
      // The whole start button, not a sliver, must be reachable (#150 added
      // a settings row to the start card).
      await expect(
        page.getByRole("button", { name: "滑走をはじめる" }),
      ).toBeInViewport({ ratio: 1 });
      await page.screenshot({
        path: `${artifactRoot}/${width}x${height}-${colorScheme}-ready.png`,
      });
      await pressCard(page.getByRole("button", { name: "滑走をはじめる" }), "tap");
      // Default full-course controls since #162: cross pad and jump.
      await expect(
        page.getByRole("button", { name: "ブレーキ", exact: true }),
      ).toHaveCount(0);
      for (const loc of [
        page.getByLabel("滑走情報"),
        page.getByTestId("cross-pad"),
        page.getByRole("button", { name: "ジャンプ", exact: true }),
        page.getByRole("button", { name: "ミュート", exact: true }),
        page.getByRole("button", { name: "一時停止", exact: true }),
      ]) {
        await expect(loc).toBeVisible();
        const b = (await loc.boundingBox())!;
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(width);
        expect(b.y + b.height).toBeLessThanOrEqual(height);
        if (
          (await loc.getAttribute("role")) !== "group" &&
          (await loc.evaluate((e) => e.tagName === "BUTTON"))
        ) {
          expect(b.width).toBeGreaterThanOrEqual(44);
          expect(b.height).toBeGreaterThanOrEqual(44);
        }
      }
      const hud = (await page.getByLabel("滑走情報").boundingBox())!,
        controls = (await page.getByTestId("touch-controls").boundingBox())!;
      expect(hud.y + hud.height).toBeLessThan(controls.y);
      // The brand and header controls never sit under the snow/edge
      // indicator.
      const feel = (await page.locator(".wd-feel").boundingBox())!;
      for (const loc of [
        page.locator(".wd-brand"),
        page.getByRole("button", { name: "ミュート", exact: true }),
        page.getByRole("button", { name: "一時停止", exact: true }),
      ]) {
        const b = (await loc.boundingBox())!;
        expect(
          b.x >= feel.x + feel.width ||
            feel.x >= b.x + b.width ||
            b.y >= feel.y + feel.height ||
            feel.y >= b.y + b.height,
        ).toBe(true);
      }
      await expect.poll(async () => (await snap(page)).z).toBeGreaterThan(10);
      await page.screenshot({
        path: `${artifactRoot}/${width}x${height}-${colorScheme}-skiing.png`,
      });
      await page.getByRole("button", { name: "一時停止", exact: true }).tap();
      await expect(game(page)).toHaveAttribute("data-phase", "paused");
      await pressCard(page.getByRole("button", { name: "滑走を再開" }), "tap");
      await expect(game(page)).toHaveAttribute("data-phase", "skiing");
      expect(errors).toEqual([]);
      await context.close();
    });
  }
test("PC real keyboard: left, right, brake, pause, finish, retry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await start(page);
  const telemetry = [];
  await page.keyboard.down("ArrowLeft");
  await expect.poll(async () => (await snap(page)).x).toBeLessThan(-2);
  telemetry.push({ check: "left", ...(await snap(page)) });
  await page.keyboard.up("ArrowLeft");
  await page.keyboard.down("KeyD");
  await expect
    .poll(async () => (await snap(page)).heading)
    .toBeGreaterThan(0.4);
  telemetry.push({ check: "right", ...(await snap(page)) });
  await page.keyboard.up("KeyD");
  await expect.poll(async () => (await snap(page)).speed).toBeGreaterThan(8);
  await page.keyboard.down("ArrowDown");
  await expect.poll(async () => (await snap(page)).speed).toBe(0);
  telemetry.push({ check: "brake", ...(await snap(page)) });
  await page.keyboard.up("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(game(page)).toHaveAttribute("data-phase", "paused");
  await page.keyboard.press("Escape");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  // Real time completion through animation loop, without step/state writes.
  await page.keyboard.down("KeyW");
  await expect(game(page)).toHaveAttribute("data-phase", "finished", {
    timeout: 160_000,
  });
  await page.keyboard.up("KeyW");
  await page.screenshot({ path: `${artifactRoot}/pc-finished.png` });
  const end = await snap(page);
  telemetry.push({ check: "finish", ...end });
  await writeFile(
    `${artifactRoot}/pc-telemetry.json`,
    JSON.stringify(
      { runId: process.env.WD_RUN_ID ?? "standalone", checks: telemetry },
      null,
      2,
    ),
  );
  expect(end.z).toBe(1800);
  expect(end.time).toBeGreaterThan(60);
  await pressCard(page.getByRole("button", { name: "リトライ", exact: true }));
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  expect((await snap(page)).z).toBeLessThan(3);
  await page.keyboard.press("KeyR");
  expect((await snap(page)).z).toBeLessThan(3);
});
for (const viewport of [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
]) {
  test(`touch real multi-finger finish and interruption ${viewport.width}`, async ({
    browser,
  }, info) => {
    const context = await browser.newContext({
      viewport,
      hasTouch: true,
      baseURL: info.project.use.baseURL,
    });
    const page = await context.newPage();
    await start(page, true, "horizontal");
    const telemetry = [];
    const cdp = await context.newCDPSession(page);
    const stick = (await page.getByTestId("steering-stick").boundingBox())!;
    const tuck = (await page
      .getByRole("button", { name: "前傾", exact: true })
      .boundingBox())!;
    const brake = (await page
      .getByRole("button", { name: "ブレーキ", exact: true })
      .boundingBox())!;
    const left = { id: 1, x: stick.x + 12, y: stick.y + stick.height / 2 },
      right = { ...left, x: stick.x + stick.width - 12 };
    const fast = {
      id: 2,
      x: tuck.x + tuck.width / 2,
      y: tuck.y + tuck.height / 2,
    };
    const slow = {
      id: 2,
      x: brake.x + brake.width / 2,
      y: brake.y + brake.height / 2,
    };
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [left, fast],
    });
    await expect.poll(async () => (await snap(page)).x).toBeLessThan(-2);
    telemetry.push({ check: "left+tuck", ...(await snap(page)) });
    expect((await snap(page)).input.tuck).toBe(true);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [right, fast],
    });
    await expect
      .poll(async () => (await snap(page)).heading)
      .toBeGreaterThan(0.4);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect
      .poll(async () => (await snap(page)).input)
      .toEqual({ steer: 0, tuck: false, brake: false });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [slow],
    });
    await expect.poll(async () => (await snap(page)).speed).toBe(0);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchCancel",
      touchPoints: [],
    });
    // The system took the touch: the control lets go and the run goes on.
    await expect
      .poll(async () => (await snap(page)).input)
      .toEqual({ steer: 0, tuck: false, brake: false });
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [left],
    });
    await page.setViewportSize({
      width: viewport.height,
      height: viewport.width,
    });
    await expect(game(page)).toHaveAttribute("data-phase", "paused");
    expect((await snap(page)).input.steer).toBe(0);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await pressCard(page.getByRole("button", { name: "滑走を再開" }), "tap");
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await expect(game(page)).toHaveAttribute("data-phase", "paused");
    await pressCard(page.getByRole("button", { name: "滑走を再開" }), "tap");
    telemetry.push({ check: "interrupted-and-resumed", ...(await snap(page)) });
    // No keyboard, no simulation API writes; UI touch starts a real full run.
    await page.getByRole("button", { name: "一時停止", exact: true }).tap();
    await pressCard(page.getByRole("button", { name: "リトライ", exact: true }), "tap");
    const b = (await page
      .getByRole("button", { name: "前傾", exact: true })
      .boundingBox())!;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ id: 3, x: b.x + b.width / 2, y: b.y + b.height / 2 }],
    });
    await expect(game(page)).toHaveAttribute("data-phase", "finished", {
      timeout: 160_000,
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    telemetry.push({ check: "finish", ...(await snap(page)) });
    await writeFile(
      `${artifactRoot}/touch-${viewport.width}-telemetry.json`,
      JSON.stringify(
        { runId: process.env.WD_RUN_ID ?? "standalone", checks: telemetry },
        null,
        2,
      ),
    );
    await page.screenshot({
      path: `${artifactRoot}/touch-${viewport.width}-finished.png`,
    });
    await pressCard(page.getByRole("button", { name: "リトライ", exact: true }), "tap");
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    expect((await snap(page)).z).toBeLessThan(3);
    await context.close();
  });
}
test("a palm or the address bar does not stop the run on a tablet; what does says why", async ({
  browser,
}, info) => {
  const context = await browser.newContext({
    baseURL: info.project.use.baseURL,
    viewport: { width: 820, height: 1106 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const send = (type: "touchStart" | "touchEnd" | "touchCancel", touchPoints: { id: number; x: number; y: number }[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const steer = async () => (await snap(page)).input.steer;
  await page.goto("./#/experiments/white-descent");
  await enter(page);
  await pressCard(page.getByRole("button", { name: "滑走をはじめる" }), "tap");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  const pad = (await page.getByTestId("cross-pad").boundingBox())!;
  const left = { id: 1, x: pad.x + pad.width * 0.15, y: pad.y + pad.height / 2 };
  // Taken away by the system twice; each new press steers again.
  for (let i = 0; i < 2; i++) {
    await send("touchStart", [left]);
    await expect.poll(steer).toBeLessThan(0);
    await send("touchCancel", []);
    await expect.poll(steer).toBe(0);
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  }
  // The address bar comes and goes while the pad is held.
  await send("touchStart", [left]);
  await expect.poll(steer).toBeLessThan(0);
  for (const height of [1040, 1106]) {
    await page.setViewportSize({ width: 820, height });
    await afterFrames(page, 5);
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    expect(await steer()).toBeLessThan(0);
  }
  await send("touchEnd", []);
  // The rest still stops it, and the card says why.
  const note = page.getByTestId("wd-stopped");
  const stops = async (reason: string) => {
    await expect(game(page)).toHaveAttribute("data-phase", "paused");
    await expect(note).toContainText(reason);
    await pressCard(page.getByRole("button", { name: "滑走を再開" }), "tap");
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  };
  await page.setViewportSize({ width: 410, height: 1106 });
  await stops("画面の向きや大きさ");
  await page.setViewportSize({ width: 1180, height: 746 });
  await stops("画面の向きや大きさ");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await stops("ほかのアプリ");
  await page.getByRole("button", { name: "一時停止", exact: true }).tap();
  await stops("入力を解放して一時停止");
  await context.close();
});

test("visibility interruption, resource cleanup and repeated mount/retry", async ({
  page,
}) => {
  await start(page);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(game(page)).toHaveAttribute("data-phase", "paused");
  expect((await snap(page)).input).toEqual({
    steer: 0,
    tuck: false,
    brake: false,
  });
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
  });
  for (let i = 0; i < 10; i++) {
    await pressCard(page.getByRole("button", { name: "リトライ", exact: true }));
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    await page.getByRole("button", { name: "一時停止", exact: true }).click();
  }
  await page.getByRole("link", { name: "実験一覧へ戻る" }).click();
  expect(await page.evaluate(() => window.__WHITE_DESCENT__)).toBeUndefined();
  await page.getByRole("link", { name: /WHITE DESCENT/ }).click();
  await expect(game(page).locator("canvas")).toHaveCount(1);
});

test("diagnostic API is isolated from UI play and supports seeded checks", async ({
  page,
}) => {
  await page.goto("./?wdSeed=23#/experiments/white-descent");
  await enter(page);
  await pressCard(page.getByRole("button", { name: "滑走をはじめる" }));
  // #151: the UI start counts 3-2-1 first.
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  const before = await snap(page);
  expect(before.seed).toBe(23);
  await page.evaluate(() => {
    const copy = window.__WHITE_DESCENT__!.snapshot();
    copy.x = 10000;
    window.__WHITE_DESCENT__!.setInput({ steer: -1, tuck: true, brake: false });
    window.__WHITE_DESCENT__!.step(2);
  });
  const after = await snap(page);
  expect(after.x).toBeLessThan(-1);
  expect(after.x).toBeGreaterThan(-65);
  expect(after.time).toBeGreaterThan(2);
  await page.evaluate(() => window.__WHITE_DESCENT__!.auto(true));
  await expect
    .poll(async () => (await snap(page)).input.steer)
    .toBeGreaterThan(0);
  await page.evaluate(() => window.__WHITE_DESCENT__!.auto(false));
  await expect
    .poll(async () => (await snap(page)).input)
    .toEqual({ steer: 0, tuck: false, brake: false });
});
test("full course sky presets, seeded おまかせ across retries, BGM and mute", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text());
  });
  await page.goto("./#/experiments/white-descent");
  await enter(page);
  const sky = page.getByLabel("空", { exact: true });
  await expect(sky).toBeVisible();
  const values = await sky
    .locator("option")
    .evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value));
  expect(values).toEqual([
    "blue",
    "sunrise",
    "dawn",
    "cloudsea",
    "sunset",
    "overcast",
    "auto",
  ]);
  // Every preset mounts one scene and renders without errors.
  for (const v of values) {
    await sky.selectOption(v);
    await expect(slope(page)).toHaveCount(1);
  }
  const auto = await sky.locator("option[value=auto]").textContent();
  expect(auto).toMatch(/^おまかせ（.+）$/);
  // A sky never changes the course: same seed, same physics.
  await page.getByLabel("BGM").selectOption("0.18");
  await pressCard(page.getByRole("button", { name: "滑走をはじめる" }));
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  const mute = page.getByRole("button", { name: "ミュート", exact: true });
  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "false");
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: "一時停止", exact: true }).click();
    await pressCard(page.getByRole("button", { name: "リトライ", exact: true }));
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  }
  await page.getByRole("button", { name: "一時停止", exact: true }).click();
  // The seeded pick and the chosen settings survive retries.
  await expect(sky).toHaveValue("auto");
  expect(await sky.locator("option[value=auto]").textContent()).toBe(auto);
  await expect(page.getByLabel("BGM")).toHaveValue("0.18");
  await expect(slope(page)).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("full course camera views switch live and effects volume persists", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text());
  });
  await page.goto("./#/experiments/white-descent");
  await enter(page);
  const view = page.getByLabel("視点");
  const canvas = slope(page);
  await expect(view).toBeVisible();
  expect(
    await view
      .locator("option")
      .evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value)),
  ).toEqual(["chase", "action", "first", "drone"]);
  await expect(page.getByLabel("効果音")).toHaveValue("0.6");
  await page.getByLabel("効果音").selectOption("1");
  await view.selectOption("first");
  await expect(canvas).toHaveAttribute("data-camera", "first");
  await pressCard(page.getByRole("button", { name: "滑走をはじめる" }));
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  // V cycles the view mid-run without remounting the scene.
  await page.keyboard.press("KeyV");
  await expect(canvas).toHaveAttribute("data-camera", "drone");
  await page.keyboard.press("KeyV");
  await expect(canvas).toHaveAttribute("data-camera", "chase");
  await page.getByRole("button", { name: "一時停止", exact: true }).click();
  await view.selectOption("action");
  await expect(canvas).toHaveAttribute("data-camera", "action");
  await pressCard(page.getByRole("button", { name: "滑走を再開" }));
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await page.getByRole("button", { name: "一時停止", exact: true }).click();
  await pressCard(page.getByRole("button", { name: "リトライ", exact: true }));
  await page.getByRole("button", { name: "一時停止", exact: true }).click();
  await expect(view).toHaveValue("action");
  await expect(page.getByLabel("効果音")).toHaveValue("1");
  await expect(canvas).toHaveCount(1);
  await expect(canvas).toHaveAttribute("data-camera", "action");
  expect(errors).toEqual([]);
});

test("full course graphics quality applies live and persists over pause and retry", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text());
  });
  await page.goto("./#/experiments/white-descent");
  await enter(page);
  const quality = page.getByLabel("画質");
  const canvas = slope(page);
  await expect(quality).toBeVisible();
  expect(
    await quality
      .locator("option")
      .evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value)),
  ).toEqual(["auto", "ultra", "high", "balanced", "lite"]);
  // #152: auto is the default and starts at balanced (the former standard).
  await expect(quality).toHaveValue("auto");
  await expect(canvas).toHaveAttribute("data-quality", "auto");
  await expect(canvas).toHaveAttribute("data-level", "balanced");
  const resolution = async () =>
    Number(await canvas.getAttribute("data-resolution"));
  expect(await resolution()).toBeLessThanOrEqual(1.5);
  await pressCard(page.getByRole("button", { name: "滑走をはじめる" }));
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await page.getByRole("button", { name: "一時停止", exact: true }).click();
  // A fixed level draws what it says: Lite has fewer triangles.
  await quality.selectOption("balanced");
  await expect(canvas).toHaveAttribute("data-level", "balanced");
  const triangles = () =>
    page.evaluate(() => window.__WHITE_DESCENT__!.perf().triangles);
  await expect.poll(triangles).toBeGreaterThan(0);
  const full = await triangles();
  await quality.selectOption("lite");
  await expect(canvas).toHaveAttribute("data-quality", "lite");
  await expect(canvas).toHaveAttribute("data-level", "lite");
  expect(await resolution()).toBeLessThanOrEqual(1);
  await expect.poll(triangles).toBeLessThan(full * 0.8);
  await pressCard(page.getByRole("button", { name: "滑走を再開" }));
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await page.getByRole("button", { name: "一時停止", exact: true }).click();
  await quality.selectOption("high");
  await expect(canvas).toHaveAttribute("data-quality", "high");
  await pressCard(page.getByRole("button", { name: "リトライ", exact: true }));
  await page.getByRole("button", { name: "一時停止", exact: true }).click();
  await expect(quality).toHaveValue("high");
  await expect(canvas).toHaveCount(1);
  await expect(canvas).toHaveAttribute("data-quality", "high");
  expect(errors).toEqual([]);
});

// #151 game flow on the full course.
test("start counts down 3-2-1 and Escape mid-count returns to the start card", async ({
  page,
}) => {
  // Record every AudioContext the page makes, to read its state.
  await page.addInitScript(() => {
    const seen: AudioContext[] = [];
    Object.assign(window, { audioContexts: seen });
    const Native = window.AudioContext;
    window.AudioContext = class extends Native {
      constructor(options?: AudioContextOptions) {
        super(options);
        seen.push(this);
      }
    };
  });
  const audioStates = () =>
    page.evaluate(() =>
      (
        (window as unknown as { audioContexts: AudioContext[] })
          .audioContexts ?? []
      ).map((c) => c.state),
    );
  await page.goto("./#/experiments/white-descent");
  await enter(page);
  const begin = page.getByRole("button", { name: "滑走をはじめる" });
  await pressCard(begin);
  const count = page.getByTestId("wd-countdown");
  await expect(count).toHaveText("3");
  await expect(game(page)).toHaveAttribute("data-phase", "ready");
  // The tap starts the sound, and the count keeps it running.
  await expect.poll(audioStates).toEqual(["running"]);
  await expect(begin).toHaveCount(0);
  // A second press during the count cannot start a second one.
  await page.keyboard.press("KeyR");
  await expect(count).toHaveText(/[12]/);
  await page.keyboard.press("Escape");
  await expect(count).toHaveCount(0);
  await expect(begin).toBeVisible();
  await expect(game(page)).toHaveAttribute("data-phase", "ready");
  await expect.poll(audioStates).toEqual(["suspended"]);
  await pressCard(begin);
  await expect(count).toHaveText("2");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  expect((await snap(page)).z).toBeLessThan(3);
  // The run clock stands still while paused.
  await expect.poll(audioStates).toEqual(["running"]);
  await page.getByRole("button", { name: "一時停止", exact: true }).click();
  // Pausing silences the full course too.
  await expect.poll(audioStates).toEqual(["suspended"]);
  const held = (await snap(page)).time;
  await expect
    .poll(async () => (await snap(page)).time, { intervals: [400, 400] })
    .toBe(held);
});

test("result, personal best and settings survive a reload", async ({
  page,
}) => {
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await expect(page.getByTestId("wd-best")).toHaveCount(0);
  await page.getByLabel("画質").selectOption("lite");
  await page.getByLabel("視点").selectOption("drone");
  await page.getByLabel("操作方式").selectOption("expert");
  // A quick deterministic finish on the manual clock (no countdown there).
  const finish = (tuck: boolean) =>
    page.evaluate((tuck) => {
      const api = window.__WHITE_DESCENT__!;
      api.clock("manual");
      api.restart();
      api.setInput({ steer: 0, tuck, brake: false });
      for (let i = 0; i < 200 && api.snapshot().phase === "skiing"; i++)
        api.stepTicks(120);
      api.setInput({ steer: 0, tuck: false, brake: false });
      return api.snapshot().time;
    }, tuck);
  // Straight down the middle misses all 13 gates: +3 s each.
  const fast = (await finish(true)) + 39;
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  await expect(page.getByTestId("wd-result-gates")).toContainText("0/13");
  await expect(page.getByTestId("wd-result-score")).toContainText(
    fast.toFixed(2),
  );
  await expect(page.getByText("自己ベスト更新")).toBeVisible();
  await expect(page.getByTestId("wd-best")).toContainText(fast.toFixed(2));
  // A slower run keeps the old best.
  const slow = (await finish(false)) + 39;
  expect(slow).toBeGreaterThan(fast);
  await expect(page.getByTestId("wd-result-score")).toContainText(
    slow.toFixed(2),
  );
  await expect(page.getByText("自己ベスト更新")).toHaveCount(0);
  await expect(page.getByTestId("wd-best")).toContainText(fast.toFixed(2));
  // Immediate retry from the result card.
  await page.evaluate(() => window.__WHITE_DESCENT__!.clock("realtime"));
  await pressCard(page.getByRole("button", { name: "リトライ", exact: true }));
  await expect(page.getByTestId("wd-countdown")).toBeVisible();
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await page.reload();
  await enter(page);
  await expect(page.getByTestId("wd-best")).toContainText(fast.toFixed(2));
  await expect(page.getByLabel("画質")).toHaveValue("lite");
  await expect(page.getByLabel("視点")).toHaveValue("drone");
  await expect(page.getByLabel("操作方式")).toHaveValue("expert");
  await expect(game(page).locator("canvas")).toHaveAttribute(
    "data-quality",
    "lite",
  );
});

test("lesson follows real key input, Free Ride keeps the best and the mode survives a reload", async ({
  page,
}) => {
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  const lesson = page.getByTestId("wd-lesson");
  // First visit: the lesson is offered to newcomers.
  await expect(page.getByTestId("wd-mode-lesson")).toContainText("はじめての方へ");
  await page.getByTestId("wd-mode-lesson").click();
  await expect(page.getByTestId("wd-mode-lesson")).toHaveAttribute("aria-pressed", "true");
  await pressCard(page.getByRole("button", { name: "練習をはじめる" }));
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await expect(game(page)).toHaveAttribute("data-mode", "lesson");
  await expect(page.getByTestId("wd-gates")).toHaveCount(0);
  await expect(page.getByTestId("wd-mode")).toContainText("LESSON");
  await expect(lesson).toHaveAttribute("data-step", "steer");
  // Each step waits for its own input from the keyboard.
  const holdUntil = async (key: string, next: string) => {
    await page.keyboard.down(key);
    await expect(lesson).toHaveAttribute("data-step", next, { timeout: 5000 });
    await page.keyboard.up(key);
  };
  await page.keyboard.down("ArrowLeft");
  await expect(lesson.getByText("◀ 左")).toHaveAttribute("data-done", "true");
  await page.keyboard.up("ArrowLeft");
  await expect(lesson).toHaveAttribute("data-step", "steer");
  await holdUntil("ArrowRight", "tuck");
  await holdUntil("ArrowUp", "brake");
  await holdUntil("ArrowDown", "jump");
  await page.keyboard.press("Space");
  await expect(lesson).toHaveAttribute("data-step", "done");
  await expect(lesson).toContainText("練習完了");
  // Finish quickly on the manual clock: an unscored result, no best saved.
  const finish = () =>
    page.evaluate(() => {
      const api = window.__WHITE_DESCENT__!;
      api.clock("manual");
      if (api.snapshot().phase !== "skiing") api.restart();
      api.setInput({ steer: 0, tuck: true, brake: false });
      for (let i = 0; i < 200 && api.snapshot().phase === "skiing"; i++)
        api.stepTicks(120);
      api.setInput({ steer: 0, tuck: false, brake: false });
      api.clock("realtime");
    });
  await finish();
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  await expect(page.getByText("LESSON COMPLETE")).toBeVisible();
  await expect(page.getByTestId("wd-result")).toHaveAttribute("data-scored", "false");
  await expect(page.getByTestId("wd-result-gates")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /レースに挑戦/ })).toBeVisible();
  await pressCard(page.getByRole("button", { name: "タイトルへ" }));
  await expect(game(page)).toHaveAttribute("data-phase", "ready");
  await expect(page.getByTestId("wd-mode-lesson")).toContainText("操作を覚える");
  // Free Ride: no gates, an unscored result, the best stays unset.
  await page.getByTestId("wd-mode-free").click();
  await expect(game(page)).toHaveAttribute("data-mode", "free");
  await finish();
  await expect(page.getByText("FREE RIDE COMPLETE")).toBeVisible();
  await expect(page.getByTestId("wd-result-time")).toBeVisible();
  await expect(page.getByText("自己ベスト更新")).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("white-descent.best.v2")),
  ).toBeNull();
  // The mode and the finished lesson come back after a reload.
  await page.reload();
  await enter(page);
  await expect(page.getByTestId("wd-mode-free")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("wd-mode-lesson")).toContainText("操作を覚える");
  // Pause offers a way back to the title, which keeps the mode.
  await pressCard(page.getByRole("button", { name: "フリーライドへ" }));
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await page.keyboard.press("Escape");
  await expect(game(page)).toHaveAttribute("data-phase", "paused");
  await pressCard(page.getByRole("button", { name: "タイトルへ" }));
  await expect(game(page)).toHaveAttribute("data-phase", "ready");
  await expect(game(page)).toHaveAttribute("data-mode", "free");
  await expect(page.getByTestId("wd-countdown")).toHaveCount(0);
});

// Waits n animation frames in the page and returns the run time then.
const afterFrames = (page: Page, n: number) =>
  page.evaluate(
    (n) =>
      new Promise<number>((done) => {
        let i = 0;
        const next = () =>
          ++i < n
            ? requestAnimationFrame(next)
            : done(window.__WHITE_DESCENT__!.snapshot().time);
        requestAnimationFrame(next);
      }),
    n,
  );
// Every visible button says what it does (#151: accessible names).
const expectNamedButtons = async (page: Page) => {
  for (const button of await page.getByRole("button").all()) {
    if (!(await button.isVisible())) continue;
    const name =
      (await button.getAttribute("aria-label")) ?? (await button.innerText());
    expect(name.trim(), await button.evaluate((e) => e.outerHTML)).not.toBe("");
  }
};
const phone = async (
  browser: import("@playwright/test").Browser,
  baseURL: string | undefined,
) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    baseURL,
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return { context, page, errors };
};

test("touch only: lesson, title, race through the gates, result, retry, pause and the best after a reload (#151)", async ({
  browser,
}, info) => {
  test.setTimeout(240_000);
  const { context, page, errors } = await phone(browser, info.project.use.baseURL);
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  const cdp = await context.newCDPSession(page);
  const touch = (type: string, points: { x: number; y: number }[]) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map((p) => ({ id: 7, ...p })),
    });
  const lesson = page.getByTestId("wd-lesson");
  await expectNamedButtons(page);
  // The lesson, by taps and the cross pad only.
  await page.getByTestId("wd-mode-lesson").tap();
  await pressCard(page.getByRole("button", { name: "練習をはじめる" }), "tap");
  await expect(page.getByTestId("wd-countdown")).toBeVisible();
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  const pad = (await page.getByTestId("cross-pad").boundingBox())!;
  const at = (fx: number, fy: number) => ({
    x: pad.x + pad.width * (0.5 + fx),
    y: pad.y + pad.height * (0.5 + fy),
  });
  await expectNamedButtons(page);
  await touch("touchStart", [at(-0.34, 0)]);
  await expect(lesson.getByText("◀ 左")).toHaveAttribute("data-done", "true");
  await touch("touchMove", [at(0.34, 0)]);
  await expect(lesson).toHaveAttribute("data-step", "tuck");
  await touch("touchMove", [at(0, -0.3)]);
  await expect(lesson).toHaveAttribute("data-step", "brake", { timeout: 5000 });
  await touch("touchMove", [at(0, 0.3)]);
  await expect(lesson).toHaveAttribute("data-step", "jump", { timeout: 5000 });
  await touch("touchEnd", []);
  await page.getByRole("button", { name: "ジャンプ", exact: true }).tap();
  await expect(lesson).toHaveAttribute("data-step", "done");
  // Leave the lesson from the pause card and pick the race.
  await page.getByRole("button", { name: "一時停止", exact: true }).tap();
  await pressCard(page.getByRole("button", { name: "タイトルへ" }), "tap");
  await expect(game(page)).toHaveAttribute("data-phase", "ready");
  await page.getByTestId("wd-mode-race").tap();
  await expect(page.getByTestId("wd-mode-race")).toHaveAttribute("aria-pressed", "true");
  await pressCard(page.getByRole("button", { name: "滑走をはじめる" }), "tap");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  // Tuck straight down on the pad, in real time, to the finish: the gates
  // count as they pass and each miss costs GATE_PENALTY seconds.
  await touch("touchStart", [at(0, -0.3)]);
  await expect
    .poll(async () => Number((await page.getByTestId("wd-gates").textContent())!.split("/")[0]), { timeout: 60_000 })
    .toBeGreaterThan(0);
  await expect(game(page)).toHaveAttribute("data-phase", "finished", { timeout: 160_000 });
  await touch("touchEnd", []);
  const end = await snap(page);
  const gatesText = (await page.getByTestId("wd-result-gates").textContent())!;
  const passed = Number(gatesText.split("/")[0]);
  const missed = 13 - passed;
  expect(missed).toBeGreaterThan(0);
  expect(gatesText).toContain(`+${missed * 3}秒`);
  const score = (end.time + missed * 3).toFixed(2);
  await expect(page.getByTestId("wd-result-score")).toContainText(score);
  await expect(page.getByText("自己ベスト更新")).toBeVisible();
  await page.screenshot({ path: `${artifactRoot}/touch-only-result.png` });
  await expectNamedButtons(page);
  // Retry counts down again; pause freezes the clock; back to the title.
  await pressCard(page.getByRole("button", { name: "リトライ", exact: true }), "tap");
  await expect(page.getByTestId("wd-countdown")).toBeVisible();
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await page.getByRole("button", { name: "一時停止", exact: true }).tap();
  await expect(game(page)).toHaveAttribute("data-phase", "paused");
  const frozen = await afterFrames(page, 2);
  expect(await afterFrames(page, 30)).toBe(frozen);
  await pressCard(page.getByRole("button", { name: "タイトルへ" }), "tap");
  await expect(game(page)).toHaveAttribute("data-phase", "ready");
  await page.reload();
  await enter(page);
  await expect(page.getByTestId("wd-best")).toContainText(score);
  await expect(page.getByTestId("wd-mode-lesson")).toContainText("操作を覚える");
  expect(errors).toEqual([]);
  await context.close();
});

test("double taps and stray input never break the flow and it always recovers (#151)", async ({
  browser,
}, info) => {
  test.setTimeout(240_000);
  const { context, page, errors } = await phone(browser, info.project.use.baseURL);
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  const phase = () => game(page).getAttribute("data-phase");
  const countdowns = page.getByTestId("wd-countdown");
  const doubleTap = async (name: string | RegExp) => {
    const box = (await page.getByRole("button", { name, exact: typeof name === "string" }).boundingBox())!;
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
    cardPressed(page);
  };
  const finish = () =>
    page.evaluate(() => {
      const api = window.__WHITE_DESCENT__!;
      api.clock("manual");
      api.setInput({ steer: 0, tuck: true, brake: false });
      for (let i = 0; i < 200 && api.snapshot().phase === "skiing"; i++) api.stepTicks(120);
      api.setInput({ steer: 0, tuck: false, brake: false });
      api.clock("realtime");
    });
  // Each double tap gives one transition and at most one countdown.
  await doubleTap("滑走をはじめる");
  await expect(countdowns).toHaveCount(1);
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  expect((await snap(page)).time).toBeLessThan(1.5);
  await doubleTap("一時停止");
  await expect(game(page)).toHaveAttribute("data-phase", "paused");
  await doubleTap("滑走を再開");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await doubleTap("一時停止");
  await doubleTap("リトライ");
  await expect(countdowns).toHaveCount(1);
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await finish();
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  await doubleTap("リトライ");
  await expect(countdowns).toHaveCount(1);
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await finish();
  // The second tap lands where 滑走をはじめる appears: it must not start
  // a countdown (checked at once, without retrying until it is over).
  await doubleTap("タイトルへ");
  await expect(game(page)).toHaveAttribute("data-phase", "ready");
  await afterFrames(page, 5);
  expect(await countdowns.count()).toBe(0);
  // Keys that mean nothing in a phase change nothing.
  for (const key of ["Escape", "Space", "ArrowUp"]) {
    await page.keyboard.press(key);
    expect(await phase()).toBe("ready");
  }
  // A seeded random walk over every visible control, keys and finishes.
  // After each step: a known phase, one countdown at most, a paused clock
  // that stays put, a valid mode.
  let seed = 151;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed / 2 ** 31;
  };
  const names = [
    "滑走をはじめる",
    "フリーライドへ",
    "練習をはじめる",
    "一時停止",
    "滑走を再開",
    "リトライ",
    "タイトルへ",
    "レースに挑戦",
    "ジャンプ",
  ];
  const log: string[] = [];
  for (let step = 0; step < 90; step++) {
    const r = random();
    if (r < 0.1) {
      log.push("finish");
      if ((await phase()) === "skiing") await finish();
    } else if (r < 0.25) {
      const key = ["Escape", "KeyR", "Space"][Math.floor(random() * 3)];
      log.push(key);
      await page.keyboard.press(key);
    } else if (r < 0.35) {
      const mode = ["race", "free", "lesson"][Math.floor(random() * 3)];
      const button = page.getByTestId(`wd-mode-${mode}`);
      log.push("mode " + mode);
      if (await button.isVisible()) await button.tap();
    } else {
      const visible = [];
      for (const name of names)
        if (await page.getByRole("button", { name, exact: true }).isVisible()) visible.push(name);
      if (!visible.length) continue;
      const name = visible[Math.floor(random() * visible.length)];
      const twice = random() < 0.5;
      log.push((twice ? "double " : "tap ") + name);
      if (twice) await doubleTap(name);
      else {
        await page.getByRole("button", { name, exact: true }).tap();
        cardPressed(page);
      }
    }
    const where = `after ${log.join(" > ")}`;
    expect(["ready", "skiing", "paused", "finished"], where).toContain(await phase());
    expect(["race", "free", "lesson"], where).toContain(await game(page).getAttribute("data-mode"));
    expect(await countdowns.count(), where).toBeLessThanOrEqual(1);
    if ((await phase()) === "paused") {
      const t = await afterFrames(page, 2);
      expect(await afterFrames(page, 10), where).toBe(t);
    }
  }
  // Whatever state the walk ended in, the UI gets back to skiing.
  const state = await phase();
  if (state === "paused") await pressCard(page.getByRole("button", { name: "滑走を再開" }), "tap");
  else if (state === "finished") await pressCard(page.getByRole("button", { name: /リトライ|レースに挑戦/ }), "tap");
  else if (state === "ready" && !(await countdowns.count()))
    await pressCard(page.locator(".wd-primary"), "tap");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  expect(errors).toEqual([]);
  await context.close();
});

test("performance probe: frame times, renderer counters and the ?wdPerf=1 readout (#152)", async ({
  page,
}) => {
  // Off by default: no readout.
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await expect(page.getByRole("button", { name: "滑走をはじめる" })).toBeVisible();
  await expect(page.getByTestId("wd-perf")).toHaveCount(0);
  await page.goto("./?wdSeed=147&wdPerf=1#/experiments/white-descent");
  await enter(page);
  const panel = page.getByTestId("wd-perf");
  await expect(panel).toBeVisible();
  // The readout never blocks the start button.
  await pressCard(page.getByRole("button", { name: "滑走をはじめる" }));
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await page.evaluate(() => window.__WHITE_DESCENT__!.perfReset());
  await expect
    .poll(async () => (await page.evaluate(() => window.__WHITE_DESCENT__!.perf())).frames)
    .toBeGreaterThan(30);
  const perf = await page.evaluate(() => window.__WHITE_DESCENT__!.perf());
  expect(perf.p50).toBeGreaterThan(0);
  expect(perf.p95).toBeGreaterThanOrEqual(perf.p50);
  expect(perf.drawCalls).toBeGreaterThan(0);
  expect(perf.triangles).toBeGreaterThan(0);
  expect(perf.resolution).toBeGreaterThan(0);
  expect(perf.quality).toMatch(/^auto:(ultra|high|balanced|lite)$/);
  // Headless Chromium draws in software and must say so.
  expect(perf.renderer).toMatch(/SwiftShader/i);
  expect(perf.software).toBe(true);
  await expect(panel).toContainText("ソフトウェア描画");
  // The draw count moves by one from frame to frame (and with the auto
  // quality level), so read the counter and the readout together until the
  // readout shows the current count.
  await expect
    .poll(async () => {
      const now = (await page.evaluate(() => window.__WHITE_DESCENT__!.perf())).drawCalls;
      return (await panel.textContent())?.includes(`描画 ${now} 回`);
    })
    .toBe(true);
  // Reset from the readout starts the count again.
  await panel.getByRole("button", { name: "リセット" }).click();
  expect(
    (await page.evaluate(() => window.__WHITE_DESCENT__!.perf())).frames,
  ).toBeLessThan(perf.frames);
});

test("a hidden tab draws nothing and a lost WebGL context recovers (#152)", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await pressCard(page.getByRole("button", { name: "滑走をはじめる" }));
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  // Frames drawn in a stretch of wall time. Whether it draws, not how fast:
  // software rendering gives 5 to 9 in half a second, so allow a second.
  const framesIn = (ms: number) =>
    page.evaluate(
      (ms) =>
        new Promise<number>((done) => {
          const api = window.__WHITE_DESCENT__!;
          api.perfReset();
          setTimeout(() => done(api.perf().frames), ms);
        }),
      ms,
    );
  expect(await framesIn(1000)).toBeGreaterThan(5);
  const setHidden = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await setHidden(true);
  await expect(game(page)).toHaveAttribute("data-phase", "paused");
  expect(await framesIn(500)).toBeLessThanOrEqual(1);
  await setHidden(false);
  expect(await framesIn(1000)).toBeGreaterThan(5);
  await pressCard(page.getByRole("button", { name: "滑走を再開" }));
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  // Lose the context: the run pauses and says it is waiting; give it back:
  // the message goes, the run resumes and draws again.
  await page.evaluate(() => {
    const canvas = document.querySelector("[data-testid=white-descent] canvas") as HTMLCanvasElement;
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl"))!;
    (window as unknown as { lose: WEBGL_lose_context }).lose = gl.getExtension("WEBGL_lose_context")!;
    (window as unknown as { lose: WEBGL_lose_context }).lose.loseContext();
  });
  await expect(page.getByRole("alert")).toContainText("復帰を待っています");
  await expect(game(page)).toHaveAttribute("data-phase", "paused");
  await page.evaluate(() =>
    (window as unknown as { lose: WEBGL_lose_context }).lose.restoreContext(),
  );
  await expect(page.getByRole("alert")).toHaveCount(0);
  await pressCard(page.getByRole("button", { name: "滑走を再開" }));
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  expect(await framesIn(1000)).toBeGreaterThan(5);
  await expect
    .poll(() => page.evaluate(() => window.__WHITE_DESCENT__!.perf().triangles))
    .toBeGreaterThan(0);
  await page.screenshot({ path: `${artifactRoot}/context-restored.png` });
  expect(errors).toEqual([]);
});

// #152 phase 3: touch ergonomics on phones and tablets.
const touchSizes = [
  [390, 844],
  [844, 390],
  [360, 800],
  [800, 360],
  [820, 1180],
  [1180, 820],
  [800, 1280],
  [1280, 800],
];
// Every visible, uncovered control: its name and box. A checkbox counts by
// its label, which is the target.
const targets = (page: Page) =>
  page.evaluate(() => {
    const found = [];
    for (const el of document.querySelectorAll<HTMLElement>(
      "button, a, select, input, summary, [role=group]",
    )) {
      const b = el.getBoundingClientRect();
      if (!b.width || getComputedStyle(el).pointerEvents === "none") continue;
      const top = document.elementFromPoint(
        b.left + b.width / 2,
        b.top + b.height / 2,
      );
      if (!top || !(el === top || el.contains(top) || top.contains(el)))
        continue;
      if (el instanceof HTMLInputElement && el.closest("label")) continue;
      const label = el.getAttribute("aria-label") || el.textContent || "";
      found.push({
        name: label.trim().slice(0, 20),
        w: b.width,
        h: b.height,
        inside:
          b.left >= 0 &&
          b.top >= 0 &&
          b.right <= innerWidth + 0.5 &&
          b.bottom <= innerHeight + 0.5,
      });
    }
    return found;
  });
test("touch targets are 44 px or more and on screen in eight sizes, title and ride (#152)", async ({
  browser,
}, info) => {
  test.setTimeout(240000);
  for (const [width, height] of touchSizes) {
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
      baseURL: info.project.use.baseURL,
    });
    const page = await context.newPage();
    await page.goto("./#/experiments/white-descent");
    await expect(game(page).locator("canvas")).toBeVisible();
    // Notched screens: the game draws under the notch while it is open.
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
      "content",
      /viewport-fit=cover/,
    );
    const begin = page.getByRole("button", { name: "滑走をはじめる" });
    await expect(begin, `${width}x${height} start`).toBeInViewport({
      ratio: 1,
    });
    const first = await targets(page);
    expect(first.filter((t) => !t.inside), `${width}x${height} first screen`).toEqual([]);
    await enter(page);
    await expect(begin, `${width}x${height} title start`).toBeInViewport({
      ratio: 1,
    });
    const title = await targets(page);
    // With the settings and the touch options open, nothing shrinks either.
    await openSettings(page);
    const setup = page.locator(".wd-touch-setup");
    await setup.locator("summary").tap();
    await expect(setup).toHaveAttribute("open", "");
    await expect(page.getByLabel("十字の中央の遊び")).toBeVisible();
    const options = await targets(page);
    await begin.scrollIntoViewIfNeeded();
    await pressCard(begin, "tap");
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    const ride = await targets(page);
    for (const [where, list] of [
      ["first", first],
      ["title", title],
      ["options", options],
      ["ride", ride],
    ] as const) {
      const small = list.filter((t) => t.w < 44 || t.h < 44);
      expect(small, `${width}x${height} ${where}`).toEqual([]);
    }
    expect(
      ride.filter((t) => !t.inside),
      `${width}x${height} ride on screen`,
    ).toEqual([]);
    expect(ride.map((t) => t.name)).toEqual(
      expect.arrayContaining(["十字ハンドル", "ジャンプ", "一時停止"]),
    );
    await page.screenshot({
      path: `${artifactRoot}/touch-targets-${width}x${height}.png`,
    });
    // Leaving the game gives the page its viewport tag back.
    await page.goto("./");
    await expect(page.locator('meta[name="viewport"]')).not.toHaveAttribute(
      "content",
      /viewport-fit/,
    );
    await context.close();
  }
});
test("touch layout: one hand, right hand, pad size and dead zone apply and persist; diagonal with a jump (#152)", async ({
  browser,
}, info) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    baseURL: info.project.use.baseURL,
  });
  const page = await context.newPage();
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await openSettings(page);
  await page.locator(".wd-touch-setup summary").tap();
  await page.getByLabel("操作の配置").selectOption("one");
  await page.getByLabel("操作部の大きさ").selectOption("large");
  await page.getByLabel("十字の中央の遊び").selectOption("wide");
  await expect(page.locator(".wd-help")).toContainText("右下の十字");
  // Saved: a reload keeps all three.
  await page.reload();
  await enter(page);
  await openSettings(page);
  await page.locator(".wd-touch-setup summary").tap();
  await expect(page.getByLabel("操作の配置")).toHaveValue("one");
  await expect(page.getByLabel("操作部の大きさ")).toHaveValue("large");
  await expect(page.getByLabel("十字の中央の遊び")).toHaveValue("wide");
  await pressCard(page.getByRole("button", { name: "滑走をはじめる" }), "tap");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  const pad = (await page.getByTestId("cross-pad").boundingBox())!;
  const jump = (await page
    .getByRole("button", { name: "ジャンプ", exact: true })
    .boundingBox())!;
  // One hand: the pad at the bottom right, the jump right above it.
  expect(pad.x + pad.width).toBeGreaterThan(390 - 30);
  expect(pad.width).toBeGreaterThan(148 * 1.1);
  expect(jump.y + jump.height).toBeLessThanOrEqual(pad.y);
  expect(jump.x + jump.width).toBeGreaterThan(390 - 30);
  const cdp = await context.newCDPSession(page);
  // Pad coordinates in thumb travel units, as CrossPad reads them.
  const at = (id: number, x: number, y: number) => ({
    id,
    x: pad.x + pad.width * (0.5 + x * 0.36),
    y: pad.y + pad.height * (0.5 + y * 0.36),
  });
  // 0.2 is past the standard dead zone (0.17) but inside the wide one.
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [at(1, 0.2, 0)],
  });
  await expect.poll(async () => (await snap(page)).input.steer).toBe(0);
  // Up-right on the pad and the jump with a second finger, together.
  const finger = {
    id: 2,
    x: jump.x + jump.width / 2,
    y: jump.y + jump.height / 2,
  };
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [at(1, 0.7, -0.7)],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [at(1, 0.7, -0.7), finger],
  });
  await expect
    .poll(async () => (await snap(page)).input)
    .toMatchObject({ tuck: true, brake: false, jump: true });
  expect((await snap(page)).input.steer).toBeGreaterThan(0.5);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect
    .poll(async () => (await snap(page)).input)
    .toEqual({ steer: 0, tuck: false, brake: false });
  // Right hand, small: the pad on the right, the jump on the left.
  await page.getByRole("button", { name: "一時停止", exact: true }).tap();
  await openSettings(page);
  await page.locator(".wd-touch-setup summary").tap();
  await page.getByLabel("操作の配置").selectOption("right");
  await page.getByLabel("操作部の大きさ").selectOption("small");
  await pressCard(page.getByRole("button", { name: "滑走を再開" }), "tap");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  const right = (await page.getByTestId("cross-pad").boundingBox())!;
  const left = (await page
    .getByRole("button", { name: "ジャンプ", exact: true })
    .boundingBox())!;
  expect(right.x).toBeGreaterThan(195);
  expect(right.width).toBeLessThan(148);
  expect(left.x + left.width).toBeLessThan(195);
  await page.screenshot({ path: `${artifactRoot}/touch-layout-right.png` });
  await context.close();
});
test("the jump is a large round button that also takes near misses, without taking the pad's or the edge button's touches", async ({
  browser,
}, info) => {
  for (const [width, height, side, expert] of [
    [390, 844, "left", false],
    [390, 844, "one", true],
    [320, 568, "one", true],
    [844, 390, "right", true],
    [568, 320, "left", false],
  ] as const) {
    const at = `${width}x${height} ${side}${expert ? " expert" : ""}`;
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
      baseURL: info.project.use.baseURL,
    });
    const page = await context.newPage();
    await page.goto("./?wdSeed=147#/experiments/white-descent");
    await enter(page);
    await openSettings(page);
    await page.locator(".wd-touch-setup summary").tap();
    await page.getByLabel("操作の配置").selectOption(side);
    await page.getByLabel("操作部の大きさ").selectOption("large");
    if (expert)
      await page
        .locator("select", { has: page.locator('option[value="expert"]') })
        .first()
        .selectOption("expert");
    await pressCard(page.getByRole("button", { name: "滑走をはじめる" }), "tap");
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    const jump = (await page
      .getByRole("button", { name: "ジャンプ", exact: true })
      .boundingBox())!;
    expect(jump.width, at).toBeGreaterThanOrEqual(96);
    expect(Math.abs(jump.width - jump.height), at).toBeLessThan(1);
    // Nothing on the ride is covered by the button.
    for (const other of [".wd-hud", ".wd-header", ".wd-cross", ".wd-edge", ".wd-feel"]) {
      if (other === ".wd-edge" && !expert) continue;
      const b = (await page.locator(other).first().boundingBox())!;
      expect(
        b.x >= jump.x + jump.width ||
          b.x + b.width <= jump.x ||
          b.y >= jump.y + jump.height ||
          b.y + b.height <= jump.y,
        `${at} jump over ${other}`,
      ).toBe(true);
    }
    // Which control a touch reaches, along the pad's rim and in the edge
    // button's corners.
    const stolen = await page.evaluate(() => {
      const hit = (x: number, y: number) =>
        !!document.elementFromPoint(x, y)?.closest(".wd-jump");
      const pad = document.querySelector(".wd-cross")!.getBoundingClientRect();
      const edge = document.querySelector(".wd-edge")?.getBoundingClientRect();
      let n = 0;
      for (let a = 0; a < 360; a += 5) {
        const r = pad.width / 2 - 2;
        const t = (a * Math.PI) / 180;
        if (
          hit(
            pad.x + pad.width / 2 + r * Math.cos(t),
            pad.y + pad.height / 2 + r * Math.sin(t),
          )
        )
          n++;
      }
      if (edge)
        for (const x of [edge.left + 8, edge.right - 8])
          for (const y of [edge.top + 8, edge.bottom - 8]) if (hit(x, y)) n++;
      return n;
    });
    expect(stolen, at).toBe(0);
    // A thumb 12 px above the button still jumps, and lets go again.
    const cdp = await context.newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ id: 1, x: jump.x + jump.width / 2, y: jump.y - 12 }],
    });
    await expect.poll(async () => (await snap(page)).input.jump, at).toBe(true);
    await page.screenshot({
      path: `${artifactRoot}/jump-button-${width}x${height}-${side}.png`,
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect
      .poll(async () => !!(await snap(page)).input.jump, at)
      .toBe(false);
    await context.close();
  }
});
test("switching apps mid-run pauses, drops a held pad and brings the sound back on resume (#152)", async ({
  browser,
}, info) => {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    baseURL: info.project.use.baseURL,
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const seen: AudioContext[] = [];
    Object.assign(window, { audioContexts: seen });
    const Native = window.AudioContext;
    window.AudioContext = class extends Native {
      constructor(options?: AudioContextOptions) {
        super(options);
        seen.push(this);
      }
    };
  });
  const audioStates = () =>
    page.evaluate(() =>
      (
        (window as unknown as { audioContexts: AudioContext[] })
          .audioContexts ?? []
      ).map((c) => c.state),
    );
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await pressCard(page.getByRole("button", { name: "滑走をはじめる" }), "tap");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await expect.poll(audioStates).toEqual(["running"]);
  const pad = (await page.getByTestId("cross-pad").boundingBox())!;
  const cdp = await context.newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ id: 1, x: pad.x + pad.width * 0.85, y: pad.y + pad.height / 2 }],
  });
  await expect.poll(async () => (await snap(page)).input.steer).toBeGreaterThan(0);
  // The app goes to the background with the thumb still down.
  const setHidden = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => hidden,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await setHidden(true);
  await expect(game(page)).toHaveAttribute("data-phase", "paused");
  expect((await snap(page)).input).toEqual({ steer: 0, tuck: false, brake: false });
  await expect.poll(audioStates).toEqual(["suspended"]);
  // The stale contact ends while away; it must not steer after the return.
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  await setHidden(false);
  await expect(game(page)).toHaveAttribute("data-phase", "paused");
  await pressCard(page.getByRole("button", { name: "滑走を再開" }), "tap");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await expect.poll(audioStates).toEqual(["running"]);
  expect((await snap(page)).input).toEqual({ steer: 0, tuck: false, brake: false });
  // A new contact steers as usual.
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ id: 3, x: pad.x + pad.width * 0.15, y: pad.y + pad.height / 2 }],
  });
  await expect.poll(async () => (await snap(page)).input.steer).toBeLessThan(0);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await context.close();
});

test("course picker: ALPINE EXPRESS by touch, its own best and medals, the pick survives a reload (#153)", async ({
  browser,
}, info) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    baseURL: info.project.use.baseURL,
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  const north = page.getByTestId("wd-course-north-ridge"),
    alpine = page.getByTestId("wd-course-alpine-express"),
    open = page.getByTestId("wd-course-open");
  // NORTH RIDGE stays the default, with its numbers.
  await expect(game(page)).toHaveAttribute("data-course", "north-ridge");
  await expect(open).toContainText("NORTH RIDGE");
  await expect(page.locator(".wd-stats")).toContainText("1.8 KM");
  await open.tap();
  await expect(north).toHaveAttribute("aria-pressed", "true");
  for (const b of [open, north, alpine]) {
    const box = (await b.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("wd-map")).toHaveCount(0);
  // A NORTH RIDGE best first, straight down (all 13 gates missed).
  const finish = () =>
    page.evaluate(() => {
      const api = window.__WHITE_DESCENT__!;
      api.clock("manual");
      api.restart();
      api.setInput({ steer: 0, tuck: true, brake: false });
      for (let i = 0; i < 200 && api.snapshot().phase === "skiing"; i++)
        api.stepTicks(120);
      api.setInput({ steer: 0, tuck: false, brake: false });
      return api.snapshot().time;
    });
  const ridge = (await finish()) + 39;
  await expect(page.getByTestId("wd-result-gates")).toContainText("0/13");
  await pressCard(page.getByRole("button", { name: "タイトルへ" }), "tap");
  await expect(page.getByTestId("wd-best")).toContainText(ridge.toFixed(2));
  // Pick ALPINE EXPRESS by touch: a new game, its own numbers, no best yet.
  await open.tap();
  await alpine.tap();
  await expect(game(page)).toHaveAttribute("data-course", "alpine-express");
  await expect(page.getByTestId("wd-map")).toHaveCount(0);
  await open.tap();
  await expect(alpine).toHaveAttribute("aria-pressed", "true");
  await expect(north).toHaveAttribute("aria-pressed", "false");
  await expect(north).toContainText(`自己ベスト ${ridge.toFixed(2)} 秒`);
  await expect(alpine).toContainText("記録なし");
  // Picking the course already chosen only closes the map.
  await alpine.tap();
  await expect(page.getByTestId("wd-map")).toHaveCount(0);
  await expect(page.locator(".wd-location")).toContainText("ALPINE EXPRESS");
  await expect(page.locator(".wd-stats")).toContainText("2.2 KM");
  await expect(page.getByTestId("wd-best")).toHaveCount(0);
  await expect(game(page).locator("canvas")).toHaveCount(1);
  expect((await snap(page)).remaining).toBe(2200);
  // Start by touch (countdown), then the fast line on the manual clock.
  await pressCard(page.getByRole("button", { name: "滑走をはじめる" }), "tap");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  const fast = await page.evaluate(() => {
    const api = window.__WHITE_DESCENT__!;
    api.clock("manual");
    const gates = [
      [-16, 220], [16, 370], [-16, 560], [16, 710], [-16, 860], [16, 1000],
      [-16, 1160], [16, 1310], [-16, 1460], [16, 1600], [-16, 1760], [16, 1910],
      [0, 2080],
    ];
    let w = 0;
    let top = 0;
    for (let i = 0; i < 30000 && api.snapshot().phase === "skiing"; i++) {
      const s = api.snapshot();
      top = Math.max(top, s.speed);
      while (w < gates.length && s.z >= gates[w][1]) w++;
      const t = gates[w] ?? [0, 2200];
      const n = gates[w + 1];
      const x = n ? t[0] + Math.max(-1, Math.min(1, n[0] - t[0])) * 2 : t[0];
      const err = Math.atan2(x - s.x, Math.max(14, t[1] - s.z)) - s.heading;
      api.setInput({ steer: Math.max(-1, Math.min(1, err * 4)), tuck: true, brake: false });
      api.stepTicks(1);
    }
    api.setInput({ steer: 0, tuck: false, brake: false });
    return { time: api.snapshot().time, falls: api.snapshot().falls, top };
  });
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  expect(fast.falls).toBe(0);
  // Faster than NORTH RIDGE allows (28 m/s there).
  expect(fast.top).toBeGreaterThan(32);
  await expect(page.getByText("2,200 m の滑降を完走")).toBeVisible();
  await expect(page.getByTestId("wd-result-gates")).toContainText("13/13");
  await expect(page.getByTestId("wd-result-score")).toContainText(fast.time.toFixed(2));
  await expect(page.locator("[data-medal]")).toHaveAttribute("data-medal", "gold");
  await expect(page.getByText("自己ベスト更新")).toBeVisible();
  await page.screenshot({ path: `${artifactRoot}/course-alpine-result.png` });
  // The pick and each course's best survive a reload.
  await page.reload();
  await enter(page);
  await expect(game(page)).toHaveAttribute("data-course", "alpine-express");
  await expect(page.getByTestId("wd-best")).toContainText(fast.time.toFixed(2));
  await page.screenshot({ path: `${artifactRoot}/course-alpine-title.png` });
  await open.tap();
  await north.tap();
  await expect(game(page)).toHaveAttribute("data-course", "north-ridge");
  await expect(page.getByTestId("wd-best")).toContainText(ridge.toFixed(2));
  // NORTH RIDGE keeps the storage key it always had.
  expect(
    await page.evaluate(() => [
      JSON.parse(localStorage.getItem("white-descent.best.v2")!).score,
      JSON.parse(localStorage.getItem("white-descent.best.v2.alpine-express")!).score,
    ]),
  ).toEqual([ridge, fast.time]);
  expect(errors).toEqual([]);
  await context.close();
});

test("WHITE FOREST: the jump line through the bands for gold, the lane line clean, both by the shared engine (#153)", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { whiteForest } = await import("../../src/experiments/white-descent/courses");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await page.getByTestId("wd-course-open").click();
  await page.getByTestId("wd-course-white-forest").click();
  await expect(game(page)).toHaveAttribute("data-course", "white-forest");
  await expect(page.getByTestId("wd-mode-race")).toContainText("8ゲート");
  const ride = (line: "fast" | "safe") =>
    page.evaluate(
      ({ points, jumps, vmax }) => {
        const api = window.__WHITE_DESCENT__!;
        api.clock("manual");
        api.restart();
        let w = 0,
          j = 0;
        for (let i = 0; i < 40000 && api.snapshot().phase === "skiing"; i++) {
          const s = api.snapshot();
          while (w < points.length && s.z >= points[w].z) w++;
          const t = points[w] ?? { x: 0, z: 2000 };
          const err = Math.atan2(t.x - s.x, Math.max(14, t.z - s.z)) - s.heading;
          let jump = false;
          while (j < jumps.length && s.z >= jumps[j]) {
            jump = true;
            j++;
          }
          api.setInput({
            steer: Math.max(-1, Math.min(1, err * 4)),
            tuck: vmax > 90 || (Math.abs(err) < 0.12 && s.speed < vmax),
            brake: s.speed > vmax + 3,
            ...(jump ? { jump } : {}),
          });
          api.stepTicks(1);
        }
        api.setInput({ steer: 0, tuck: false, brake: false });
        const s = api.snapshot();
        return { time: s.time, falls: s.falls, strikes: s.collisions.strikes, jumps: s.jumps };
      },
      {
        points: [...whiteForest.gates, ...whiteForest.routes![line]].sort((a, b) => a.z - b.z),
        jumps: line === "fast" ? whiteForest.routes!.jumps : [],
        vmax: line === "fast" ? 99 : 22,
      },
    );
  const fast = await ride("fast");
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  expect(fast).toMatchObject({ falls: 0, strikes: 0, jumps: 9 });
  await expect(page.getByTestId("wd-result-gates")).toContainText("8/8");
  await expect(page.locator("[data-medal]")).toHaveAttribute("data-medal", "gold");
  await expect(page.getByText("2,000 m の滑降を完走")).toBeVisible();
  await page.screenshot({ path: `${artifactRoot}/course-forest-result.png` });
  const safe = await ride("safe");
  expect(safe).toMatchObject({ falls: 0, strikes: 0, jumps: 0 });
  expect(safe.time - fast.time).toBeGreaterThan(10);
  await expect(page.getByTestId("wd-result-gates")).toContainText("8/8");
  expect(errors).toEqual([]);
});

test("SNOW GARDEN from the course map: the wide gentle course, its alley line for gold, the way round for silver (#153)", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { snowGarden } = await import("../../src/experiments/white-descent/courses");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await page.getByTestId("wd-course-open").click();
  const map = page.getByTestId("wd-map");
  await expect(map).toBeVisible();
  await expect(map.locator(".wd-map-list").getByRole("button", { name: /SNOW GARDEN/ })).toContainText("初級 · 1.5 km");
  await expect(page.getByTestId("wd-course-north-ridge")).toBeFocused();
  // A line on the drawing picks its course too.
  await map.locator(".wd-map-line").nth(3).dispatchEvent("click");
  await expect(game(page)).toHaveAttribute("data-course", "snow-garden");
  await expect(map).toHaveCount(0);
  await expect(page.getByTestId("wd-course-open")).toBeFocused();
  await expect(page.getByTestId("wd-course-open")).toContainText("SNOW GARDEN");
  await expect(page.getByTestId("wd-mode-race")).toContainText("4ゲート");
  expect((await snap(page)).remaining).toBe(1500);
  const ride = (line: "fast" | "safe") =>
    page.evaluate(
      ({ points, vmax }) => {
        const api = window.__WHITE_DESCENT__!;
        api.clock("manual");
        api.restart();
        let w = 0;
        for (let i = 0; i < 40000 && api.snapshot().phase === "skiing"; i++) {
          const s = api.snapshot();
          while (w < points.length && s.z >= points[w].z) w++;
          const t = points[w] ?? { x: 0, z: 1500 };
          const err = Math.atan2(t.x - s.x, Math.max(14, t.z - s.z)) - s.heading;
          api.setInput({
            steer: Math.max(-1, Math.min(1, err * 4)),
            tuck: vmax > 90 || (Math.abs(err) < 0.12 && s.speed < vmax),
            brake: s.speed > vmax + 3,
          });
          api.stepTicks(1);
        }
        api.setInput({ steer: 0, tuck: false, brake: false });
        const s = api.snapshot();
        return { time: s.time, falls: s.falls, strikes: s.collisions.strikes };
      },
      {
        points: [...snowGarden.gates, ...snowGarden.routes![line]].sort((a, b) => a.z - b.z),
        vmax: line === "fast" ? 99 : 22,
      },
    );
  const fast = await ride("fast");
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  expect(fast).toMatchObject({ falls: 0, strikes: 0 });
  await expect(page.getByTestId("wd-result-gates")).toContainText("4/4");
  await expect(page.locator("[data-medal]")).toHaveAttribute("data-medal", "gold");
  await expect(page.getByText("1,500 m の滑降を完走")).toBeVisible();
  const safe = await ride("safe");
  expect(safe).toMatchObject({ falls: 0, strikes: 0 });
  expect(safe.time).toBeGreaterThan(fast.time);
  await expect(page.getByTestId("wd-result-gates")).toContainText("4/4");
  await expect(page.locator("[data-medal]")).toHaveAttribute("data-medal", "silver");
  // The map card carries the best.
  await pressCard(page.getByRole("button", { name: "タイトルへ" }));
  await page.getByTestId("wd-course-open").click();
  await expect(page.getByTestId("wd-course-snow-garden")).toContainText(
    `自己ベスト ${fast.time.toFixed(2)} 秒`,
  );
  expect(errors).toEqual([]);
});

test("FROZEN CANYON from the course map: over the crevasses for gold, round them for silver (#153)", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { frozenCanyon, canyonBends } = await import("../../src/experiments/white-descent/courses");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await page.getByTestId("wd-course-open").click();
  const map = page.getByTestId("wd-map");
  await expect(map).toBeVisible();
  await expect(map.locator(".wd-map-list").getByRole("button", { name: /FROZEN CANYON/ })).toContainText("上級 · 1.95 km");
  await expect(page.getByTestId("wd-course-north-ridge")).toBeFocused();
  // A line on the drawing picks its course too.
  await map.locator(".wd-map-line").nth(4).dispatchEvent("click");
  await expect(game(page)).toHaveAttribute("data-course", "frozen-canyon");
  await expect(map).toHaveCount(0);
  await expect(page.getByTestId("wd-course-open")).toBeFocused();
  await expect(page.getByTestId("wd-course-open")).toContainText("FROZEN CANYON");
  await expect(page.getByTestId("wd-mode-race")).toContainText("7ゲート");
  expect((await snap(page)).remaining).toBe(1950);
  const ride = (line: "fast" | "safe") =>
    page.evaluate(
      ({ points, vmax, jumps }) => {
        const api = window.__WHITE_DESCENT__!;
        api.clock("manual");
        api.restart();
        let w = 0,
          j = 0;
        for (let i = 0; i < 40000 && api.snapshot().phase === "skiing"; i++) {
          const s = api.snapshot();
          while (w < points.length && s.z >= points[w].z) w++;
          const t = points[w] ?? { x: 0, z: 1950 };
          const err = Math.atan2(t.x - s.x, Math.max(14, t.z - s.z)) - s.heading;
          api.setInput({
            steer: Math.max(-1, Math.min(1, err * 4)),
            tuck: vmax > 90 || (Math.abs(err) < 0.12 && s.speed < vmax),
            brake: s.speed > vmax + 3,
            jump: s.z >= (jumps[j] ?? Infinity),
          });
          while (s.z >= jumps[j]) j++;
          api.stepTicks(1);
        }
        api.setInput({ steer: 0, tuck: false, brake: false });
        const s = api.snapshot();
        return { time: s.time, falls: s.falls, strikes: s.collisions.strikes, jumps: s.jumps };
      },
      {
        points: [...frozenCanyon.gates, ...frozenCanyon.routes![line]].sort((a, b) => a.z - b.z),
        vmax: line === "fast" ? 99 : 22,
        jumps: line === "fast" ? canyonBends.map((z) => z - 9) : [],
      },
    );
  const fast = await ride("fast");
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  expect(fast).toMatchObject({ falls: 0, strikes: 0 });
  await expect(page.getByTestId("wd-result-gates")).toContainText("7/7");
  await expect(page.locator("[data-medal]")).toHaveAttribute("data-medal", "gold");
  await expect(page.getByText("1,950 m の滑降を完走")).toBeVisible();
  const safe = await ride("safe");
  expect(safe).toMatchObject({ falls: 0, strikes: 0 });
  expect(safe.time).toBeGreaterThan(fast.time);
  await expect(page.getByTestId("wd-result-gates")).toContainText("7/7");
  await expect(page.locator("[data-medal]")).toHaveAttribute("data-medal", "silver");
  // The map card carries the best.
  await pressCard(page.getByRole("button", { name: "タイトルへ" }));
  await page.getByTestId("wd-course-open").click();
  await expect(page.getByTestId("wd-course-frozen-canyon")).toContainText(
    `自己ベスト ${fast.time.toFixed(2)} 秒`,
  );
  expect(errors).toEqual([]);
});

test("HEAVEN'S EDGE from the course map: off the kickers for gold, the broad crest for silver (#153)", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { heavensEdge, edgeKickers } = await import("../../src/experiments/white-descent/courses");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await page.getByTestId("wd-course-open").click();
  const map = page.getByTestId("wd-map");
  await expect(map).toBeVisible();
  await expect(map.locator(".wd-map-list").getByRole("button", { name: /HEAVEN'S EDGE/ })).toContainText("上級 · 2.15 km");
  await expect(page.getByTestId("wd-course-north-ridge")).toBeFocused();
  // A line on the drawing picks its course too.
  await map.locator(".wd-map-line").nth(5).dispatchEvent("click");
  await expect(game(page)).toHaveAttribute("data-course", "heavens-edge");
  await expect(map).toHaveCount(0);
  await expect(page.getByTestId("wd-course-open")).toBeFocused();
  await expect(page.getByTestId("wd-course-open")).toContainText("HEAVEN'S EDGE");
  await expect(page.getByTestId("wd-mode-race")).toContainText("7ゲート");
  expect((await snap(page)).remaining).toBe(2150);
  const ride = (line: "fast" | "safe") =>
    page.evaluate(
      ({ points, vmax, jumps }) => {
        const api = window.__WHITE_DESCENT__!;
        api.clock("manual");
        api.restart();
        let w = 0,
          j = 0;
        for (let i = 0; i < 40000 && api.snapshot().phase === "skiing"; i++) {
          const s = api.snapshot();
          while (w < points.length && s.z >= points[w].z) w++;
          const t = points[w] ?? { x: 0, z: 2150 };
          const err = Math.atan2(t.x - s.x, Math.max(14, t.z - s.z)) - s.heading;
          api.setInput({
            steer: Math.max(-1, Math.min(1, err * 4)),
            tuck: vmax > 90 || (Math.abs(err) < 0.12 && s.speed < vmax),
            brake: s.speed > vmax + 3,
            jump: s.z >= (jumps[j] ?? Infinity),
          });
          while (s.z >= jumps[j]) j++;
          api.stepTicks(1);
        }
        api.setInput({ steer: 0, tuck: false, brake: false });
        const s = api.snapshot();
        return { time: s.time, falls: s.falls, strikes: s.collisions.strikes, jumps: s.jumps };
      },
      {
        points: [...heavensEdge.gates, ...heavensEdge.routes![line]].sort((a, b) => a.z - b.z),
        vmax: line === "fast" ? 99 : 22,
        jumps: line === "fast" ? edgeKickers.map((z) => z - 1) : [],
      },
    );
  const fast = await ride("fast");
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  expect(fast).toMatchObject({ falls: 0, strikes: 0 });
  await expect(page.getByTestId("wd-result-gates")).toContainText("7/7");
  await expect(page.locator("[data-medal]")).toHaveAttribute("data-medal", "gold");
  await expect(page.getByText("2,150 m の滑降を完走")).toBeVisible();
  const safe = await ride("safe");
  expect(safe).toMatchObject({ falls: 0, strikes: 0 });
  expect(safe.time).toBeGreaterThan(fast.time);
  await expect(page.getByTestId("wd-result-gates")).toContainText("7/7");
  await expect(page.locator("[data-medal]")).toHaveAttribute("data-medal", "silver");
  // The map card carries the best.
  await pressCard(page.getByRole("button", { name: "タイトルへ" }));
  await page.getByTestId("wd-course-open").click();
  await expect(page.getByTestId("wd-course-heavens-edge")).toContainText(
    `自己ベスト ${fast.time.toFixed(2)} 秒`,
  );
  expect(errors).toEqual([]);
});

test("SECRET VALLEY from the course map: over the edge and back, the safe way down, the jump for gold", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { courses, secretValley } = await import("../../src/experiments/white-descent/courses");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Bests from when the course was 450 m and 1.3 km long: kept, not compared.
  const old = JSON.stringify({ score: 24, time: 24, missed: 0, topSpeed: 23, falls: 0, splits: [7, 18, 23] });
  const oldKey = "white-descent.best.v2.secret-valley";
  await page.addInitScript(([k, v]) => (localStorage.setItem(k, v), localStorage.setItem(`${k}.1300`, v)), [oldKey, old]);
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await page.getByTestId("wd-course-open").click();
  // Each group of courses has a map of its own, with its drawing and cards.
  const map = page.getByTestId("wd-map"),
    count = (of: (c: (typeof courses)[number]) => boolean) => courses.filter(of).length;
  await expect(map.locator(".wd-map-line")).toHaveCount(6);
  await expect(map.locator(".wd-map-list li")).toHaveCount(count((c) => !c.secret && !c.world));
  await page.keyboard.press("Escape");
  await openGroup(page, "world");
  await expect(page.getByRole("dialog", { name: "世界の山めぐり" })).toBeVisible();
  await expect(map.locator(".wd-map-line")).toHaveCount(count((c) => Boolean(c.world)));
  await expect(map.getByTestId("wd-course-alpen-bahn")).toContainText("スイス · 中級 · 1.3 km");
  await page.getByRole("button", { name: "入口へもどる" }).click();
  await page.getByTestId("wd-door-secret").click();
  await expect(page.getByRole("dialog", { name: "裏コース" })).toBeVisible();
  await expect(map.locator(".wd-map-line")).toHaveCount(count((c) => Boolean(c.secret)));
  await expect(map.locator(".wd-map-list li")).toHaveCount(count((c) => Boolean(c.secret)));
  const card = map.getByTestId("wd-course-secret-valley");
  // What it has in store, as the rides of the park.
  await expect(card).toContainText("断崖の道");
  await expect(card).toContainText("フクロウの森");
  await expect(card).toContainText("鐘の道");
  await expect(card).toContainText("仕掛け 8");
  await expect(card).toContainText("上級 · 1.7 km");
  await expect(card).toContainText("記録なし");
  await card.click();
  await expect(game(page)).toHaveAttribute("data-course", "secret-valley");
  const ride = (line: "fast" | "safe" | "straight") =>
    page.evaluate(
      ({ points, jumps, tuck, straight }) => {
        const api = window.__WHITE_DESCENT__!;
        api.clock("manual");
        api.restart();
        let s = api.snapshot();
        for (let i = 0; i < 16000 && s.phase === "skiing"; i++) {
          // Straight on: stop half-way down the drop.
          if (straight && s.valley!.slipping && s.valley!.air < -1) break;
          const t = straight ? { x: 0, z: 1650 } : (points.find((p) => p.z > s.z) ?? { x: 0, z: 1650 });
          const err = straight ? 0 : Math.atan2(t.x - s.x, Math.max(14, t.z - s.z)) - s.heading;
          api.setInput({
            steer: Math.max(-1, Math.min(1, err * 3)),
            tuck,
            brake: false,
            jump: jumps.some((z) => s.z >= z && s.z < z + 2),
          });
          api.stepTicks(1);
          s = api.snapshot();
        }
        return { time: s.time, falls: s.falls, z: s.z };
      },
      {
        points: [
          ...secretValley.gates,
          ...(line === "straight" ? [] : secretValley.routes![line]),
        ].sort((a, b) => a.z - b.z),
        jumps: line === "fast" ? secretValley.routes!.jumps : [],
        tuck: line === "fast",
        straight: line === "straight",
      },
    );
  await ride("straight");
  await expect(page.getByText("落下 · 難所の手前に戻ります")).toBeVisible();
  const back = await page.evaluate(() => {
    const api = window.__WHITE_DESCENT__!;
    api.stepTicks(130);
    return api.snapshot();
  });
  expect(back).toMatchObject({ falls: 1, phase: "skiing" });
  // On a lane again, a little higher up.
  expect(back.z).toBeGreaterThanOrEqual(128);
  expect(back.valley!.slipping).toBe(false);
  const safe = await ride("safe");
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  expect(safe.falls).toBe(0);
  expect(Math.abs(safe.time - 84)).toBeLessThan(2.5);
  await expect(page.getByTestId("wd-result-gates")).toContainText("7/7");
  // Past the bells: some ring, and the result tells how many.
  await expect(page.getByTestId("wd-result-bells")).toContainText(/鐘の演奏 \d+\/9/);
  const fast = await ride("fast");
  expect(fast.falls).toBe(0);
  expect(fast.time).toBeLessThan(safe.time - 2.5);
  await expect(page.locator("[data-medal]")).toHaveAttribute("data-medal", "gold");
  const kept = await page.evaluate((k) => [localStorage.getItem(k), localStorage.getItem(`${k}.1300`), localStorage.getItem(`${k}.1650`)], oldKey);
  expect(kept[0]).toBe(old);
  expect(kept[1]).toBe(old);
  expect(JSON.parse(kept[2]!).time).toBeCloseTo(fast.time, 1);
  expect(errors).toEqual([]);
});

test("SECRET VALLEY: the bells sound as the skier passes, and the signs name the ways", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    localStorage.setItem("white-descent.settings.v1", JSON.stringify({ course: "secret-valley", music: 0.4, sfx: 0.8 }));
    const w = window as unknown as { struck: number };
    w.struck = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: [number?]) {
      // The bells' own buffers: 2.6 s at 24 kHz.
      if (this.buffer && Math.abs(this.buffer.duration - 2.6) < 0.01) w.struck++;
      return start.apply(this, args);
    };
  });
  const { secretValley } = await import("../../src/experiments/white-descent/courses");
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await page.getByRole("button", { name: "滑走をはじめる" }).click();
  await expect(game(page)).toHaveAttribute("data-phase", "skiing", { timeout: 15_000 });
  const to = (z: number) =>
    page.evaluate(
      ({ z, points }) => {
        const api = window.__WHITE_DESCENT__!;
        api.clock("manual");
        let s = api.snapshot();
        for (let i = 0; i < 14000 && s.phase === "skiing" && s.z < z; i++) {
          const t = points.find((p) => p.z > s.z)!;
          const err = Math.atan2(t.x - s.x, Math.max(14, t.z - s.z)) - s.heading;
          api.setInput({ steer: Math.max(-1, Math.min(1, err * 3)), tuck: false, brake: false });
          api.stepTicks(1);
          s = api.snapshot();
        }
        return s;
      },
      { z, points: [...secretValley.gates, ...secretValley.routes!.safe].sort((a, b) => a.z - b.z) },
    );
  for (const sign of secretValley.signs!) {
    await to(sign.z - 30);
    await expect(page.getByText(sign.hint)).toBeVisible();
  }
  let s = await to(secretValley.bells![0].z);
  for (let z = secretValley.bells![0].z; !s.bells!.rung; z += 2) s = await to(z);
  await expect(page.getByText(/♪ 鐘 1 \/ 9/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as { struck: number }).struck)).toBeGreaterThan(0);
});

test("BEAR HOLLOW from the course map: into a bear, into a pit and out, then the fast way for gold", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const { bearHollow } = await import("../../src/experiments/white-descent/courses");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await openGroup(page, "secret");
  const card = page.getByTestId("wd-course-bear-hollow");
  await expect(card).toContainText("仕掛け 10");
  await card.click();
  await expect(game(page)).toHaveAttribute("data-course", "bear-hollow");
  // Down the points, or straight on without any, until a trap or the finish.
  const ride = (points: { x: number; z: number }[], jumps: number[], until: "bear" | "pit" | null) =>
    page.evaluate(
      ({ points, jumps, until }) => {
        const api = window.__WHITE_DESCENT__!;
        api.clock("manual");
        api.restart();
        let s = api.snapshot(),
          j = 0;
        while (s.phase === "skiing" && s.time < 130 && !(until && s.traps![until])) {
          const t = points.find((p) => p.z > s.z) ?? { x: 0, z: 1110 };
          const err = Math.atan2(t.x - s.x, Math.max(14, t.z - s.z)) - s.heading;
          const jump = s.z >= (jumps[j] ?? Infinity);
          if (jump) j++;
          api.setInput({
            steer: Math.max(-1, Math.min(1, err * 4)),
            tuck: points.length > 0,
            brake: false,
            jump,
          });
          api.stepTicks(1);
          s = api.snapshot();
        }
        api.setInput({ steer: 0, tuck: false, brake: false });
        return { falls: s.falls, z: s.z };
      },
      { points, jumps, until },
    );
  expect((await ride([], [], "bear")).falls).toBe(0);
  await expect(page.getByText("クマと接触 · 減速")).toBeVisible();
  const pit = await ride([], [], "pit");
  await expect(page.getByText("落とし穴 · 復帰中")).toBeVisible();
  const out = await page.evaluate(() => {
    const api = window.__WHITE_DESCENT__!;
    api.stepTicks(120);
    return api.snapshot();
  });
  expect(out.traps!.pit).toBe(false);
  expect(out.falls).toBe(1);
  expect(out.z).toBeGreaterThan(pit.z);
  const line = [...bearHollow.gates, ...bearHollow.routes!.fast].sort((a, b) => a.z - b.z);
  expect((await ride(line, bearHollow.routes!.jumps, null)).falls).toBe(0);
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  await expect(page.getByTestId("wd-result-gates")).toContainText("4/4");
  await expect(page.locator("[data-medal]")).toHaveAttribute("data-medal", "gold");
  expect(errors).toEqual([]);
});

test("BEAR HOLLOW: into a mother bear or a cub between the jumps, the skier stays up", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await openGroup(page, "secret");
  const card = page.getByTestId("wd-course-bear-hollow");
  await expect(card).toContainText("親子グマ");
  await card.click();
  await expect(game(page)).toHaveAttribute("data-course", "bear-hollow");
  // Round everything on the left, then at a crawl over the middle of the
  // first family's figure of eight, until one of the three is in the way.
  const met = await page.evaluate(() => {
    const api = window.__WHITE_DESCENT__!;
    api.clock("manual");
    api.restart();
    let s = api.snapshot();
    while (s.phase === "skiing" && s.time < 140 && !s.traps!.bear && s.z < 850) {
      const x = s.z < 700 ? -40 : s.z < 797 ? -23 : -11,
        err = Math.atan2(x - s.x, 14) - s.heading;
      api.setInput({ steer: Math.max(-1, Math.min(1, err * 4)), tuck: false, brake: s.z > 780 && s.speed > (s.z > 824 ? 1 : 7) });
      api.stepTicks(1);
      s = api.snapshot();
    }
    api.setInput({ steer: 0, tuck: false, brake: false });
    return { bear: s.traps!.bear, z: s.z, falls: s.falls };
  });
  expect(met).toMatchObject({ bear: true, falls: 0 });
  expect(met.z).toBeGreaterThan(800);
  await expect(page.getByText("クマと接触 · 減速")).toBeVisible();
  expect(errors).toEqual([]);
});

test("conditions by touch: 降雪・夕暮れ・ナイター keep their own best through retry and reload (#153)", async ({
  browser,
}, info) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    baseURL: info.project.use.baseURL,
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  const open = page.getByTestId("wd-course-open"),
    north = page.getByTestId("wd-course-north-ridge");
  const finish = () =>
    page.evaluate(() => {
      const api = window.__WHITE_DESCENT__!;
      api.clock("manual");
      api.restart();
      api.setInput({ steer: 0, tuck: true, brake: false });
      for (let i = 0; i < 200 && api.snapshot().phase === "skiing"; i++)
        api.stepTicks(120);
      api.setInput({ steer: 0, tuck: false, brake: false });
      return api.snapshot().time;
    });
  await expect(game(page)).toHaveAttribute("data-weather", "clear");
  const times: Record<string, number> = { clear: await finish() };
  await pressCard(page.getByRole("button", { name: "タイトルへ" }), "tap");
  for (const [w, label] of [
    ["snowfall", "降雪"],
    ["dusk", "夕暮れ"],
    ["night", "ナイター"],
  ]) {
    await open.tap();
    await openConditions(page);
    const choice = page.getByTestId(`wd-weather-${w}`);
    expect((await choice.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await choice.tap();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
    // The map shows the record of the chosen condition.
    await expect(north).toContainText("記録なし");
    // Closing keeps the condition.
    await page.getByRole("button", { name: "閉じる" }).tap();
    await expect(game(page)).toHaveAttribute("data-weather", w);
    await expect(game(page)).toHaveAttribute("data-course", "north-ridge");
    await expect(open).toContainText(label);
    await expect(page.getByTestId("wd-best")).toHaveCount(0);
    await expect(game(page).locator("canvas")).toHaveCount(1);
    times[w] = await finish();
    await expect(page.getByTestId("wd-result")).toBeVisible();
    await expect(page.locator(".wd-card")).toContainText(`${label}の`);
    // A retry keeps the condition and runs the same.
    expect(await finish()).toBe(times[w]);
    await expect(game(page)).toHaveAttribute("data-weather", w);
    await pressCard(page.getByRole("button", { name: "タイトルへ" }), "tap");
    await expect(page.getByTestId("wd-best")).toContainText(
      (times[w] + 39).toFixed(2),
    );
  }
  // Same light snow at dusk as in clear weather; the others differ.
  expect(times.dusk).toBe(times.clear);
  expect(times.snowfall).toBeGreaterThan(times.clear);
  expect(times.night).not.toBe(times.clear);
  // The condition survives a reload, the background choice waits for clear.
  await page.reload();
  await enter(page);
  await expect(game(page)).toHaveAttribute("data-weather", "night");
  await page.getByText("滑走設定", { exact: true }).first().tap();
  await expect(page.getByLabel("空", { exact: true })).toBeDisabled();
  await open.tap();
  await openConditions(page);
  await page.getByTestId("wd-weather-clear").tap();
  await expect(north).toContainText(`${(times.clear + 39).toFixed(2)} 秒`);
  await north.tap();
  await expect(game(page)).toHaveAttribute("data-weather", "clear");
  await expect(page.getByLabel("空", { exact: true })).toBeEnabled();
  expect(errors).toEqual([]);
  await context.close();
});

test("AI skiers and the ghost by touch: picked, raced, ranked, kept over a reload (#153)", async ({
  browser,
}, info) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    baseURL: info.project.use.baseURL,
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  const open = page.getByTestId("wd-rivals-open"),
    others = () => page.evaluate(() => window.__WHITE_DESCENT__!.others()),
    calls = () => page.evaluate(() => window.__WHITE_DESCENT__!.perf().drawCalls);
  // Alone by default, with nothing extra drawn.
  await expect(open).toContainText("なし");
  expect(await others()).toEqual([]);
  await expect.poll(calls).toBeGreaterThan(20);
  const alone = await calls();
  await open.tap();
  for (const id of ["falcon", "fox", "swan", "ghost"]) {
    const b = page.getByTestId(`wd-rival-${id}`);
    expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await b.tap();
    await expect(b).toHaveAttribute("aria-pressed", "true");
  }
  await expect(page.getByTestId("wd-rival-falcon")).toContainText("秒");
  await expect(page.getByTestId("wd-rival-ghost")).toContainText("次に自己ベスト");
  await page.getByRole("button", { name: "決定" }).tap();
  await expect(open).toContainText("AI 3人＋ゴースト");
  await expect.poll(async () => (await others()).map((o) => o.id)).toEqual(["falcon", "fox", "swan"]);
  // Everyone together costs a handful of draw calls.
  await expect.poll(calls).toBeGreaterThan(alone);
  expect((await calls()) - alone).toBeLessThanOrEqual(8);
  const go = (ticks: number) =>
    page.evaluate((ticks) => {
      const api = window.__WHITE_DESCENT__!;
      api.clock("manual");
      api.restart();
      api.setInput({ steer: 0, tuck: true, brake: false });
      for (let i = 0; i < ticks && api.snapshot().phase === "skiing"; i += 120)
        api.stepTicks(120);
      return { time: api.snapshot().time, others: api.others() };
    }, ticks);
  const midway = await go(3600);
  for (const o of midway.others) expect(o.z).toBeGreaterThan(300);
  await expect(page.getByTestId("wd-place")).toContainText("/4 位");
  const first = await go(24000);
  // Straight down misses all 13 gates: last, behind three clean runs.
  const ranking = page.getByTestId("wd-ranking").locator("li");
  await expect(ranking).toHaveCount(4);
  await expect(ranking.nth(0)).toContainText("Falcon");
  await expect(ranking.nth(3)).toContainText("あなた");
  await expect(page.getByTestId("wd-place")).toHaveCount(0);
  // That best run is the ghost of the next one, stride for stride.
  const again = await go(3600);
  expect(again.others.slice(0, 3)).toEqual(midway.others);
  const ghost = again.others[3];
  expect(ghost.id).toBe("ghost");
  const me = await snap(page);
  expect(Math.hypot(ghost.x - me.x, ghost.z - me.z)).toBeLessThan(0.1);
  // Alone in the lesson; the company and the ghost survive a reload.
  await page.reload();
  await enter(page);
  await expect(open).toContainText("AI 3人＋ゴースト");
  await expect.poll(async () => (await others()).length).toBe(4);
  await open.tap();
  await expect(page.getByTestId("wd-rival-ghost")).toContainText(
    `${(first.time + 39).toFixed(2)} 秒`,
  );
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("wd-rivals")).toHaveCount(0);
  await page.getByTestId("wd-mode-lesson").tap();
  await expect.poll(async () => (await others()).length).toBe(0);
  await page.getByTestId("wd-mode-free").tap();
  await expect.poll(async () => (await others()).length).toBe(4);
  // With real time running, the countdown holds everyone on the line.
  await pressCard(page.getByRole("button", { name: "フリーライドへ" }), "tap");
  await expect(page.getByTestId("wd-countdown")).toBeVisible();
  expect((await others()).every((o) => o.z <= 0.3)).toBe(true);
  await expect.poll(async () => Math.min(...(await others()).map((o) => o.z)), { timeout: 15000 }).toBeGreaterThan(3);
  expect(errors).toEqual([]);
  await context.close();
});

test("Free Ride by touch: a trick is scored, a place is found, both are kept (#153)", async ({
  browser,
}, info) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    baseURL: info.project.use.baseURL,
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await page.getByTestId("wd-mode-free").tap();
  await expect(page.getByTestId("wd-mode-free")).toContainText("技と探索");
  // Down to z holding a line, optionally with one 360 at the start of it.
  const ride = (z: number, x: number, trick = false) =>
    page.evaluate(
      ([z, x, trick]) => {
        const api = window.__WHITE_DESCENT__!;
        const none = { steer: 0, tuck: false, brake: false };
        for (let i = 0; i < 4000 && api.snapshot().z < z && api.snapshot().phase === "skiing"; i++) {
          const s = api.snapshot();
          const steer = Math.max(-1, Math.min(1, (x - s.x) * 0.06 - s.heading));
          api.setInput({ ...none, steer });
          api.stepTicks(6);
        }
        if (!trick) return;
        api.setInput({ ...none, jump: true });
        api.stepTicks(1);
        api.setInput(none);
        api.stepTicks(10);
        api.setInput({ ...none, steer: 1 });
        api.stepTicks(30);
        api.setInput(none);
        api.stepTicks(90);
      },
      [z, x, trick] as const,
    );
  await page.evaluate(() => {
    window.__WHITE_DESCENT__!.clock("manual");
    window.__WHITE_DESCENT__!.restart();
  });
  await ride(130, 0, true);
  await expect(page.getByTestId("wd-trick")).toContainText("360 +");
  await expect(page.getByTestId("wd-mode")).not.toHaveText("0 点");
  await ride(280, 0);
  await expect(page.getByTestId("wd-near")).toContainText("？");
  await ride(405, 57);
  await expect(page.getByTestId("wd-sight")).toContainText("天狗の展望台");
  await ride(5000, 0);
  await expect(page.getByTestId("wd-result-found")).toHaveText("1/3");
  await expect(page.getByText("最高得点を更新")).toBeVisible();
  const best = await page.getByTestId("wd-best-tricks").innerText();
  expect(await page.getByTestId("wd-result-tricks").innerText()).toBe(best);
  // Kept over a reload: on the map, and by name on the way down.
  await page.reload();
  await enter(page);
  await expect(page.getByTestId("wd-mode-free")).toHaveAttribute("aria-pressed", "true");
  await page.locator(".wd-picks button").first().tap();
  await expect(page.getByText("発見 1/3")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    window.__WHITE_DESCENT__!.clock("manual");
    window.__WHITE_DESCENT__!.restart();
  });
  await ride(280, 0);
  await expect(page.getByTestId("wd-near")).toContainText("天狗の展望台");
  await ride(5000, 0);
  await expect(page.getByTestId("wd-best-tricks")).toHaveText(best);
  // Back in a race, no score and no signs.
  await pressCard(page.getByRole("button", { name: "タイトルへ" }), "tap");
  await page.getByTestId("wd-mode-race").tap();
  await page.evaluate(() => window.__WHITE_DESCENT__!.restart());
  await ride(300, 0, true);
  await expect(game(page)).toHaveAttribute("data-mode", "race");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await expect(page.getByTestId("wd-mode")).toHaveCount(0);
  await expect(page.getByTestId("wd-trick")).toHaveCount(0);
  await expect(page.getByTestId("wd-near")).toHaveCount(0);
  expect(errors).toEqual([]);
  await context.close();
});

test("the ride's maps: gates and position on the small one, the whole course on the pause card", async ({
  browser,
}, info) => {
  test.setTimeout(120_000);
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [568, 320],
    [820, 1106],
    [1180, 746],
    [1280, 720],
  ]) {
    const at = `${width}x${height}`;
    const context = await browser.newContext({
      baseURL: info.project.use.baseURL,
      viewport: { width, height },
      hasTouch: width < 1200,
      isMobile: width < 1200,
    });
    // With company the figures take the most room.
    await context.addInitScript(() => {
      const key = "white-descent.settings.v1";
      localStorage[key] ??= JSON.stringify({ rivals: ["falcon", "fox", "swan"] });
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("./?wdSeed=147#/experiments/white-descent");
    await enter(page);
    await expect(game(page).locator("canvas")).toHaveCount(1);
    const map = page.getByTestId("wd-minimap");
    await expect(map).toHaveCount(0);
    // Steer for the gates; the third one is left out on purpose.
    const ride = (to: number, fresh = false) =>
      page.evaluate(
        async ({ to, fresh, gates }) => {
          const api = window.__WHITE_DESCENT__!;
          api.clock("manual");
          if (fresh) api.restart();
          for (let i = 0; i < 9000 && api.snapshot().z < to; i++) {
            const s = api.snapshot();
            const g = gates.find((g) => g.z > s.z) ?? { x: 0, z: 1800 };
            const x = g === gates[2] ? g.x - 25 : g.x;
            const err = Math.atan2(x - s.x, Math.max(10, g.z - s.z)) - s.heading;
            api.setInput({ steer: Math.max(-1, Math.min(1, err * 4)), tuck: false, brake: s.speed > 17 });
            api.stepTicks(1);
          }
          api.setInput({ steer: 0, tuck: false, brake: false });
        },
        { to, fresh, gates: gates.map(({ x, z }) => ({ x, z })) },
      );
    const states = (inside: string) =>
      page.locator(`${inside} .wd-rm-gate`).evaluateAll((l) => l.map((g) => g.getAttribute("data-state")));
    const small = "[data-testid=wd-minimap]";
    await ride(gates[1].z + 5, true);
    await expect(map).toBeVisible();
    await expect(map.locator(".wd-rm-other")).toHaveCount(3);
    await expect.poll(() => states(small)).toEqual(
      gates.map((_, i) => (i < 2 ? "passed" : i === 2 ? "next" : "later")),
    );
    // The ground has moved on under the skier's mark, which turns with them.
    await expect
      .poll(async () => Number((await map.locator("g").first().getAttribute("transform"))!.match(/ ([\d.]+)\)/)![1]))
      .toBeCloseTo((await snap(page)).z, 0);
    await expect
      .poll(async () => Number((await map.locator(".wd-rm-me").getAttribute("transform"))!.match(/\((-?[\d.]+)/)![1]))
      .toBeCloseTo((await snap(page)).x, 0);
    // It covers no control, figure or note.
    const box = (await map.boundingBox())!;
    expect(box.x, at).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, at).toBeLessThanOrEqual(width);
    expect(box.height, at).toBeGreaterThan(65);
    for (const other of [".wd-hud", ".wd-header", ".wd-cross", ".wd-jump", ".wd-feel"]) {
      const b = await page.locator(other).first().boundingBox();
      if (!b) continue;
      const apart =
        b.x >= box.x + box.width || b.x + b.width <= box.x || b.y >= box.y + box.height || b.y + b.height <= box.y;
      expect(apart, `${at} map over ${other}`).toBe(true);
    }
    // On phones it stands beside the figures, no lower than they are, and
    // they still have room for the longest ones.
    const figures = await page.evaluate(() => {
      const hud = document.querySelector<HTMLElement>(".wd-hud")!;
      const put = (id: string, text: string) => {
        document.querySelector(`[data-testid=${id}]`)!.firstChild!.nodeValue = text;
      };
      const kept = ["wd-speed", "wd-remaining", "wd-gates"].map(
        (id) => [id, document.querySelector(`[data-testid=${id}]`)!.firstChild!.nodeValue!] as const,
      );
      put("wd-speed", "138");
      put("wd-remaining", "2200");
      put("wd-gates", "12");
      const h = hud.getBoundingClientRect();
      const text = [...hud.querySelectorAll("strong, span, b")].map((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return { name: el.textContent, r: range.getBoundingClientRect() };
      }).filter(({ r }) => r.width > 0);
      const out = text.filter(({ r }) => r.left < h.left || r.right > h.right || r.bottom > h.bottom).map((t) => t.name);
      const crossed = text.flatMap((a, i) =>
        text
          .slice(i + 1)
          .filter(
            (b) =>
              a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 6 && b.r.top < a.r.bottom - 6,
          )
          .map((b) => `${a.name} × ${b.name}`),
      );
      for (const [id, value] of kept) put(id, value);
      return { bottom: h.bottom, out, crossed };
    });
    expect({ out: figures.out, crossed: figures.crossed }, at).toEqual({ out: [], crossed: [] });
    const pad = await page.locator(".wd-cross").boundingBox();
    const hud = (await page.locator(".wd-hud").boundingBox())!;
    if (pad) expect(hud.y + hud.height <= pad.y || hud.x >= pad.x + pad.width, `${at} figures over the pad`).toBe(true);
    if (width <= 600 || height <= 500) expect(box.y + box.height, at).toBeLessThanOrEqual(figures.bottom + 1);
    await ride(gates[2].z + 5);
    await expect.poll(async () => (await states(small)).slice(0, 4)).toEqual(["passed", "passed", "missed", "next"]);
    // Paused: the whole course instead, with the count.
    await page.getByRole("button", { name: "一時停止", exact: true }).click();
    await expect(map).toHaveCount(0);
    const whole = page.getByTestId("wd-overview");
    await expect(whole).toBeVisible();
    await expect(whole).toContainText("通過 2");
    await expect(whole).toContainText("不通過 1");
    await expect(whole).toContainText(`残り ${gates.length - 3}`);
    // In 3D, with everybody's pin on it, and the flat one a tap away.
    const solid = whole.locator(".wd-solid-canvas canvas");
    await expect(solid).toHaveAttribute("data-yaw", /./);
    const frame = (await page.locator(".wd-solid-view").boundingBox())!;
    const pins = await page.locator(".wd-pin").evaluateAll((els) =>
      els.map((el) => ({ id: el.getAttribute("data-id"), box: el.getBoundingClientRect().toJSON() as DOMRect })),
    );
    expect(pins.map((p) => p.id), at).toEqual(["you", "falcon", "fox", "swan"]);
    for (const { id, box: b } of pins)
      expect(
        b.left >= frame.x - 1 && b.right <= frame.x + frame.width + 1 && b.top >= frame.y - 1 && b.bottom <= frame.y + frame.height + 1,
        `${at} pin ${id} on the map`,
      ).toBe(true);
    for (const name of ["滑走を再開", "リトライ", "タイトルへ"])
      await expect(page.getByRole("button", { name, exact: true }), `${at} ${name}`).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath(`overview-${at}.png`) });
    // Switched off, and remembered.
    if (width === 1280) {
      await page.getByLabel("滑走中の地図").uncheck();
      await pressCard(page.getByRole("button", { name: "滑走を再開" }));
      await expect(game(page)).toHaveAttribute("data-phase", "skiing");
      await expect(map).toHaveCount(0);
      await page.reload();
      await enter(page);
      await expect(page.getByLabel("滑走中の地図")).not.toBeChecked();
    }
    expect(errors).toEqual([]);
    await context.close();
  }
});

test("the header's snow note covers neither the title, the course's name nor the buttons", async ({
  browser,
}, info) => {
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, hasTouch: true });
  // The longest name with a condition beside it.
  await context.addInitScript(() => {
    localStorage["white-descent.settings.v1"] = JSON.stringify({ course: "alpine-express", weather: "night" });
  });
  const page = await context.newPage();
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await expect(game(page).locator("canvas")).toHaveCount(1);
  for (const [width, height] of [
    [610, 900],
    [701, 1000],
    [744, 1133],
    [820, 1106],
    [1024, 1366],
    [1081, 810],
    [1180, 746],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height });
    // The resize pauses a run; let it arrive before the next one starts.
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
    await afterFrames(page, 5);
    await page.evaluate(() => {
      window.__WHITE_DESCENT__!.clock("manual");
      window.__WHITE_DESCENT__!.restart();
    });
    await expect(page.locator(".wd-feel")).toBeVisible();
    // Measured with its longest text, for both ends of the note.
    const covered = await page.evaluate(() => {
      const note = document.querySelector(".wd-feel span")!.firstChild as Text;
      const before = note.data;
      note.data = "転倒 · 自動復帰中";
      const a = document.querySelector(".wd-feel")!.getBoundingClientRect();
      const hit = [...document.querySelectorAll(".wd-brand, .wd-location, .wd-header button")]
        .filter((el) => {
          const b = el.getBoundingClientRect();
          return b.width > 0 && b.left < a.right && b.right > a.left;
        })
        .map((el) => el.className || el.textContent);
      note.data = before;
      return hit;
    });
    expect(covered, `${width}x${height}`).toEqual([]);
    await expect(page.locator(".wd-footer")).toContainText("ALPINE EXPRESS");
  }
  // Paused, here by the resize, there is no note and the name is back.
  await page.setViewportSize({ width: 820, height: 1106 });
  await expect(game(page)).toHaveAttribute("data-phase", "paused");
  await expect(page.locator(".wd-location")).toBeVisible();
  await context.close();
});

test("the pause card's 3D map turns, gives way to the flat one, and hands its canvas back", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage["white-descent.settings.v1"] ??= JSON.stringify({ rivals: ["fox"], mode: "free" });
  });
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  const canvases = game(page).locator("canvas");
  await expect(canvases).toHaveCount(1);
  const pauseAt = async (seconds: number) => {
    await page.evaluate((s) => {
      const api = window.__WHITE_DESCENT__!;
      api.clock("manual");
      api.restart();
      api.step(s);
    }, seconds);
    await page.getByRole("button", { name: "一時停止", exact: true }).click();
  };
  await pauseAt(12);
  const view = page.locator(".wd-solid-view"),
    solid = view.locator("canvas");
  await expect(solid).toHaveAttribute("data-yaw", /./);
  await expect(view).toHaveAttribute("aria-label", /あなた \d+ m、Fox \d+ m/);
  await expect(page.locator(".wd-pin-sight")).toHaveCount(3);
  const yaw = async () => Number(await solid.getAttribute("data-yaw"));
  // By drag and by key; the run stays as it is.
  const before = await yaw(),
    run = await snap(page);
  const box = (await view.boundingBox())!;
  await page.mouse.move(box.x + 200, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 100, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect.poll(yaw).toBeCloseTo(before + 0.9, 1);
  await view.press("ArrowLeft");
  await expect.poll(yaw).toBeCloseTo(before + 0.74, 1);
  expect(await snap(page)).toEqual(run);
  // The flat map, remembered; its canvas is gone with it, and after a resume.
  await page.getByRole("button", { name: "平面で見る" }).click();
  await expect(canvases).toHaveCount(1);
  await expect(page.getByTestId("wd-overview").locator(".wd-rm-me")).toBeVisible();
  await page.reload();
  await enter(page);
  await expect(canvases).toHaveCount(1);
  await pauseAt(5);
  await page.getByRole("button", { name: "3Dで見る" }).click();
  await expect(canvases).toHaveCount(2);
  await pressCard(page.getByRole("button", { name: "滑走を再開" }));
  await expect(canvases).toHaveCount(1);
  // No WebGL left for it: the flat map stands in.
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.getByRole("button", { name: "一時停止", exact: true }).click();
  await expect(page.getByTestId("wd-overview").locator(".wd-rm-me")).toBeVisible();
  await expect(canvases).toHaveCount(1);
});

test("the analysis of a finished race: speeds first, then against the best, on every size (#154)", async ({
  browser,
}, info) => {
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [820, 1106],
    [1280, 720],
  ]) {
    const at = `${width}x${height}`;
    const context = await browser.newContext({
      baseURL: info.project.use.baseURL,
      viewport: { width, height },
      hasTouch: true,
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("./?wdSeed=147#/experiments/white-descent");
    await enter(page);
    await expect(game(page).locator("canvas")).toHaveCount(1);
    // Weaving down; the second run brakes between the gates 3 and 4.
    const race = (slow: boolean) =>
      page.evaluate(
        ({ slow, from }) => {
          const api = window.__WHITE_DESCENT__!;
          api.clock("manual");
          api.restart();
          for (let i = 0; i < 12000 && api.snapshot().phase === "skiing"; i++) {
            const s = api.snapshot();
            const x = 14 * Math.sin((s.z / 130) * Math.PI);
            const err = Math.atan2(x - s.x, 25) - s.heading;
            api.setInput({
              steer: Math.max(-1, Math.min(1, err * 3)),
              tuck: true,
              brake: slow && s.z > from && s.z < from + 30,
            });
            api.stepTicks(2);
          }
          api.setInput({ steer: 0, tuck: false, brake: false });
          return api.snapshot().time;
        },
        { slow, from: gates[2].z + 30 },
      );
    const first = await race(false);
    const open = page.getByRole("button", { name: "滑りを分析" });
    const dialog = page.getByTestId("wd-analysis");
    for (const name of ["リトライ", "滑りを分析", "タイトルへ"])
      await expect(page.getByRole("button", { name }), `${at} ${name}`).toBeInViewport({ ratio: 1 });
    await open.click();
    // Nothing to compare the first run with.
    await expect(dialog.getByRole("button", { name: "ベストとの差" })).toHaveCount(0);
    await expect(page.getByTestId("wd-an-note")).toContainText("一番速い区間");
    // The snow is told on the first run too, on the map, in the key and below.
    await dialog.getByRole("button", { name: "雪の種類" }).click();
    await expect(page.getByTestId("wd-an-note")).toContainText("一番長く滑った雪は 圧雪");
    for (const under of ["packed", "ice"])
      await expect(page.locator(`.wd-an-map .wd-an-run[data-under="${under}"]`).first()).toBeAttached();
    await expect(page.getByTestId("wd-an-key")).toContainText(/圧雪 \d+%.*氷雪 \d+%/);
    await expect(page.getByTestId("wd-an-snow").getByRole("row", { name: /^氷雪 \d+ m/ })).toBeVisible();
    // Half way down a stretch of ice (z 290 to 370 of every 600 m).
    await page.getByRole("slider", { name: "コース上の位置" }).fill("330");
    await expect(page.getByTestId("wd-an-read")).toContainText(/330 m\d+ km\/h氷雪/);
    expect(
      await page.locator(".wd-an").evaluate((el) => el.scrollWidth - el.clientWidth),
      at,
    ).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath(`analysis-snow-${at}.png`) });
    // The game's retry key rests while it is open, Escape closes it.
    await page.keyboard.press("r");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(game(page)).toHaveAttribute("data-phase", "finished");
    await expect(open).toBeFocused();

    const second = await race(true);
    expect(second).toBeGreaterThan(first + 0.5);
    await expect(page.getByTestId("wd-result")).toContainText(`滑走 ${second.toFixed(2)} 秒`);
    await open.click();
    await expect(page.getByTestId("wd-an-note")).toContainText("ゲート 3→4 で一番遅れました");
    await expect(page.getByTestId("wd-an-note")).toContainText(
      `ゴールでは +${(second - first).toFixed(1)} 秒`,
    );
    const runs = page.locator(".wd-an-map .wd-an-run");
    await expect(runs).toHaveCount(gates.length + 1);
    await expect(runs.nth(3)).toHaveAttribute("data-verdict", "lost");
    await expect(runs.nth(0)).toHaveAttribute("data-verdict", "even");
    // A touch on the map, the arrow keys and the list all read a place off.
    const read = page.getByTestId("wd-an-read");
    const map = (await page.getByTestId("wd-an-map").boundingBox())!;
    await page.touchscreen.tap(map.x + map.width / 2, map.y + map.height / 2);
    await expect(read).toContainText("900 m");
    await page.getByRole("slider", { name: "コース上の位置" }).press("ArrowRight");
    await expect(read).toContainText("910 m");
    await page.locator(".wd-an-list button").first().click();
    await expect(read).toContainText(`${Math.round((gates[2].z + gates[3].z) / 2)} m`);
    // The map it is marked on is there to see.
    await expect(page.getByTestId("wd-an-map")).toBeInViewport({ ratio: 0.9 });
    await page.screenshot({ path: info.outputPath(`analysis-${at}.png`) });
    await dialog.getByRole("button", { name: "速さ", exact: true }).click();
    await expect(page.getByTestId("wd-an-note")).toContainText("一番速い区間");
    await page.getByText("すべての区間").click();
    await expect(dialog.locator("tbody tr")).toHaveCount(gates.length + 1);
    // Nothing runs out of the card sideways.
    expect(
      await page.locator(".wd-an").evaluate((el) => el.scrollWidth - el.clientWidth),
      at,
    ).toBeLessThanOrEqual(0);
    await dialog.getByRole("button", { name: "閉じる" }).click();
    await expect(dialog).toHaveCount(0);
    expect(errors).toEqual([]);
    await context.close();
  }
});
// #154, first stage. Skis a whole run on the manual clock; what is saved and
// played afterwards goes through the page.
const skiThrough = (page: Page) =>
  page.evaluate(() => {
    const api = window.__WHITE_DESCENT__!;
    api.clock("manual");
    api.restart();
    api.setInput({ steer: 0, tuck: true, brake: false });
    for (let i = 0; i < 200 && api.snapshot().phase === "skiing"; i++)
      api.stepTicks(120);
    return api.snapshot().time;
  });
const replaysButton = (page: Page) =>
  page.getByRole("button", { name: "リプレイ", exact: true });
test("replay by touch: saved at the finish, kept over a reload, played, sought, deleted (#154)", async ({
  browser,
}, info) => {
  for (const [width, height] of [
    [390, 844],
    [844, 390],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
      baseURL: info.project.use.baseURL,
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto("./#/experiments/white-descent");
    await enter(page);
    await expect(game(page).locator("canvas")).toBeVisible();
    await replaysButton(page).tap();
    await expect(page.getByTestId("wd-replays-empty")).toBeVisible();
    await page.getByRole("button", { name: "閉じる" }).tap();
    const time = await skiThrough(page);
    await expect(game(page)).toHaveAttribute("data-phase", "finished");
    await replaysButton(page).tap();
    const items = page.getByTestId("wd-replay-item");
    await expect(items).toHaveCount(1);
    await page.reload();
    await enter(page);
    await replaysButton(page).tap();
    await expect(items).toHaveCount(1);
    await page.getByRole("button", { name: /を再生$/ }).tap();
    const replay = page.getByTestId("wd-replay"),
      clock = page.getByTestId("wd-replay-time"),
      at = async () => Number.parseFloat((await clock.textContent())!);
    await expect(replay.locator("canvas")).toBeVisible();
    // Only one mountain is drawn.
    await expect(page.locator("canvas")).toHaveCount(1);
    await expect(clock).toContainText(`/ ${time.toFixed(1)} 秒`);
    await expect.poll(at).toBeGreaterThan(0.5);
    const small = (await targets(page)).filter(
      (t) => t.w < 44 || t.h < 44 || !t.inside,
    );
    expect(small).toEqual([]);
    await page.getByRole("button", { name: "停止" }).tap();
    await expect(replay).toHaveAttribute("data-playing", "false");
    const bar = (await page.getByLabel("再生位置").boundingBox())!;
    await page.touchscreen.tap(bar.x + bar.width / 2, bar.y + bar.height / 2);
    await expect.poll(at).toBeGreaterThan(time * 0.45);
    const still = await at();
    expect(still).toBeLessThan(time * 0.55);
    for (const view of ["action", "first", "drone", "left", "right", "chase"]) {
      await page.getByLabel("視点").selectOption(view);
      await expect(replay.locator("canvas")).toHaveAttribute("data-camera", view);
    }
    // A finger takes the view round from where it was; the run stays put.
    const canvas = replay.locator("canvas"),
      orbit = async () => (await canvas.getAttribute("data-orbit"))!.split(" ").map(Number);
    await expect(page.getByText("ドラッグで視点を360度回せます")).toHaveCount(1);
    const before = await orbit();
    const cdp = await context.newCDPSession(page);
    const touch = (type: string, ...points: number[][]) =>
      cdp.send("Input.dispatchTouchEvent", {
        type: type as "touchStart",
        touchPoints: points.map(([x, y], id) => ({ x, y, id })),
      });
    const [cx, cy] = [width / 2, height * 0.4];
    await touch("touchStart", [cx - 50, cy]);
    for (let x = -40; x <= 50; x += 10) await touch("touchMove", [cx + x, cy]);
    await touch("touchEnd");
    await expect(canvas).toHaveAttribute("data-camera", "free");
    await expect(page.getByLabel("視点")).toHaveValue("free");
    await expect.poll(async () => (await orbit())[0] - before[0]).toBeCloseTo(0.8, 1);
    // Two fingers apart: closer.
    const far = (await orbit())[2];
    await touch("touchStart", [cx - 30, cy], [cx + 30, cy]);
    for (let d = 35; d <= 60; d += 5) await touch("touchMove", [cx - d, cy], [cx + d, cy]);
    await touch("touchEnd");
    await expect.poll(async () => (await orbit())[2] / far).toBeCloseTo(0.5, 1);
    expect(await at()).toBe(still);
    await page.getByLabel("再生速度").selectOption("2");
    await page.getByRole("button", { name: "再生", exact: true }).tap();
    await expect.poll(at).toBeGreaterThan(still + 1);
    await page.screenshot({
      path: `${artifactRoot}/replay-${width}x${height}.png`,
    });
    await page.getByRole("button", { name: "閉じる" }).tap();
    // Back on the list it came from; deleting asks once more.
    await expect(items).toHaveCount(1);
    await page.getByRole("button", { name: /を削除$/ }).tap();
    await expect(items).toHaveCount(1);
    await page.getByRole("button", { name: /を本当に削除$/ }).tap();
    await expect(page.getByTestId("wd-replays-empty")).toBeVisible();
    expect(errors).toEqual([]);
    await context.close();
  }
});
test("replay by keyboard, and to the end; the list keeps the game's keys out (#154)", async ({
  page,
}) => {
  await page.goto("./#/experiments/white-descent");
  await enter(page);
  await expect(game(page).locator("canvas")).toBeVisible();
  const time = await skiThrough(page);
  await replaysButton(page).click();
  await expect(page.getByTestId("wd-replay-item")).toHaveCount(1);
  await page.keyboard.press("r");
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  await page.getByRole("button", { name: /を再生$/ }).click();
  const replay = page.getByTestId("wd-replay"),
    at = async () =>
      Number.parseFloat((await page.getByTestId("wd-replay-time").textContent())!);
  await page.keyboard.press("Space");
  await expect(replay).toHaveAttribute("data-playing", "false");
  const from = await at();
  await page.keyboard.press("ArrowRight");
  await expect.poll(at).toBeCloseTo(from + 5, 0);
  await page.keyboard.press("ArrowLeft");
  await expect.poll(at).toBeCloseTo(from, 0);
  // Round the skier with the mouse, the wheel and the keys (#154).
  const canvas = replay.locator("canvas"),
    orbit = async () => (await canvas.getAttribute("data-orbit"))!.split(" ").map(Number);
  await page.getByLabel("視点").selectOption("left");
  await expect(canvas).toHaveAttribute("data-camera", "left");
  await expect.poll(async () => (await orbit())[0]).toBeCloseTo(1.5 * Math.PI, 1);
  const box = (await canvas.boundingBox())!,
    [cx, cy] = [box.x + box.width / 2, box.y + box.height * 0.4];
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 100, cy + 50, { steps: 5 });
  await page.mouse.up();
  await page.mouse.move(cx + 100, cy);
  await expect(canvas).toHaveAttribute("data-camera", "free");
  await expect.poll(async () => (await orbit())[0]).toBeCloseTo(1.5 * Math.PI - 0.8, 1);
  const [, up, away] = await orbit();
  await page.mouse.wheel(0, -60);
  await expect.poll(async () => (await orbit())[2]).toBeLessThan(away * 0.9);
  await page.getByRole("button", { name: "再生", exact: true }).focus();
  await page.keyboard.press("w");
  await expect.poll(async () => (await orbit())[1]).toBeGreaterThan(up + 0.05);
  await page.keyboard.press("d");
  await expect.poll(async () => (await orbit())[0]).toBeCloseTo(1.5 * Math.PI - 0.92, 1);
  expect(await at()).toBeCloseTo(from, 0);
  await page.getByLabel("再生位置").fill((time - 1).toFixed(1));
  await page.keyboard.press("ArrowRight");
  await expect.poll(at).toBeCloseTo(time, 0);
  await expect(replay).toHaveAttribute("data-playing", "false");
  // Playing on from the end starts over.
  await page.getByRole("button", { name: "再生", exact: true }).click();
  await expect.poll(at).toBeLessThan(5);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("wd-replays")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(game(page)).toHaveAttribute("data-phase", "ready");
  await expect(page.getByTestId("wd-best")).toBeVisible();
});
test("a replay made into a video: the speed, part and shape asked for, the right way round, saved as a file (#154)", async ({
  browser,
}, info) => {
  // The film's own proportions, so its pictures compare with the screen.
  const context = await browser.newContext({
    viewport: { width: 360, height: 640 },
    hasTouch: true,
    isMobile: true,
    baseURL: info.project.use.baseURL,
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("./#/experiments/white-descent");
  await enter(page);
  await expect(game(page).locator("canvas")).toBeVisible();
  await skiThrough(page);
  await replaysButton(page).tap();
  await page.getByRole("button", { name: /を再生$/ }).tap();
  const replay = page.getByTestId("wd-replay"),
    film = page.getByTestId("wd-film");
  await expect(replay.locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "停止" }).tap();
  // From the side the two ways round differ most.
  await page.getByLabel("視点").selectOption("left");
  await page.getByLabel("再生位置").fill("20");
  // The view has come to rest: the lens stops within 0.025 degrees of its goal.
  await expect(replay.locator("canvas")).toHaveAttribute("data-fov", /^42\.0[0-2]$/);
  const shot = (await page.screenshot({ type: "png" })).toString("base64");
  const small = (await targets(page)).filter((t) => t.w < 44 || t.h < 44 || !t.inside);
  expect(small).toEqual([]);

  const open = page.getByRole("button", { name: "動画を保存" });
  await page.getByLabel("視点").selectOption("chase");
  await open.tap();
  // The view can be picked here as well.
  const view = page.getByLabel("動画の視点");
  await expect(view).toHaveValue("chase");
  await view.selectOption("left");
  // Only the film's own mountain is ever drawn beside this.
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByLabel("動画の速度").selectOption("0.5");
  await expect(page.getByTestId("wd-film-size")).not.toContainText("できる動画: 5秒");
  await page.getByLabel("範囲").selectOption({ label: "20.0秒から10秒間" });
  await expect(page.getByTestId("wd-film-size")).toContainText("できる動画: 20秒");
  await page.getByRole("button", { name: "動画を作る" }).tap();
  await expect(film).toHaveAttribute("data-stage", "making");
  await expect(page.locator("canvas")).toHaveCount(1);
  // Escape does not throw the work away; its button does.
  await page.keyboard.press("Escape");
  await expect(film).toHaveAttribute("data-stage", "making");
  await page.getByRole("button", { name: "中止" }).tap();
  await expect(film).toHaveAttribute("data-stage", "asking");
  await expect(page.locator("canvas")).toHaveCount(0);

  await page.getByLabel("動画の速度").selectOption("2");
  await expect(page.getByTestId("wd-film-size")).toContainText("できる動画: 5秒");
  await page.getByRole("button", { name: "動画を作る" }).tap();
  await expect(film).toHaveAttribute("data-stage", "made", { timeout: 120_000 });
  await expect(page.locator("canvas")).toHaveCount(0);
  const seen = await film.locator("video").evaluate(async (video: HTMLVideoElement, shot) => {
    video.pause();
    const image = new Image();
    image.src = `data:image/png;base64,${shot}`;
    await image.decode();
    await new Promise((done) => {
      video.onseeked = done;
      video.currentTime = 0.001;
    });
    // The middle of the picture, clear of the head and the bar.
    const [w, h] = [90, 160],
      top = 45,
      rows = 60;
    const read = (source: CanvasImageSource, flip: boolean) => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      if (flip) ctx.setTransform(-1, 0, 0, 1, w, 0);
      ctx.drawImage(source, 0, 0, w, h);
      return ctx.getImageData(0, top, w, rows).data;
    };
    const screen = read(image, false);
    const off = (flip: boolean) => {
      const data = read(video, flip);
      return data.reduce((n, v, i) => n + Math.abs(v - screen[i]), 0) / data.length;
    };
    return {
      width: video.videoWidth,
      height: video.videoHeight,
      seconds: video.duration,
      same: off(false),
      turned: off(true),
    };
  }, shot);
  expect([seen.width, seen.height]).toEqual([720, 1280]);
  expect(seen.seconds).toBeCloseTo(5, 2);
  // Not mirrored.
  expect(seen.same).toBeLessThan(seen.turned * 0.6);
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "端末に保存" }).tap(),
  ]);
  expect(file.suggestedFilename()).toMatch(/^WHITE-DESCENT_NORTH-RIDGE_\d{8}-\d{4}_x2\.mp4$/);
  // Closed, the replay is back where it stood.
  await page.keyboard.press("Escape");
  await expect(film).toHaveCount(0);
  await expect(open).toBeFocused();
  await expect(replay.locator("canvas")).toHaveCount(1);
  await expect(page.getByTestId("wd-replay-time")).toContainText("20.0");
  expect(errors).toEqual([]);
  await context.close();
});
test("without an encoder the page says so, and the replay goes on (#154)", async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, "VideoEncoder");
  });
  await page.goto("./#/experiments/white-descent");
  await enter(page);
  await expect(game(page).locator("canvas")).toBeVisible();
  await skiThrough(page);
  await replaysButton(page).click();
  await page.getByRole("button", { name: /を再生$/ }).click();
  await page.getByRole("button", { name: "動画を保存" }).click();
  await expect(page.getByTestId("wd-film").getByRole("alert")).toContainText("動画を作れません");
  await expect(page.getByRole("button", { name: "動画を作る" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("wd-replay").locator("canvas")).toBeVisible();
});
test("replays: broken records are passed over, 50 are kept, blocked or full storage leaves the game alone (#154)", async ({
  browser,
}, info) => {
  const context = await browser.newContext({ baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./#/experiments/white-descent");
  await enter(page);
  await expect(game(page).locator("canvas")).toBeVisible();
  await skiThrough(page);
  await replaysButton(page).click();
  const items = page.getByTestId("wd-replay-item");
  await expect(items).toHaveCount(1);
  await page.keyboard.press("Escape");
  const store = (extra: number) =>
    page.evaluate(
      (extra) =>
        new Promise<number>((resolve, reject) => {
          const open = indexedDB.open("white-descent");
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result,
              t = db.transaction("runs", "readwrite"),
              runs = t.objectStore("runs");
            const first = runs.getAll();
            first.onsuccess = () => {
              if (extra) for (const bad of [null, { v: 9 }, { ...first.result[0], moves: [1] }]) runs.add(bad);
              for (let i = 0; i < extra; i++) runs.add(first.result[0]);
            };
            const count = runs.count();
            t.oncomplete = () => {
              db.close();
              resolve(count.result);
            };
          };
        }),
      extra,
    );
  await store(48);
  await replaysButton(page).click();
  await expect(items).toHaveCount(49);
  await page.keyboard.press("Escape");
  // 52 records and a new one: the three oldest go.
  await skiThrough(page);
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  await replaysButton(page).click();
  await expect(items).toHaveCount(49);
  expect(await store(0)).toBe(50);
  await page.keyboard.press("Escape");
  // Full: the run is not kept, the result, the best and the older runs are.
  await page.evaluate(() => {
    IDBObjectStore.prototype.add = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await skiThrough(page);
  await expect(page.getByText("保存できませんでした")).toBeVisible();
  await expect(page.getByTestId("wd-result")).toBeVisible();
  await replaysButton(page).click();
  await expect(items).toHaveCount(49);
  // Blocked altogether, from the first moment.
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException("blocked", "SecurityError");
    };
  });
  await page.reload();
  await enter(page);
  await expect(game(page).locator("canvas")).toBeVisible();
  await skiThrough(page);
  await expect(page.getByText("保存できませんでした")).toBeVisible();
  await expect(page.getByTestId("wd-best")).toBeVisible();
  await replaysButton(page).click();
  await expect(page.getByRole("alert")).toContainText("読み込めません");
  await page.keyboard.press("Escape");
  await pressCard(page.getByRole("button", { name: "タイトルへ" }));
  await expect(game(page)).toHaveAttribute("data-phase", "ready");
  expect(errors).toEqual([]);
  await context.close();
});

test("MIRROR LAKE: into the skating foxes, then into the hole the lord of the lake has broken", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await openGroup(page, "secret");
  await page.getByTestId("wd-course-mirror-lake").click();
  await expect(game(page)).toHaveAttribute("data-course", "mirror-lake");
  const { mirrorLake } = await import("../../src/experiments/white-descent/courses");
  const pair = mirrorLake.pairs![0],
    lord = mirrorLake.lords![0];
  const met = await page.evaluate(
    ({ pair }) => {
      const api = window.__WHITE_DESCENT__!;
      api.clock("manual");
      api.restart();
      let s = api.snapshot();
      while (s.z < pair.z + 20 && !s.traps!.foxes) {
        // To where they will be, slowly over the ice.
        const a = ((s.time + pair.offset + Math.max(0, (pair.z - s.z) / 25)) / pair.every) * 2 * Math.PI;
        const x = s.z < 100 ? 0 : pair.x + pair.round * Math.cos(a),
          z = s.z < 100 ? 100 : Math.max(s.z + 3, pair.z + pair.round * Math.sin(a));
        const err = Math.atan2(x - s.x, Math.max(6, z - s.z)) - s.heading;
        api.setInput({ steer: Math.max(-1, Math.min(1, err * 4)), tuck: s.z < 120, brake: s.z > 140 && s.speed > 12 });
        api.stepTicks(1);
        s = api.snapshot();
      }
      return { foxes: s.traps!.foxes, falls: s.falls };
    },
    { pair },
  );
  expect(met).toEqual({ foxes: true, falls: 0 });
  await expect(page.getByText("キツネのペアとごつん · 減速")).toBeVisible();
  // Between the holes of the field, then straight at the one it broke.
  const way = [...mirrorLake.routes!.fast.filter((p) => p.z < 330), { x: lord.out.x, z: lord.out.z }];
  const fallen = await page.evaluate(
    ({ way }) => {
      const api = window.__WHITE_DESCENT__!;
      api.restart();
      let s = api.snapshot();
      while (s.z < 350 && !s.traps!.pit) {
        const t = way.find((p) => p.z > s.z) ?? way[way.length - 1];
        const err = Math.atan2(t.x - s.x, Math.max(6, t.z - s.z)) - s.heading;
        api.setInput({ steer: Math.max(-1, Math.min(1, err * 4)), tuck: s.z < 300, brake: false });
        api.stepTicks(1);
        s = api.snapshot();
      }
      return { pit: s.traps!.pit, x: s.x, z: s.z };
    },
    { way },
  );
  expect(fallen.pit).toBe(true);
  expect(Math.hypot(fallen.x - lord.out.x, fallen.z - lord.out.z)).toBeLessThan(4);
  await expect(page.getByText("湖に落ちた · 復帰中")).toBeVisible();
  expect(errors).toEqual([]);
});

test("MIRROR LAKE from the course map: a fish in the face, into a hole and out, then the fast way for gold", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const { mirrorLake } = await import("../../src/experiments/white-descent/courses");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await openGroup(page, "secret");
  const card = page.getByTestId("wd-course-mirror-lake");
  await expect(card).toContainText("仕掛け 7");
  await card.click();
  await expect(game(page)).toHaveAttribute("data-course", "mirror-lake");
  // Down the points, or straight on without any, until a trap or the finish.
  const ride = (points: { x: number; z: number }[], jumps: number[], until: "fish" | "pit" | null) =>
    page.evaluate(
      ({ points, jumps, until }) => {
        const api = window.__WHITE_DESCENT__!;
        api.clock("manual");
        api.restart();
        let s = api.snapshot(),
          j = 0;
        while (s.phase === "skiing" && s.time < 130 && !(until && s.traps![until])) {
          const t = points.find((p) => p.z > s.z) ?? { x: 0, z: 1120 };
          const err = Math.atan2(t.x - s.x, Math.max(14, t.z - s.z)) - s.heading;
          const jump = s.z >= (jumps[j] ?? Infinity);
          if (jump) j++;
          api.setInput({ steer: Math.max(-1, Math.min(1, err * 4)), tuck: points.length > 0, brake: false, jump });
          api.stepTicks(1);
          s = api.snapshot();
        }
        api.setInput({ steer: 0, tuck: false, brake: false });
        return { falls: s.falls, z: s.z, trap: until !== null && s.traps![until] === true };
      },
      { points, jumps, until },
    );
  expect((await ride(Array.from({ length: 56 }, (_, i) => ({ x: -6, z: 20 + i * 20 })), [], "fish")).trap).toBe(true);
  await expect(page.getByText("魚とごつん · 減速")).toBeVisible();
  const hole = await ride([], [], "pit");
  await expect(page.getByText("湖に落ちた · 復帰中")).toBeVisible();
  const out = await page.evaluate(() => {
    const api = window.__WHITE_DESCENT__!;
    api.stepTicks(120);
    return api.snapshot();
  });
  expect([out.traps!.pit, out.falls]).toEqual([false, hole.falls + 1]);
  expect(out.z).toBeGreaterThan(hole.z);
  const line = [...mirrorLake.gates, ...mirrorLake.routes!.fast].sort((a, b) => a.z - b.z);
  expect((await ride(line, mirrorLake.routes!.jumps, null)).falls).toBe(0);
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  await expect(page.getByTestId("wd-result-gates")).toContainText("3/3");
  await expect(page.locator("[data-medal]")).toHaveAttribute("data-medal", "gold");
  expect(errors).toEqual([]);
});

test("REINDEER PASS from the course map: a snowman, a reindeer, off a bridge and back, then the fast way for gold", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const { reindeerPass } = await import("../../src/experiments/white-descent/courses");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await openGroup(page, "secret");
  const card = page.getByTestId("wd-course-reindeer-pass");
  await expect(card).toContainText("仕掛け 5");
  await card.click();
  await expect(game(page)).toHaveAttribute("data-course", "reindeer-pass");
  // Down the points until something happens, or to the finish.
  const ride = (
    points: { x: number; z: number }[],
    jumps: number[],
    until: "snowman" | "reindeer" | "slipping" | null,
  ) =>
    page.evaluate(
      ({ points, jumps, until }) => {
        const api = window.__WHITE_DESCENT__!;
        api.clock("manual");
        api.restart();
        let s = api.snapshot(),
          j = 0;
        const now = () =>
          until === "slipping" ? s.valley!.slipping : until !== null && s.traps![until] === true;
        while (s.phase === "skiing" && s.time < 130 && !now()) {
          const t = points.find((p) => p.z > s.z) ?? { x: 0, z: 1280 };
          const err = Math.atan2(t.x - s.x, Math.max(14, t.z - s.z)) - s.heading;
          const jump = s.z >= (jumps[j] ?? Infinity);
          if (jump) j++;
          api.setInput({ steer: Math.max(-1, Math.min(1, err * 4)), tuck: true, brake: false, jump });
          api.stepTicks(1);
          s = api.snapshot();
        }
        api.setInput({ steer: 0, tuck: false, brake: false });
        return { falls: s.falls, x: s.x, z: s.z, met: now() };
      },
      { points, jumps, until },
    );
  const line = [...reindeerPass.gates, ...reindeerPass.routes!.fast].sort((a, b) => a.z - b.z);
  // On the fast line as far as z, then at (x, on).
  const aside = (z: number, x: number, on: number) => [...line.filter((p) => p.z < z), { x, z: on }];
  expect((await ride([{ x: 0, z: 400 }], [], "snowman")).met).toBe(true);
  await expect(page.getByText("雪だるまに激突 · 減速")).toBeVisible();
  const deer = await ride(aside(456, 0, 512), [], "reindeer");
  expect([deer.met, deer.falls]).toEqual([true, 0]);
  await expect(page.getByText("トナカイと接触 · 減速")).toBeVisible();
  expect((await ride(aside(380, 14, 440), [], "slipping")).met).toBe(true);
  await expect(page.getByText("落下 · 難所の手前に戻ります")).toBeVisible();
  const back = await page.evaluate(() => {
    const api = window.__WHITE_DESCENT__!;
    api.stepTicks(140);
    return api.snapshot();
  });
  expect([back.valley!.slipping, back.falls]).toEqual([false, 1]);
  expect(back.z).toBeLessThan(380);
  const best = await ride(line, reindeerPass.routes!.jumps, null);
  expect(best.falls).toBe(0);
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  await expect(page.getByTestId("wd-result-gates")).toContainText("5/5");
  await expect(page.locator("[data-medal]")).toHaveAttribute("data-medal", "gold");
  expect(errors).toEqual([]);
});

test("AVALANCHE RUN from the course map: into a ball, an avalanche and an eagle, then the fast way over the gorge for gold", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const { avalancheRun } = await import("../../src/experiments/white-descent/courses");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await openGroup(page, "secret");
  const card = page.getByTestId("wd-course-avalanche-run");
  await expect(card).toContainText("仕掛け 5");
  await card.click();
  await expect(game(page)).toHaveAttribute("data-course", "avalanche-run");
  // Down the points until something happens, or to the finish.
  const ride = (
    points: { x: number; z: number }[],
    jumps: number[],
    until: "ball" | "slide" | "eagle" | "near" | null,
  ) =>
    page.evaluate(
      ({ points, jumps, until }) => {
        const api = window.__WHITE_DESCENT__!;
        api.clock("manual");
        api.restart();
        let s = api.snapshot(),
          j = 0;
        const now = () =>
          until === "near" ? s.traps!.leap === "near" : until !== null && s.traps![until] === true;
        while (s.phase === "skiing" && s.time < 130 && !now()) {
          const t = points.find((p) => p.z > s.z) ?? { x: 0, z: 1270 };
          const err = Math.atan2(t.x - s.x, Math.max(14, t.z - s.z)) - s.heading;
          const jump = s.z >= (jumps[j] ?? Infinity);
          if (jump) j++;
          api.setInput({ steer: Math.max(-1, Math.min(1, err * 4)), tuck: true, brake: false, jump });
          api.stepTicks(1);
          s = api.snapshot();
        }
        api.setInput({ steer: 0, tuck: false, brake: false });
        return { falls: s.falls, met: now() };
      },
      { points, jumps, until },
    );
  const { fast, jumps } = avalancheRun.routes!;
  const line = [...avalancheRun.gates, ...fast].sort((a, b) => a.z - b.z);
  expect(await ride([{ x: 0, z: 62 }, { x: 2, z: 100 }, { x: 3, z: 190 }], [], "ball")).toEqual({ falls: 1, met: true });
  await expect(page.getByText("雪玉に激突 · 自動復帰中")).toBeVisible();
  // On the fast line as far as z, then at (x, on).
  const aside = (z: number, x: number, on: number) => [...line.filter((p) => p.z < z), { x, z: on }];
  expect(await ride(aside(350, 14, 430), [], "slide")).toEqual({ falls: 0, met: true });
  await expect(page.getByText("雪崩に巻かれた · 減速")).toBeVisible();
  expect(await ride(aside(300, 0, 350), [], "eagle")).toEqual({ falls: 0, met: true });
  await expect(page.getByText("イヌワシと接触 · 減速")).toBeVisible();
  expect((await ride(line, jumps.slice(0, 1), "near")).met).toBe(true);
  await expect(page.getByText("谷だ！ ジャンプ")).toBeVisible();
  const best = await ride(line, jumps, null);
  expect(best.falls).toBe(0);
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  await expect(page.getByTestId("wd-result-gates")).toContainText("5/5");
  await expect(page.locator("[data-medal]")).toHaveAttribute("data-medal", "gold");
  expect(errors).toEqual([]);
});

test("the pace by touch: three to pick, real times and speeds, a best for each, kept in the replay", async ({
  browser,
}, info) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    baseURL: info.project.use.baseURL,
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  const open = page.getByTestId("wd-course-open"),
    north = page.getByTestId("wd-course-north-ridge"),
    toTitle = () => pressCard(page.getByRole("button", { name: "タイトルへ" }), "tap");
  // Straight down, 13 gates missed. The engine's own seconds.
  const finish = () =>
    page.evaluate(() => {
      const api = window.__WHITE_DESCENT__!;
      api.clock("manual");
      api.restart();
      api.setInput({ steer: 0, tuck: true, brake: false });
      for (let i = 0; i < 200 && api.snapshot().phase === "skiing"; i++)
        api.stepTicks(120);
      api.setInput({ steer: 0, tuck: false, brake: false });
      return api.snapshot().time;
    });
  await expect(game(page)).toHaveAttribute("data-pace", "standard");
  const time = await finish();
  await expect(page.getByTestId("wd-result-score")).toContainText((time + 39).toFixed(2));
  await toTitle();
  for (const [p, label, rate] of [
    ["fast", "高速", 1.25],
    ["extreme", "超高速", 1.5],
  ] as const) {
    await open.tap();
    await openConditions(page);
    const choice = page.getByTestId(`wd-pace-${p}`);
    expect((await choice.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await choice.tap();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
    await expect(north).toContainText("記録なし");
    await page.getByRole("button", { name: "閉じる" }).tap();
    await expect(game(page)).toHaveAttribute("data-pace", p);
    await expect(open).toContainText(label);
    await expect(page.getByTestId("wd-best")).toHaveCount(0);
    // The very same run, in less time on the clock.
    expect(await finish()).toBe(time);
    const score = (time / rate + 39).toFixed(2);
    await expect(page.getByTestId("wd-result-score")).toContainText(score);
    await expect(page.locator(".wd-card")).toContainText(`${label}の`);
    await expect(page.getByTestId("wd-result")).toContainText(`${Math.round(28 * 3.6 * rate)} km/h`);
    await toTitle();
    await expect(page.getByTestId("wd-best")).toContainText(score);
  }
  // It stays for the next visit, and the standard best is as it was.
  await page.reload();
  await enter(page);
  await expect(game(page)).toHaveAttribute("data-pace", "extreme");
  // In real time the clock on screen keeps up with the one on the wall.
  await pressCard(page.getByRole("button", { name: "滑走をはじめる" }), "tap");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing", { timeout: 10_000 });
  const shown = () =>
    page.evaluate(() => [
      performance.now() / 1000,
      window.__WHITE_DESCENT__!.snapshot().time / 1.5,
    ]);
  const [w0, t0] = await shown();
  await page.waitForTimeout(3000);
  const [w1, t1] = await shown();
  expect(Math.abs(t1 - t0 - (w1 - w0))).toBeLessThan(0.5);
  await page.getByRole("button", { name: "一時停止" }).tap();
  await toTitle();
  await page.getByRole("button", { name: "リプレイ" }).tap();
  const items = page.getByTestId("wd-replay-item");
  await expect(items).toHaveCount(3);
  await expect(items.nth(0)).toContainText("超高速");
  await expect(items.nth(1)).toContainText("高速");
  await expect(items.nth(2)).not.toContainText("高速");
  await items.nth(0).getByRole("button").first().tap();
  await expect(page.getByTestId("wd-replay")).toContainText("超高速");
  await expect(page.getByTestId("wd-replay-time")).toContainText(`/ ${(time / 1.5).toFixed(1)} 秒`);
  // A video of it is as long as the run was, and a second at the finish.
  await page.getByRole("button", { name: "動画を保存" }).tap();
  const long = Math.round(Math.round((time / 1.5 + 1) * 30) / 30);
  await expect(page.getByTestId("wd-film-size")).toContainText(
    long < 60 ? `${long}秒` : `${Math.floor(long / 60)}分${long % 60 ? `${long % 60}秒` : ""}・`,
  );
  await page.getByTestId("wd-film").getByRole("button", { name: "閉じる" }).tap();
  await page.getByRole("button", { name: "閉じる" }).tap();
  await page.getByTestId("wd-replays").getByRole("button", { name: "閉じる" }).tap();
  await open.tap();
  await openConditions(page);
  await page.getByTestId("wd-pace-standard").tap();
  await expect(north).toContainText(`${(time + 39).toFixed(2)} 秒`);
  await north.tap();
  await expect(game(page)).toHaveAttribute("data-pace", "standard");
  expect(errors).toEqual([]);
  await context.close();
});

test("REINDEER PASS: straight on, a monkey's snowball hits and slows the skier, who stays up", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await openGroup(page, "secret");
  const card = page.getByTestId("wd-course-reindeer-pass");
  await expect(card).toContainText("雪玉を投げるサル");
  await card.click();
  await expect(game(page)).toHaveAttribute("data-course", "reindeer-pass");
  const met = await page.evaluate(() => {
    const api = window.__WHITE_DESCENT__!;
    api.clock("manual");
    api.restart();
    api.setInput({ steer: 0, tuck: false, brake: false });
    let s = api.snapshot(),
      before = s;
    while (s.phase === "skiing" && s.time < 60 && !s.monkey) {
      before = s;
      api.stepTicks(1);
      s = api.snapshot();
    }
    return { hit: s.monkey, slower: s.speed < before.speed * 0.7, down: s.fallRemaining > 0 };
  });
  expect(met).toEqual({ hit: true, slower: true, down: false });
  await expect(page.getByText("サルの雪玉が命中 · 減速")).toBeVisible();
  expect(errors).toEqual([]);
});

test("BEAR HOLLOW: the fork on the way, snow from a shaken tree, and off the back of a bear asleep", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await openGroup(page, "secret");
  const card = page.getByTestId("wd-course-bear-hollow");
  for (const name of ["分かれ道", "大グマのジャンプ台", "木を揺するクマ", "雪玉を投げる子グマ", "じゃれ合う子グマ", "走って横切るクマ"]) await expect(card).toContainText(name);
  await card.click();
  await expect(game(page)).toHaveAttribute("data-course", "bear-hollow");
  // Through these points, from the start, until one of the things happens.
  const ride = (points: [number, number][], until: "ahead" | "taken" | "snow" | "bounce" | "mother" | "roar" | "dash" | "ball") =>
    page.evaluate(
      ({ points, until }) => {
        const api = window.__WHITE_DESCENT__!;
        api.clock("manual");
        api.restart();
        let s = api.snapshot();
        const there = () =>
          until === "ahead" ? s.fork === "ahead"
          : until === "taken" ? typeof s.fork === "object" && s.fork !== null
          : until === "ball" ? s.monkey
          : s.bearTricks![until];
        while (s.phase === "skiing" && s.time < 130 && !there()) {
          const [x, z] = points.find((p) => p[1] > s.z) ?? [0, 1110],
            err = Math.atan2(x - s.x, Math.max(14, z - s.z)) - s.heading;
          api.setInput({ steer: Math.max(-1, Math.min(1, err * 4)), tuck: false, brake: false, jump: [690, 740].some((lip) => s.z > lip - 4 && s.z < lip - 2) });
          api.stepTicks(1);
          s = api.snapshot();
        }
        api.setInput({ steer: 0, tuck: false, brake: false });
        return { there: there(), falls: s.falls };
      },
      { points, until },
    );
  const pill = page.locator(".wd-feel");
  // Its partner springs up across the run as the tree begins to shake.
  expect(await ride([[0, 82]], "roar")).toEqual({ there: true, falls: 0 });
  await expect(pill).toContainText("ガオー！");
  expect(await ride([[9, 82]], "snow")).toEqual({ there: true, falls: 0 });
  await expect(pill).toContainText("枝の雪をかぶった");
  // Past the bears and straight on: a cub's snowball.
  expect(await ride([[10, 122], [10, 136], [0, 187], [0, 201], [0, 255], [0, 275], [0, 380]], "ball")).toEqual({ there: true, falls: 0 });
  await expect(pill).toContainText("子グマの雪玉が命中");
  const { bearHollow } = await import("../../src/experiments/white-descent/courses");
  const safe = bearHollow.routes!.safe.map((p): [number, number] => [p.x, p.z]);
  expect(await ride(safe, "ahead")).toEqual({ there: true, falls: 0 });
  await expect(pill).toContainText("← 林道 ／ 近道 →");
  expect(await ride(safe, "taken")).toEqual({ there: true, falls: 0 });
  await expect(pill).toContainText(/林道 \d+\.\d 秒/);
  // Into a cub at play: its mother comes running.
  expect(await ride([...safe.filter((p) => p[1] < 600), [4, 676], [8.6, 726]], "mother")).toEqual({ there: true, falls: 0 });
  await expect(pill).toContainText("母グマが来る！");
  expect(await ride([...safe.filter((p) => p[1] < 600), [-3, 676], [2, 726], [4, 742], [8.5, 777]], "bounce")).toEqual({ there: true, falls: 0 });
  await expect(pill).toContainText("ボヨーン！");
  // Bears run across just before the finish, and a line on the left is free.
  expect(await ride([...safe.filter((p) => p[1] < 600), ...safe.filter((p) => p[1] > 680), [-8, 1065]], "dash")).toEqual({ there: true, falls: 0 });
  await expect(pill).toContainText("クマが横切る！");
  expect(errors).toEqual([]);
});

test("the crystals are a setting, off at first", async ({ browser }, info) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  // A save from before the setting reads as off.
  await page.addInitScript(() => {
    localStorage["white-descent.settings.v1"] ??= JSON.stringify({ course: "north-ridge" });
  });
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  const box = page.getByLabel("結晶を集める"),
    marks = page.getByTestId("wd-stamps-north-ridge").locator(".wd-marks i"),
    book = page.getByTestId("wd-book-open"),
    start = page.getByRole("button", { name: "滑走をはじめる" });
  await book.tap();
  await expect(marks).toHaveCount(5);
  await expect(page.locator(".wd-book")).not.toContainText("結晶");
  await page.getByRole("button", { name: "閉じる" }).tap();
  await enter(page);
  await page.locator("summary", { hasText: "滑走設定" }).click();
  await expect(box).not.toBeChecked();
  await pressCard(start, "tap");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await expect(page.getByTestId("wd-found")).toHaveCount(0);
  await page.evaluate(() => {
    const api = window.__WHITE_DESCENT__!;
    api.clock("manual");
    for (let i = 0; i < 400 && api.snapshot().phase === "skiing"; i++) {
      api.auto(true);
      api.step(1);
    }
  });
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  await expect(page.getByTestId("wd-goal")).toBeVisible();
  await expect(page.locator(".wd-card")).not.toContainText("結晶");
  // Switched on, they are there, and the choice stays.
  await page.reload();
  await enter(page);
  await page.locator("summary", { hasText: "滑走設定" }).click();
  await box.check();
  await page.reload();
  await enter(page);
  await page.locator("summary", { hasText: "滑走設定" }).click();
  await expect(box).toBeChecked();
  await page.reload();
  await book.tap();
  await expect(marks).toHaveCount(6);
  await page.getByRole("button", { name: "閉じる" }).tap();
  await pressCard(start, "tap");
  await expect(page.getByTestId("wd-found")).toBeVisible();
  await context.close();
});

test("the fun of a run: the run of the day, crystals and highlights on the way, stamps on the map", async ({ browser }, info) => {
  test.setTimeout(150_000);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await page.locator("summary", { hasText: "滑走設定" }).click();
  await page.getByLabel("結晶を集める").check();
  // The run of the day: picked on the first screen, asked for on the title.
  const open = page.getByTestId("wd-course-open");
  await open.tap();
  await page.getByRole("button", { name: "入口へもどる" }).tap();
  await page.getByTestId("wd-book-open").tap();
  await expect(page.getByTestId("wd-book-count")).toHaveText("0");
  await page.getByRole("button", { name: "閉じる" }).tap();
  const daily = page.getByTestId("wd-daily");
  const box = (await daily.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  const name = (await daily.locator("b").textContent())!;
  await daily.tap();
  await expect(open).toContainText(name);
  await expect(page.getByTestId("wd-today-aim")).toBeVisible();
  // Down NORTH RIDGE through every gate and the crystals between them.
  await open.tap();
  await openConditions(page);
  await page.getByTestId("wd-weather-clear").tap();
  await page.getByTestId("wd-pace-standard").tap();
  await page.getByTestId("wd-course-north-ridge").tap();
  await expect(game(page)).toHaveAttribute("data-course", "north-ridge");
  await pressCard(page.getByRole("button", { name: "滑走をはじめる" }), "tap");
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  const { crystalsOf } = await import("../../src/experiments/white-descent/crystals");
  const line = crystalsOf("north-ridge").map((c): [number, number] => [c.x, c.z]);
  const ride = (until: number) =>
    page.evaluate(
      ({ line, until }) => {
        const api = window.__WHITE_DESCENT__!;
        api.clock("manual");
        for (let i = 0; i < 24000 && api.snapshot().phase === "skiing" && api.snapshot().z < until; i++) {
          const s = api.snapshot();
          const [x, z] = line.find((p) => p[1] > s.z + 4) ?? [0, s.z + 40];
          const err = Math.atan2(x - s.x, Math.max(14, z - s.z)) - s.heading;
          api.setInput({ steer: Math.max(-1, Math.min(1, err * 4)), tuck: true, brake: false });
          api.stepTicks(1);
        }
        api.setInput({ steer: 0, tuck: false, brake: false });
        return api.snapshot().z;
      },
      { line, until },
    );
  await ride(gates[0].z + 2);
  await expect(page.getByTestId("wd-cheer")).toBeVisible();
  // The string into the gate is whole: all six arms of the star are lit.
  const star = page.getByTestId("wd-found");
  await expect(star).toHaveAttribute("data-whole", "true");
  await expect(star.locator('[data-lit="true"]')).toHaveCount(6);
  await ride(1e9);
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  await expect(page.getByTestId("wd-result-show")).toContainText(/[1-9][\d,]* 点/);
  await expect(page.getByTestId("wd-goal")).toBeVisible();
  // The retry is still there to press at once.
  await expect(page.getByRole("button", { name: /リトライ/ })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: `${artifactRoot}/highlights-result.png` });
  // The stamps stay with the course, also after a reload.
  await page.reload();
  await page.getByTestId("wd-book-open").tap();
  await expect(page.getByTestId("wd-book-count")).not.toHaveText("0");
  await expect(page.getByTestId("wd-stamps-north-ridge").locator('.wd-marks [data-done="true"]')).not.toHaveCount(0);
  expect(errors).toEqual([]);
  await context.close();
});

test("a grand prix: three races against the field, a retry on the way, a trophy, and the settings left alone", async ({ browser }, info) => {
  test.setTimeout(150_000);
  const context = await browser.newContext({ viewport: { width: 568, height: 320 }, hasTouch: true, isMobile: true, baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?wdSeed=147#/experiments/white-descent");
  await enter(page);
  await expect(game(page)).toHaveAttribute("data-course", "north-ridge");
  const settings = () => page.evaluate(() => localStorage.getItem("white-descent.settings.v1"));
  await expect.poll(settings).not.toBeNull();
  const before = await settings();
  await page.getByTestId("wd-course-open").tap();
  await page.getByTestId("wd-cup-open").tap();
  const ski = () =>
    page.evaluate(() => {
      const api = window.__WHITE_DESCENT__!;
      api.clock("manual");
      for (let i = 0; i < 28000 && api.snapshot().phase === "skiing"; i++) {
        const s = api.snapshot();
        api.setInput({ steer: Math.max(-1, Math.min(1, (Math.atan2(-s.x, 30) - s.heading) * 3)), tuck: true, brake: false });
        api.stepTicks(1);
      }
      api.setInput({ steer: 0, tuck: false, brake: false });
    });
  const go = page.getByRole("button", { name: "滑走をはじめる" }),
    next = page.getByTestId("wd-cup-next"),
    again = page.getByRole("button", { name: "リトライ" });
  for (const [i, id] of ["snow-garden", "north-ridge", "white-forest"].entries()) {
    await expect(game(page)).toHaveAttribute("data-course", id);
    await expect(page.getByTestId("wd-cup")).toContainText(`第${i + 1}戦`);
    await expect(go).toBeInViewport({ ratio: 1 });
    await pressCard(go, "tap");
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    await ski();
    await expect(page.getByTestId("wd-cup-table").locator("li")).toHaveCount(4);
    await expect(next).toBeInViewport({ ratio: 1 });
    await expect(again).toBeInViewport({ ratio: 1 });
    if (i === 0) {
      // Another go at it counts in the place of the first, never twice.
      const once = await page.getByTestId("wd-cup-table").innerText();
      await pressCard(again, "tap");
      await expect(game(page)).toHaveAttribute("data-phase", "skiing");
      await ski();
      await expect(page.getByTestId("wd-cup-table")).toHaveText(once, { useInnerText: true });
    }
    if (i === 2) await expect(page.getByTestId("wd-cup-table")).toContainText("総合");
    await page.screenshot({ path: `${artifactRoot}/cup-${i + 1}.png` });
    await pressCard(next, "tap");
  }
  // Back on the title, as it was, with the cup's place kept.
  await expect(game(page)).toHaveAttribute("data-course", "north-ridge");
  await expect(page.getByTestId("wd-cup")).toHaveCount(0);
  expect(await settings()).toBe(before);
  await page.getByTestId("wd-course-open").tap();
  await expect(page.getByTestId("wd-cup-open")).not.toContainText("未挑戦");
  expect(errors).toEqual([]);
  await context.close();
});

test("the first screen: three doors, each to its own courses, the way back, and the last course in one tap", async ({ browser }, info) => {
  test.setTimeout(150_000);
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [568, 320],
  ]) {
    const at = `${width}x${height}`;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, baseURL: info.project.use.baseURL });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("./?wdSeed=147#/experiments/white-descent");
    const home = page.getByTestId("wd-entrance"),
      map = page.getByTestId("wd-map"),
      back = page.getByRole("button", { name: "入口へもどる" }),
      go = page.getByRole("button", { name: "滑走をはじめる" });
    await expect(game(page).locator("canvas")).toBeVisible();
    // Everything is in sight at once, and large enough to tap.
    const list = await targets(page);
    expect(list.filter((t) => !t.inside || t.w < 44 || t.h < 44), at).toEqual([]);
    await expect(go, at).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `${artifactRoot}/entrance-${at}.png` });
    for (const [group, name, course, cups] of [
      ["open", "通常コース", "snow-garden", 2],
      ["world", "世界の山めぐり", "snow-shrine", 1],
      ["secret", "裏コース", "bear-hollow", 1],
    ] as const) {
      const door = page.getByTestId(`wd-door-${group}`);
      await expect(door).toContainText(name);
      await pressCard(door, "tap");
      await expect(page.getByRole("dialog", { name })).toBeVisible();
      await expect(map.getByTestId(`wd-course-${course}`)).toHaveCount(1);
      await expect(map.locator(".wd-cups button")).toHaveCount(cups);
      // Nothing of the other groups is on it.
      for (const other of ["snow-garden", "snow-shrine", "bear-hollow"])
        if (other !== course) await expect(map.getByTestId(`wd-course-${other}`)).toHaveCount(0);
      const small = (await targets(page)).filter((t) => t.w < 44 || t.h < 44);
      expect(small, `${at} ${group}`).toEqual([]);
      await back.tap();
      await expect(map).toHaveCount(0);
      await expect(home).toBeVisible();
      await expect(door).toBeFocused();
    }
    // A condition chosen there is kept on the way back.
    await pressCard(page.getByTestId("wd-door-world"), "tap");
    await openConditions(page);
    await page.getByTestId("wd-weather-night").tap();
    await back.tap();
    await expect(home).toBeVisible();
    await expect(game(page)).toHaveAttribute("data-weather", "night");
    // Through a door to a course, and over its map back to the first screen.
    await pressCard(page.getByTestId("wd-door-world"), "tap");
    await page.getByTestId("wd-course-snow-shrine").tap();
    await expect(game(page)).toHaveAttribute("data-course", "snow-shrine");
    await expect(home).toHaveCount(0);
    await page.getByTestId("wd-course-open").tap();
    await expect(page.getByTestId("wd-course-snow-shrine")).toHaveAttribute("aria-pressed", "true");
    await back.tap();
    await expect(home).toBeVisible();
    // The next visit starts on it with a single tap; Escape during the count
    // comes back to where it was started.
    await page.reload();
    await expect(go).toContainText("SNOW SHRINE");
    await pressCard(go, "tap");
    await expect(home).toHaveCount(0);
    await expect(page.getByTestId("wd-countdown")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(home).toBeVisible();
    await pressCard(go, "tap");
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    await page.getByRole("button", { name: "一時停止" }).tap();
    await pressCard(page.getByRole("button", { name: "タイトルへ" }), "tap");
    await expect(page.getByTestId("wd-course-open")).toContainText("SNOW SHRINE");
    expect(errors, at).toEqual([]);
    await context.close();
  }
});

test("the first screen leads to the guide, which draws every course, and back", async ({ browser }, info) => {
  const { courses } = await import("../../src/experiments/white-descent/courses");
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [1280, 800],
  ]) {
    const at = `${width}x${height}`;
    const context = await browser.newContext({ viewport: { width, height }, baseURL: info.project.use.baseURL });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("./#/experiments/white-descent");
    const link = page.getByRole("link", { name: "参考マニュアル" });
    await expect(link, at).toBeInViewport({ ratio: 1 });
    // Clear of the name of the game, where that is on show.
    const name = (await page.locator("#wd-entrance-title em").boundingBox())!,
      box = (await link.boundingBox())!;
    expect(box.x >= name.x + name.width || box.y + box.height <= name.y, at).toBe(true);
    await page.screenshot({ path: `${artifactRoot}/guide-link-${at}.png` });
    await link.click();
    await expect(page.getByRole("heading", { level: 1, name: /WHITE DESCENT\s*のしくみ/ })).toBeVisible();
    await expect(page.locator("#cs option")).toHaveCount(courses.length);
    await page.getByLabel("コース", { exact: true }).selectOption("mirror-lake");
    await expect(page.locator("#cn")).toHaveText("MIRROR LAKE");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), at).toBeLessThanOrEqual(0);
    await page.getByRole("link", { name: "ゲームへ戻る" }).first().click();
    await expect(page.getByTestId("wd-entrance")).toBeVisible();
    expect(errors, at).toEqual([]);
    await context.close();
  }
});
