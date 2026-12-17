import { expect, test, type Page } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { TestAPI } from "../../src/experiments/white-descent/use-descent";
declare global {
  interface Window {
    __WHITE_DESCENT__?: TestAPI;
    trialMeters: { context: AudioContext; meter: AnalyserNode }[];
  }
}
const root = join(
  process.env.WD_ARTIFACT_ROOT ?? "validation-artifacts/standalone",
  "trial-media",
);
const route = "#/experiments/white-descent/trial";
test.use({ trace: "off" });
test.beforeAll(async () => {
  await mkdir(root, { recursive: true });
});
const save = (name: string, data: unknown) =>
  writeFile(
    join(root, name + ".json"),
    JSON.stringify({ runId: process.env.WD_RUN_ID, data }, null, 2) + "\n",
  );
function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("requestfailed", (req) => errors.push(req.url()));
  return errors;
}
const shot = (page: Page, name: string) =>
  page.screenshot({ path: join(root, name + ".png") });

// Diagnostics only. Tap the audio output in parallel without replacing playback.
test("same clock and inputs isolate three presentation effects and their combination", async ({
  context,
}) => {
  test.setTimeout(300000);
  await context.addInitScript(() => {
    window.trialMeters = [];
    const gain = GainNode.prototype;
    const connect = gain.connect;
    gain.connect = function (this: GainNode, ...args: unknown[]) {
      if (args[0] === this.context.destination) {
        const meter = this.context.createAnalyser();
        Reflect.apply(connect, this, [meter]);
        window.trialMeters.push({
          context: this.context as AudioContext,
          meter,
        });
      }
      return Reflect.apply(connect, this, args);
    } as typeof connect;
  });
  const data = [];
  for (const variant of [
    "B0",
    "A",
    "B",
    "spray",
    "sound",
    "camera",
    "C",
    "low",
  ]) {
    const page = await context.newPage();
    const errors = errorsOf(page);
    await page.setViewportSize({ width: 960, height: 600 });
    await page.goto(
      "./?wdTrial=" + (variant === "low" ? "C" : variant) + route,
    );
    await page.locator("canvas").waitFor();
    await page.evaluate(() => window.__WHITE_DESCENT__!.clock("manual"));
    if (variant === "low") await page.getByLabel("低モーション").check();
    expect(await page.evaluate(() => window.trialMeters.length)).toBe(0);
    await page.getByRole("button", { name: "滑走をはじめる" }).click();
    const state = await page.evaluate(() => {
      const api = window.__WHITE_DESCENT__!;
      api.setInput({ steer: 0.26, tuck: true, brake: false });
      api.stepTicks(350);
      api.setInput({ steer: -0.26, tuck: true, brake: false });
      api.stepTicks(100);
      return api.snapshot();
    });
    await expect(page.locator("canvas")).toHaveAttribute(
      "data-render-tick",
      "450",
    );
    const meters = () =>
      page.evaluate(() =>
        window.trialMeters.map(({ context, meter }) => {
          const pcm = new Float32Array(1024);
          meter.getFloatTimeDomainData(pcm);
          return {
            state: context.state,
            rms: Math.sqrt(pcm.reduce((a, x) => a + x * x, 0) / pcm.length),
          };
        }),
      );
    const sounding = ["sound", "C", "low"].includes(variant);
    if (sounding)
      await expect
        .poll(async () => (await meters())[0]?.rms)
        .toBeGreaterThan(0.001);
    const audio = await meters();
    expect(audio.length).toBe(sounding ? 2 : 0);
    const view = await page
      .locator("canvas")
      .evaluate((el) => ({
        fov: Number(el.dataset.fov),
        spray: Number(el.dataset.spray),
        resolution: el.dataset.resolution,
        drawCalls: el.dataset.drawCalls,
      }));
    await shot(page, variant);
    if (["spray", "sound", "camera", "C"].includes(variant))
      expect(state).toEqual(data[0].state);
    if (variant === "low") {
      expect(view.fov).toBe(62);
      expect(view.spray).toBe(0);
    }
    if (variant === "sound") {
      // An OS rejection must still leave both output gains at zero.
      await page.evaluate(() => {
        AudioContext.prototype.suspend = () => Promise.reject(Error("denied"));
      });
      await page.getByRole("button", { name: "ミュート" }).click();
      await page.evaluate(() => window.__WHITE_DESCENT__!.stepTicks(1));
      await expect.poll(async () => (await meters()).map((m) => m.rms))
        .toEqual([0, 0]);
    }
    if (variant === "C") {
      const toggle = page.getByRole("button", { name: "ミュート" });
      await toggle.click();
      await expect
        .poll(async () => (await meters())[0].state)
        .toBe("suspended");
      await toggle.click();
      await expect
        .poll(async () => (await meters())[0].rms)
        .toBeGreaterThan(0.001);
      await page.getByRole("button", { name: "一時停止" }).click();
      await expect
        .poll(async () => (await meters())[0].state)
        .toBe("suspended");
      await page.getByRole("button", { name: "滑走を再開" }).click();
      await expect
        .poll(async () => (await meters())[0].rms)
        .toBeGreaterThan(0.001);
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", {
          value: true,
          configurable: true,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await expect
        .poll(async () => (await meters())[0].state)
        .toBe("suspended");
    }
    expect(errors).toEqual([]);
    data.push({ variant, state, view, audio, errors });
    await page.close();
  }
  await save("effects", data);
  const [base, , , spray, sound, camera, all] = data;
  expect(spray.view.spray).toBeGreaterThan(base.view.spray);
  expect(spray.view.fov).toEqual(base.view.fov);
  expect(sound.view.fov).toEqual(base.view.fov);
  expect(sound.view.spray).toEqual(base.view.spray);
  expect(camera.view.spray).toEqual(base.view.spray);
  expect(camera.view.fov).toBeGreaterThan(base.view.fov);
  expect(all.view.fov).toEqual(camera.view.fov);
  expect(all.view.spray).toEqual(spray.view.spray);
});

