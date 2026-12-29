import { expect, test } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { TestAPI } from "../../src/experiments/white-descent/use-descent";
declare global {
  interface Window {
    __WHITE_DESCENT__?: TestAPI;
  }
}
const root = join(
  process.env.WD_ARTIFACT_ROOT ?? "validation-artifacts/carving",
  "browser",
  "carving",
);
test.beforeAll(async () => {
  await mkdir(root, { recursive: true });
});
for (const [width, height] of [
  [1280, 720],
  [390, 844],
  [820, 1180],
]) {
  test(`real multi-input carved jump ${width}`, async ({ browser }, info) => {
    const touch = width !== 1280;
    const context = await browser.newContext({
      baseURL: info.project.use.baseURL,
      viewport: { width, height },
      hasTouch: touch,
      recordVideo: {
        dir: join(root, "takes"),
        size: {
          width: Math.floor((width * 0.75) / 2) * 2,
          height: Math.floor((height * 0.75) / 2) * 2,
        },
      },
    });
    const page = await context.newPage(),
      video = page.video()!;
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    const snapshot = () =>
      page.evaluate(() => window.__WHITE_DESCENT__!.snapshot());
    const frames = [];
    try {
      await page.goto("./#/experiments/white-descent");
      await page.getByTestId("wd-ready").press("Enter");
      // Phones fold the settings under 「滑走設定」 (#152).
      const box = page.locator(".wd-settings-box");
      if (!(await box.evaluate((d) => (d as HTMLDetailsElement).open)))
        await box.locator(":scope > summary").click();
      const expert = width !== 390;
      if (expert) await page.getByLabel("操作方式").selectOption("expert");
      // This test drives the stick and separate pedals.
      if (touch) await page.getByLabel("ハンドル").selectOption("horizontal");
      const start = page.getByRole("button", { name: "滑走をはじめる" });
      if (touch) await start.tap();
      else await start.click();
      // #151: the full course counts 3-2-1 before the run starts.
      await expect
        .poll(async () => (await snapshot()).phase)
        .toBe("skiing");
      await expect
        .poll(async () => (await snapshot()).speed)
        .toBeGreaterThan(9);
      const cdp = await context.newCDPSession(page);
      const points: { id: number; x: number; y: number }[] = [];
      const add = async (name: string) => {
        const b = (await (
          name === "stick"
            ? page.getByTestId("steering-stick")
            : page.getByRole("button", { name, exact: true })
        ).boundingBox())!;
        expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
        expect(b.x + b.width).toBeLessThanOrEqual(width);
        expect(b.y + b.height).toBeLessThanOrEqual(height);
        points.push({
          id: points.length + 1,
          x: b.x + b.width * (name === "stick" ? 0.82 : 0.5),
          y: b.y + b.height * 0.5,
        });
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: points,
        });
      };
      if (touch) {
        await add("stick");
        if (expert) await add("エッジ");
      } else {
        await page.keyboard.down("KeyD");
        await page.keyboard.down("ShiftLeft");
      }
      await expect
        .poll(async () => (await snapshot()).edgeAngle)
        .toBeGreaterThan(0.45);
      const turn = await snapshot();
      expect(turn.input.steer).toBeGreaterThan(0.7);
      if (expert) expect(turn.input.edge).toBe(1);
      frames.push(turn);
      await page.screenshot({ path: join(root, `turn-${width}.png`) });
      if (touch) await add("ジャンプ");
      else await page.keyboard.down("Space");
      await page.waitForFunction(
        () => window.__WHITE_DESCENT__!.snapshot().airTime > 0.15,
      );
      const flight = await snapshot();
      expect(flight.grounded).toBe(false);
      expect(flight.input.jump).toBeTruthy();
      expect(flight.input.steer).toBeGreaterThan(0.7);
      frames.push(flight);
      await page.screenshot({ path: join(root, `jump-${width}.png`) });
      if (touch)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
      else
        for (const key of ["Space", "KeyD", "ShiftLeft"])
          await page.keyboard.up(key);
      await expect.poll(async () => (await snapshot()).landings).toBe(1);
      frames.push(await snapshot());
      await expect
        .poll(async () => (await snapshot()).speed)
        .toBeGreaterThan(6);
      if (touch) {
        points.length = 0;
        await add("stick");
        await add("ブレーキ");
        const braking = await snapshot();
        expect(braking.input.brake).toBe(true);
        expect(braking.input.steer).toBeGreaterThan(0.7);
        frames.push(braking);
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchCancel",
          touchPoints: [],
        });
        // The system took the touches: every control lets go, the run goes on.
        await expect
          .poll(async () => (await snapshot()).input)
          .toEqual({ steer: 0, tuck: false, brake: false });
        await expect(page.getByTestId("white-descent")).toHaveAttribute(
          "data-phase",
          "skiing",
        );
        await page
          .getByRole("button", { name: "一時停止", exact: true })
          .tap();
      } else await page.keyboard.press("Escape");
      await expect(page.getByTestId("white-descent")).toHaveAttribute(
        "data-phase",
        "paused",
      );
      expect((await snapshot()).input).toEqual({
        steer: 0,
        tuck: false,
        brake: false,
      });
      expect(errors).toEqual([]);
      await writeFile(
        join(root, `real-${width}.json`),
        JSON.stringify(
          { runId: process.env.WD_RUN_ID, width, height, errors, frames },
          null,
          2,
        ),
      );
    } finally {
      await context.close();
      await video.saveAs(join(root, `real-${width}.webm`));
    }
  });
}
test("matched candidate and camera frames at the same mid-carve tick", async ({
  context,
}) => {
  const frames = [];
  for (const [model, low] of [
    ["relaxation", false],
    ["sidecut", false],
    ["sidecut", true],
  ] as const) {
    // A hash-only navigation can preserve the previous manual-clock session.
    const page = await context.newPage();
    await page.goto(
      `./?wdSeed=147&wdModel=${model}#/experiments/white-descent`,
    );
    await page.getByRole("button", { name: "滑走をはじめる" }).waitFor();
    await page.getByTestId("wd-ready").press("Enter");
    if (low) await page.getByLabel("低モーション").check();
    await page.evaluate(() => window.__WHITE_DESCENT__!.clock("manual"));
    await page.getByRole("button", { name: "滑走をはじめる" }).click();
    const state = await page.evaluate(() => {
      const api = window.__WHITE_DESCENT__!;
      api.setInput({ steer: 0, tuck: true, brake: false });
      api.stepTicks(1320);
      api.setInput({ steer: 0.84, tuck: true, brake: false });
      api.stepTicks(100);
      return api.snapshot();
    });
    expect(state.options.model).toBe(model);
    expect(state.tick).toBe(1420);
    await expect(page.getByTestId("wd-speed")).toHaveText(
      String(Math.round(state.speed * 3.6)),
    );
    // The speed is React's, the view is the scene's: on a busy machine the
    // text can be there before the steps are drawn.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    const canvas = page.getByTestId("white-descent").locator("canvas");
    const fov = Number(await canvas.getAttribute("data-fov"));
    expect(Math.abs(fov - (low ? 62 : 55 + state.speed * 0.56))).toBeLessThan(
      0.05,
    );
    expect(state.options.lowMotion).toBe(low);
    frames.push({ state, fov });
    await page.screenshot({
      path: join(root, model + (low ? "-low" : "") + ".png"),
    });
    await page.close();
  }
  expect(frames[1].state.position).toEqual(frames[2].state.position);
  await writeFile(
    join(root, "camera.json"),
    JSON.stringify({ runId: process.env.WD_RUN_ID, frames }, null, 2),
  );
});
