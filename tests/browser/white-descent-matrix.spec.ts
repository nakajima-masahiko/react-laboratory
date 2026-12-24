// #152 phase 4: the device matrix and the long-session leak check of the
// full course. Every size is emulated in Chromium (isMobile + hasTouch);
// none of this is a real-device pass.
import { writeFile, mkdir } from "node:fs/promises";
import {
  expect,
  test,
  type BrowserContext,
  type CDPSession,
  type Page,
} from "@playwright/test";
import type { TestAPI } from "../../src/experiments/white-descent/use-descent";
import { pressCard } from "./white-descent-card";
declare global {
  interface Window {
    __WHITE_DESCENT__?: TestAPI;
  }
}
const artifactRoot = process.env.WD_ARTIFACT_ROOT
  ? `${process.env.WD_ARTIFACT_ROOT}/browser/matrix`
  : "artifacts/white-descent-matrix";
test.beforeAll(async () => {
  await mkdir(artifactRoot, { recursive: true });
});
const url = "./?wdSeed=147#/experiments/white-descent";
const game = (page: Page) => page.getByTestId("white-descent");
const snap = (page: Page) =>
  page.evaluate(() => window.__WHITE_DESCENT__!.snapshot());
const neutral = { steer: 0, tuck: false, brake: false };
const watchErrors = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    // Chromium warns once it has to drop an old WebGL context: a leak.
    if (m.type() === "error" || /WebGL contexts/.test(m.text()))
      errors.push(m.text());
  });
  return errors;
};
// A deterministic finish on the manual clock, then back to real time.
const finish = (page: Page) =>
  page.evaluate(() => {
    const api = window.__WHITE_DESCENT__!;
    api.clock("manual");
    api.setInput({ steer: 0, tuck: true, brake: false });
    for (let i = 0; i < 200 && api.snapshot().phase === "skiing"; i++)
      api.stepTicks(120);
    api.setInput({ steer: 0, tuck: false, brake: false });
    api.clock("realtime");
  });
// Phones fold the settings under 「滑走設定」.
const openSettings = async (page: Page) => {
  const box = page.locator(".wd-settings-box");
  if (!(await box.evaluate((d) => (d as HTMLDetailsElement).open)))
    await box.locator(":scope > summary").click();
};
const press = async (page: Page, name: string | RegExp, touch: boolean) => {
  const button = page.getByRole("button", { name, exact: true });
  await pressCard(button, touch ? "tap" : "click");
};
// Holds the pad (or the right arrow) for a moment and lets go.
async function steer(page: Page, cdp: CDPSession | null) {
  if (cdp) {
    const pad = (await page.getByTestId("cross-pad").boundingBox())!;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { id: 1, x: pad.x + pad.width * 0.85, y: pad.y + pad.height * 0.3 },
      ],
    });
    await expect
      .poll(async () => (await snap(page)).input)
      .toMatchObject({ tuck: true });
    expect((await snap(page)).input.steer).toBeGreaterThan(0);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } else {
    await page.keyboard.down("ArrowRight");
    await expect
      .poll(async () => (await snap(page)).input.steer)
      .toBeGreaterThan(0);
    await page.keyboard.up("ArrowRight");
  }
  await expect.poll(async () => (await snap(page)).input).toEqual(neutral);
}
const devices = [
  { name: "iphone", width: 390, height: 844 },
  { name: "iphone-land", width: 844, height: 390 },
  { name: "android", width: 360, height: 800 },
  { name: "android-land", width: 800, height: 360 },
  { name: "ipad", width: 820, height: 1180 },
  { name: "ipad-land", width: 1180, height: 820 },
  { name: "android-tab", width: 800, height: 1280 },
  { name: "android-tab-land", width: 1280, height: 800 },
  { name: "pc", width: 1280, height: 720, touch: false },
];
const newContext = (
  browser: import("@playwright/test").Browser,
  baseURL: string | undefined,
  width: number,
  height: number,
  touch: boolean,
): Promise<BrowserContext> =>
  browser.newContext({
    baseURL,
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
  });