for (const [width, height] of [
  [390, 844],
  [820, 1180],
  [1280, 720],
]) {
  test(
    "real trial, retry, rating and switch " + width,
    async ({ browser }, info) => {
      test.setTimeout(400000);
      const touch = width !== 1280;
      const ctx = await browser.newContext({
        baseURL: info.project.use.baseURL,
        viewport: { width, height },
        hasTouch: touch,
      });
      const page = await ctx.newPage(),
        errors = errorsOf(page);
      const press = async (name: string) => {
        const b = page.getByRole("button", { name, exact: true });
        if (touch) await b.tap();
        else await b.click();
      };
      const phase = (p: string) =>
        expect(page.getByTestId("white-descent")).toHaveAttribute(
          "data-phase",
          p,
          { timeout: 90000 },
        );
      const snapshot = () =>
        page.evaluate(() => window.__WHITE_DESCENT__!.snapshot());
      const logs = [];
      try {
        await page.goto("./" + route);
        await page.locator("canvas").waitFor();
        await shot(page, "ready-" + width);
        await press("端末・順序設定");
        await page.getByLabel("順序シード").fill("49215");
        if (width === 820) await page.getByLabel("順序を反転").check();
        await press("設定を保存");
        await page.locator("canvas").waitFor();
        await press("滑走をはじめる");
        await phase("skiing");
        await expect.poll(async () => (await snapshot()).z).toBeGreaterThan(4);
        if (touch) {
          const cdp = await ctx.newCDPSession(page);
          const point = async (name: string, id: number) => {
            const b = await (
              id === 1
                ? page.getByTestId("steering-stick")
                : page.getByRole("button", { name, exact: true })
            ).boundingBox();
            return {
              id,
              x: b!.x + b!.width * (id === 1 ? 0.78 : 0.5),
              y: b!.y + b!.height * 0.5,
            };
          };
          const stick = await point("", 1);
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [stick],
          });
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [stick, await point("ブレーキ", 2)],
          });
          const input = (await snapshot()).input;
          expect(input.brake && input.steer > 0.5).toBe(true);
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchCancel",
            touchPoints: [],
          });
          await phase("paused");
          expect((await snapshot()).input).toEqual({
            steer: 0,
            tuck: false,
            brake: false,
          });
          await press("滑走を再開");
          await phase("skiing");
          await page.setViewportSize({ width: height, height: width });
          await phase("paused");
          await press("滑走を再開");
          await phase("skiing");
          await page.setViewportSize({ width, height });
          await phase("paused");
        } else {
          await page.keyboard.down("KeyA");
          await expect.poll(async () => (await snapshot()).x).toBeLessThan(-1);
          await page.keyboard.up("KeyA");
          await page.keyboard.press("Escape");
          await phase("paused");
        }
        await press("リトライ");
        for (let i = 1; i <= (width === 390 ? 4 : 1); i++) {
          await phase("skiing");
          await expect(page.locator(".wd-pass")).toContainText("0" + i);
          await expect(
            page.getByText(/基準|切り返しの応答|ターンの速度維持|AI推奨/),
          ).toHaveCount(0);
          if (i === 1) await shot(page, "ski-" + width);
          await phase("finished");
          const end = await snapshot();
          expect(end.z).toBe(360);
          expect(end.finishCount).toBe(1);
          logs.push({ number: i, end });
          if (i === 1) {
            await shot(page, "finish-" + width);
            await press("もう一本 ↻");
            await phase("skiing");
            expect((await snapshot()).z).toBeLessThan(80);
            await phase("finished");
          }
          await expect(page.getByRole("button", { name: "ミュート" })).toBeDisabled();
          await press("評価へ");
          if (i === 1) await shot(page, "ratings-" + width);
          const groups = page.getByRole("group");
          await expect(groups).toHaveCount(5);
          for (const g of await groups.all()) {
            const radio = g.getByRole("radio", { name: "3", exact: true });
            if (touch) await radio.tap();
            else await radio.check();
          }
          await press(i === 4 ? "評価を完了" : "次の番号へ");
          if (i < 4) {
            await phase("ready");
            await page.locator("canvas").waitFor();
            await press("滑走をはじめる");
            await phase("skiing");
            await expect(page.locator(".wd-pass")).toContainText("0" + (i + 1));
          }
        }
        if (width === 390) {
          const exportResult = async () =>
            JSON.parse(
              decodeURIComponent(
                (await page.locator("a[download]").getAttribute("href"))!.split(
                  ",",
                )[1],
              ),
            );
          await expect(page.locator("a[download]")).toBeVisible();
          const notes = await exportResult();
          expect(notes.order).toBeUndefined();
          expect(notes.ratings.map((r: { runs: number }) => r.runs)).toEqual([
            3, 1, 1, 1,
          ]);
          await press("全端末の試遊を終えて対応表を開く");
          expect(new Set((await exportResult()).order).size).toBe(4);
        }
        expect(errors).toEqual([]);
        await save("real-" + width, { logs, errors });
      } finally {
        await ctx.close();
      }
    },
  );
}