test("device matrix: start, ride, pause, rotate, finish and retry in nine sizes (#152)", async ({
  browser,
}, info) => {
  test.setTimeout(600_000);
  const rows = [];
  for (const { name, width, height, touch = true } of devices) {
    const context = await newContext(
      browser,
      info.project.use.baseURL,
      width,
      height,
      touch,
    );
    const page = await context.newPage();
    const errors = watchErrors(page);
    const cdp = touch ? await context.newCDPSession(page) : null;
    await page.goto(url);
    await expect(game(page).locator("canvas")).toBeVisible();
    const begin = page.getByRole("button", { name: "滑走をはじめる" });
    await expect(begin, name).toBeInViewport({ ratio: 1 });
    await page.screenshot({
      path: `${artifactRoot}/${name}-title.jpg`,
      quality: 70,
    });
    // Start through the real countdown.
    await press(page, "滑走をはじめる", touch);
    await expect(page.getByTestId("wd-countdown")).toBeVisible();
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    await steer(page, cdp);
    // Frame times over three seconds of riding, on this machine.
    await page.evaluate(() => window.__WHITE_DESCENT__!.perfReset());
    await page.waitForTimeout(3000);
    const perf = await page.evaluate(() => window.__WHITE_DESCENT__!.perf());
    await page.screenshot({
      path: `${artifactRoot}/${name}-ride.jpg`,
      quality: 70,
    });
    // Pause and resume with the on-screen buttons.
    await press(page, "一時停止", touch);
    await expect(game(page)).toHaveAttribute("data-phase", "paused");
    await press(page, "滑走を再開", touch);
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    if (touch) {
      // Rotation pauses with every input released; both ways resume.
      for (const [w, h] of [
        [height, width],
        [width, height],
      ]) {
        await page.setViewportSize({ width: w, height: h });
        await expect(game(page)).toHaveAttribute("data-phase", "paused");
        expect((await snap(page)).input).toEqual(neutral);
        await expect(
          page.getByRole("button", { name: "滑走を再開" }),
        ).toBeInViewport();
        await press(page, "滑走を再開", touch);
        await expect(game(page)).toHaveAttribute("data-phase", "skiing");
      }
    }
    await finish(page);
    await expect(game(page)).toHaveAttribute("data-phase", "finished");
    await expect(page.getByTestId("wd-result")).toBeVisible();
    const retry = page.getByRole("button", { name: /^リトライ/ });
    await expect(retry, name).toBeInViewport({ ratio: 1 });
    const box = (await retry.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    await page.screenshot({
      path: `${artifactRoot}/${name}-result.jpg`,
      quality: 70,
    });
    await pressCard(retry, touch ? "tap" : "click");
    await expect(page.getByTestId("wd-countdown")).toBeVisible();
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    expect((await snap(page)).time).toBeLessThan(1.5);
    expect((await snap(page)).input).toEqual(neutral);
    expect(errors, name).toEqual([]);
    rows.push({
      device: name,
      viewport: `${width}x${height}`,
      touch,
      emulated: true,
      flow: "passed",
      perf,
    });
    await context.close();
  }
  await writeFile(
    `${artifactRoot}/matrix.json`,
    JSON.stringify(
      {
        environment:
          "headless Chromium, software WebGL (SwiftShader), emulated devices; not a real-device pass",
        rows,
      },
      null,
      1,
    ),
  );
});

test("ten retries, interruptions, rotation, quality changes and five revisits leak nothing (#152)", async ({
  browser,
}, info) => {
  test.setTimeout(1_200_000);
  const context = await newContext(
    browser,
    info.project.use.baseURL,
    390,
    844,
    true,
  );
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
  const errors = watchErrors(page);
  const cdp = await context.newCDPSession(page);
  // Resources after a garbage collection, on the title of a fresh visit.
  const measure = async () => {
    await expect(game(page)).toHaveAttribute("data-phase", "ready");
    // Let the scene draw a few frames so the renderer counters are current.
    await page.waitForTimeout(800);
    // Read the renderer first: collecting garbage stalls frames, and Auto
    // quality may answer by stepping down to Lite, which has two more
    // geometries.
    const page_ = await page.evaluate(() => {
      const perf = window.__WHITE_DESCENT__!.perf();
      const audio = (
        (window as unknown as { audioContexts: AudioContext[] })
          .audioContexts ?? []
      ).map((c) => c.state);
      return {
        geometries: perf.geometries,
        textures: perf.textures,
        quality: perf.quality,
        canvases: document.querySelectorAll("canvas").length,
        audio,
      };
    });
    await cdp.send("HeapProfiler.collectGarbage");
    await cdp.send("HeapProfiler.collectGarbage");
    const heap = await cdp.send("Runtime.getHeapUsage");
    // The listener count of an untouched page swings by 7 from one sample to
    // the next. A leak is there in every sample, so the lowest one counts.
    const dom = await cdp.send("Memory.getDOMCounters");
    for (let i = 0; i < 9; i++) {
      await page.waitForTimeout(150);
      await cdp.send("HeapProfiler.collectGarbage");
      const next = await cdp.send("Memory.getDOMCounters");
      dom.nodes = Math.min(dom.nodes, next.nodes);
      dom.jsEventListeners = Math.min(dom.jsEventListeners, next.jsEventListeners);
    }
    return {
      heapMB: Math.round((heap.usedSize / 1048576) * 10) / 10,
      nodes: dom.nodes,
      listeners: dom.jsEventListeners,
      ...page_,
    };
  };
  const revisit = async () => {
    await page.getByRole("link", { name: "実験一覧へ戻る" }).tap();
    await expect(game(page)).toHaveCount(0);
    expect(await page.evaluate(() => window.__WHITE_DESCENT__)).toBeUndefined();
    await page.getByRole("link", { name: /WHITE DESCENT/ }).tap();
    await expect(game(page).locator("canvas")).toHaveCount(1);
  };
  // Warm-up: one full run and one revisit, so caches and lazy chunks load.
  await page.goto(url);
  await press(page, "滑走をはじめる", true);
  await expect(game(page)).toHaveAttribute("data-phase", "skiing");
  await finish(page);
  await expect(game(page)).toHaveAttribute("data-phase", "finished");
  await revisit();
  const before = await measure();
  const stuck: string[] = [];
  const check = async (where: string) => {
    const input = (await snap(page)).input;
    if (JSON.stringify(input) !== JSON.stringify(neutral))
      stuck.push(`${where}: ${JSON.stringify(input)}`);
  };
  for (let i = 0; i < 10; i++) {
    await press(page, i ? "リトライ" : "滑走をはじめる", true);
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    // A held pad cut off by the system (pointercancel) lets go; the run goes on.
    const pad = (await page.getByTestId("cross-pad").boundingBox())!;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { id: 1, x: pad.x + pad.width * 0.15, y: pad.y + pad.height / 2 },
      ],
    });
    await expect
      .poll(async () => (await snap(page)).input.steer)
      .toBeLessThan(0);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchCancel",
      touchPoints: [],
    });
    await expect.poll(async () => (await snap(page)).input.steer).toBe(0);
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    await check(`run ${i} cancel`);
    await press(page, "一時停止", true);
    await expect(game(page)).toHaveAttribute("data-phase", "paused");
    // Rotation, both ways, while paused and while riding.
    await page.setViewportSize({ width: 844, height: 390 });
    await check(`run ${i} landscape`);
    await press(page, "滑走を再開", true);
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(game(page)).toHaveAttribute("data-phase", "paused");
    await check(`run ${i} portrait`);
    // Quality: Lite on odd runs, back to Auto on even ones and the last, so
    // the scene measured afterwards has the same quality as before.
    await openSettings(page);
    await page
      .getByLabel("画質")
      .selectOption(i % 2 && i < 9 ? "lite" : "auto");
    await press(page, "滑走を再開", true);
    await expect(game(page)).toHaveAttribute("data-phase", "skiing");
    await finish(page);
    await expect(game(page)).toHaveAttribute("data-phase", "finished");
    await check(`run ${i} finish`);
  }
  for (let i = 0; i < 5; i++) await revisit();
  const after = await measure();
  await writeFile(
    `${artifactRoot}/leak.json`,
    JSON.stringify(
      {
        environment:
          "headless Chromium, software WebGL, 390x844 emulated touch",
        steps:
          "warm-up run and revisit, then 10 runs (pointercancel, rotation both ways, quality lite/auto, finish), then 5 revisits",
        before,
        after,
        stuck,
      },
      null,
      1,
    ),
  );
  expect(stuck).toEqual([]);
  expect(errors).toEqual([]);
  // The same scene comes back with the same GPU resources.
  expect(after.geometries).toBe(before.geometries);
  expect(after.textures).toBe(before.textures);
  expect(after.canvases).toBe(1);
  // Only the live visit may hold an open audio context.
  expect(after.audio.filter((s) => s !== "closed").length).toBeLessThanOrEqual(1);
  // DOM nodes, listeners and the JS heap stay flat across the session.
  expect(after.nodes - before.nodes).toBeLessThan(200);
  expect(after.listeners - before.listeners).toBeLessThan(20);
  expect(after.heapMB - before.heapMB).toBeLessThan(8);
});
