import { test, expect, type Page, type Locator } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { TestAPI } from "../../src/experiments/white-descent/use-descent";
declare global {
  interface Window {
    __WHITE_DESCENT__?: TestAPI;
    buses: { context: AudioContext; meter: AnalyserNode }[];
  }
}
const dir = join(
  process.env.WD_ARTIFACT_ROOT ?? "validation-artifacts/standalone",
  "feedback-media",
);
const url = "./#/experiments/white-descent/trial-plus";
const save = (name: string, data: unknown) =>
  writeFile(
    join(dir, name + ".json"),
    JSON.stringify({ runId: process.env.WD_RUN_ID, data }, null, 2) + "\n",
  );
const shot = (page: Page, name: string) =>
  page.screenshot({ path: join(dir, name + ".png"), scale: "css" });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const tap = (page: Page, name: string) => button(page, name).tap();
function observe(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("requestfailed", (r) => errors.push(r.url()));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}
test.use({ trace: "off" });
test.beforeAll(async () => {
  await mkdir(dir, { recursive: true });
});

for (const [width, height] of [
  [390, 844],
  [1180, 820],
]) {
  test(
    "same tick sky and frame intervals " + width,
    async ({ browser }, info) => {
      test.setTimeout(240000);
      const ctx = await browser.newContext({
        baseURL: info.project.use.baseURL,
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2,
        viewport: { width, height },
      });
      const data = [];
      try {
        for (const sky of ["classic", "blue", "sunrise"]) {
          const page = await ctx.newPage(),
            errors = observe(page);
          await page.goto(url);
          await tap(page, "操作・空・音の設定");
          await page.locator("select[name=sky]").selectOption(sky);
          await page.locator("select[name=music]").selectOption("0");
          await tap(page, "設定を保存");
          await page.locator("canvas").waitFor();
          await page.evaluate(() => window.__WHITE_DESCENT__!.clock("manual"));
          await tap(page, "滑走をはじめる");
          const state = await page.evaluate(() => {
            const a = window.__WHITE_DESCENT__!;
            a.setInput({ steer: 0.26, tuck: true, brake: false });
            a.stepTicks(350);
            a.setInput({ steer: -0.26, tuck: true, brake: false });
            a.stepTicks(100);
            return a.snapshot();
          });
          await expect(page.locator("canvas")).toHaveAttribute(
            "data-render-tick",
            "450",
          );
          const perf = await page.evaluate(async () => {
            const canvas = document.querySelector("canvas")!;
            let last = 0;
            const intervals = [];
            for (let i = 0; i < 24; i++) {
              const now = await new Promise<number>((resolve) =>
                requestAnimationFrame(resolve),
              );
              if (i >= 4) intervals.push(now - last);
              last = now;
            }
            return {
              fov: canvas.dataset.fov,
              scale: canvas.dataset.resolution,
              width: canvas.width,
              height: canvas.height,
              calls: canvas.dataset.drawCalls,
              intervals,
            };
          });
          // A missing sky also satisfies an upper bound on draw calls.
          // Read the displayed frame outside the timing window, away from HUD.
          const png = await shot(page, sky + "-" + width);
          const pixels = await page.evaluate(async (encoded) => {
            const bytes = Uint8Array.from(atob(encoded), (c) =>
              c.charCodeAt(0),
            );
            const frame = await createImageBitmap(
              new Blob([bytes], { type: "image/png" }),
            );
            const { width: w, height: h } = frame;
            const ctx = new OffscreenCanvas(w, h).getContext("2d")!;
            ctx.drawImage(frame, 0, 0);
            frame.close();
            const red = (x: number, y: number) =>
              ctx.getImageData(x * w, y * h, 1, 1).data[0];
            let light = 0;
            for (let i = 0; i < 20; i++) {
              const x = (w < h ? 0.26 : 0.62) + i / 100;
              light = Math.max(light, red(x, w < h ? 0.104 : 0.145));
            }
            return { zenith: red(0.4, 0.006), lower: red(0.4, 0.16), light };
          }, png.toString("base64"));
          console.log({ sky, pixels, calls: perf.calls });
          if (data.length) {
            expect(pixels.lower - pixels.zenith).toBeGreaterThan(35);
            if (sky === "sunrise")
              expect(pixels.light).toBeGreaterThan(data[1].pixels.light + 70);
            expect(state).toEqual(data[0].state);
            expect(perf.fov).toEqual(data[0].perf.fov);
            expect(perf.scale).toEqual(data[0].perf.scale);
            expect(Number(perf.calls)).toBe(Number(data[0].perf.calls) + 1);
          }

          expect(errors).toEqual([]);
          data.push({ sky, state, perf, pixels, errors });
          await page.close();
        }
        await save("sky-" + width, data);
      } finally {
        await ctx.close();
      }
    },
  );
}

async function rect(locator: Locator) {
  const b = await locator.boundingBox();
  expect(b).toBeTruthy();
  return b!;
}
async function installMeter(page: Page) {
  await page.addInitScript(() => {
    window.buses = [];
    const connect = GainNode.prototype.connect;
    GainNode.prototype.connect = function (this: GainNode, ...args: unknown[]) {
      if (args[0] === this.context.destination) {
        const meter = this.context.createAnalyser();
        Reflect.apply(connect, this, [meter]);
        window.buses.push({ context: this.context as AudioContext, meter });
      }
      return Reflect.apply(connect, this, args);
    } as typeof connect;
  });
}
const audio = (page: Page) =>
  page.evaluate(() =>
    window.buses.map(({ context, meter }) => {
      const a = new Float32Array(1024);
      meter.getFloatTimeDomainData(a);
      return {
        state: context.state,
        rms: Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length),
      };
    }),
  );
for (const [width, height] of [
  [390, 844],
  [820, 1180],
]) {
  test(
    "real cross gestures, interruption, music and retry " + width,
    async ({ browser }, info) => {
      test.setTimeout(500000);
      const ctx = await browser.newContext({
        baseURL: info.project.use.baseURL,
        isMobile: true,
        hasTouch: true,
        viewport: { width, height },
      });
      try {
        const page = await ctx.newPage(),
          errors = observe(page);
        const cdp = await ctx.newCDPSession(page);
        const read = () =>
          page.evaluate(() => window.__WHITE_DESCENT__!.snapshot());
        const phase = (p: string) =>
          expect(page.getByTestId("white-descent")).toHaveAttribute(
            "data-phase",
            p,
            { timeout: 100000 },
          );
        const records: unknown[] = [];
        const press = (name: string) => tap(page, name);
        const pad = page.getByTestId("cross-pad");
        await installMeter(page);
        await page.goto(url);
        await page.locator("canvas").waitFor();
        await shot(page, "ready-" + width);
        await press("操作・空・音の設定");
        await expect(button(page, "BGM切替")).toBeDisabled();
        await page.getByLabel("順序シード").fill("79152");
        if (width === 820) await page.getByLabel(/上級操作/).check();
        await press("設定を保存");
        await page.locator("canvas").waitFor();
        expect(await audio(page)).toHaveLength(0);
        await press("滑走をはじめる");
        await phase("skiing");
        await expect(button(page, "前傾")).toHaveCount(0);
        await expect(button(page, "ブレーキ")).toHaveCount(0);
        await expect
          .poll(async () => (await audio(page))[2]?.rms)
          .toBeGreaterThan(0.001);
        records.push({ playing: await audio(page) });
        const checkLayout = async () => {
          const p = await rect(pad),
            jump = await rect(button(page, "ジャンプ")),
            hud = await rect(page.locator(".wd-instruments"));
          const viewport = page.viewportSize()!;
          for (const b of [
            p,
            jump,
            await rect(button(page, "一時停止")),
            await rect(button(page, "ミュート")),
          ]) {
            expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
            expect(
              b.x >= 0 &&
                b.y >= 0 &&
                b.x + b.width <= viewport.width + 0.1 &&
                b.y + b.height <= viewport.height + 0.1,
            ).toBe(true);
          }
          expect(p.width * 0.31).toBeGreaterThanOrEqual(44);
          expect(p.x + p.width).toBeLessThan(jump.x);
          expect(hud.y + hud.height).toBeLessThan(p.y);
          records.push({ viewport, p, jump, hud });
        };
        await checkLayout();
        const r = await rect(pad);
        const at = (x: number, y: number) => ({
          id: 1,
          x: r.x + r.width * (0.5 + 0.36 * x),
          y: r.y + r.height * (0.5 + 0.36 * y),
        });
        const point = async (name: string, id: number) => {
          const b = await rect(button(page, name));
          return { id, x: b.x + b.width * 0.5, y: b.y + b.height * 0.5 };
        };
        type Finger = ReturnType<typeof at>;
        const send = (
          type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel",
          touchPoints: Finger[],
        ) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
        // CDP can acknowledge a move before the compositor delivers its pointer event.
        // Wait for the actual coordinate, independently of the game's input decoder.
        await pad.evaluate((node) =>
          node.addEventListener("pointermove", (event) => {
            const e = event as PointerEvent;
            node.setAttribute(
              "data-observed-point",
              Math.round(e.clientX) + "," + Math.round(e.clientY),
            );
          }),
        );
        const move = async (x: number, y: number) => {
          const target = at(x, y);
          await send("touchMove", [target]);
          await expect(pad).toHaveAttribute(
            "data-observed-point",
            Math.round(target.x) + "," + Math.round(target.y),
          );
          const { input } = await read();
          records.push({ x, y, input });
          expect(input.brake && input.tuck).toBe(false);
          return input;
        };
        await send("touchStart", [at(0, -0.9)]);
        expect((await read()).input.tuck).toBe(true);
        const turn = await move(0.57, -0.65);
        expect(turn.tuck && turn.steer > 0.4 && turn.steer < 0.8).toBe(true);
        await shot(page, "diagonal-" + width);
        const reversal = await move(-0.8, 0.48);
        expect(reversal.steer < 0 && !reversal.brake && !reversal.tuck).toBe(
          true,
        );
        const stop = await move(-0.58, 0.76);
        expect(stop.brake && stop.steer < 0).toBe(true);
        expect((await move(-0.58, 0.49)).brake).toBe(true);
        const empty = { steer: 0, tuck: false, brake: false };
        expect(await move(0, 0)).toEqual(empty);
        await move(1.46, -0.6);
        expect((await read()).input.steer).toBe(1);
        await send("touchEnd", []);
        expect((await read()).input).toEqual(empty);
        await send("touchStart", [at(-0.5, -0.65)]);
        const fingers = [at(-0.5, -0.65), await point("ジャンプ", 2)];
        await send("touchStart", fingers);
        if (width === 820)
          await send("touchStart", [...fingers, await point("エッジ", 3)]);
        await expect.poll(async () => (await read()).input.jump).toBe(true);
        const combo = (await read()).input;
        expect(combo.tuck && combo.jump && combo.steer < 0).toBe(true);
        if (width === 820) expect(combo.edge).toBe(1);
        records.push({ combo });
        await send("touchCancel", []);
        const paused = async () => {
          await phase("paused");
          expect((await read()).input).toEqual(empty);
          await expect
            .poll(async () => (await audio(page))[2]?.state)
            .toBe("suspended");
        };
        await paused();
        await press("滑走を再開");
        await press("BGM切替");
        await expect
          .poll(async () => (await audio(page))[2].rms)
          .toBeLessThan(0.0001);
        await expect
          .poll(async () => (await audio(page))[0].rms)
          .toBeGreaterThan(0.001);
        records.push({ musicOff: await audio(page) });
        await press("BGM切替");
        await expect
          .poll(async () => (await audio(page))[2].rms)
          .toBeGreaterThan(0.001);
        await press("ミュート");
        await expect
          .poll(async () => (await audio(page))[2].state)
          .toBe("suspended");
        records.push({ muted: await audio(page) });
        await press("ミュート");
        await send("touchStart", [at(-0.7, 0.88)]);
        await page.setViewportSize({ width: height, height: width });
        // Verify release while still touching. Resizing removes the captured
        // pad, but CDP keeps this contact active until its physical lift.
        await paused();
        await send("touchEnd", []);
        await press("滑走を再開");
        await checkLayout();
        await shot(page, "landscape-" + width);
        await page.evaluate(() => window.dispatchEvent(new Event("blur")));
        await paused();
        await press("滑走を再開");
        await page.evaluate(() => {
          Object.defineProperty(document, "hidden", {
            value: true,
            configurable: true,
          });
          document.dispatchEvent(new Event("visibilitychange"));
          Reflect.deleteProperty(document, "hidden");
        });
        await paused();
        await press("リトライ");
        await phase("skiing");
        await expect
          .poll(async () => (await audio(page))[2].rms)
          .toBeGreaterThan(0.001);
        expect(await audio(page)).toHaveLength(3);
        await phase("finished");
        await expect
          .poll(async () => (await audio(page))[2].state)
          .toBe("suspended");
        await press("もう一本 ↻");
        await phase("skiing");
        expect((await read()).z).toBeLessThan(80);
        expect(await audio(page)).toHaveLength(3);
        const afterRetry = await rect(pad);
        await send("touchStart", [
          {
            id: 1,
            x: afterRetry.x + afterRetry.width / 2,
            y: afterRetry.y + afterRetry.height * 0.18,
          },
        ]);
        expect((await read()).input.tuck).toBe(true);
        await phase("finished");
        expect((await read()).input).toEqual(empty);
        // On a landscape tablet the rating button is directly below the
        // original contact. A compatibility click here would start trial 01.
        await send("touchEnd", []);
        await expect(page.locator(".wd-pass")).toContainText("フリー滑走");
        await expect(button(page, "この設定で4本を評価")).toBeVisible();
        await press("操作・空・音の設定");
        await expect(
          page.getByRole("heading", { name: "試遊の設定" }),
        ).toBeVisible();
        await expect(button(page, "BGM切替")).toBeDisabled();
        await page.locator("select[name=steering]").selectOption("horizontal");
        await press("設定を保存");
        await expect
          .poll(async () => (await audio(page))[2].state)
          .toBe("closed");
        await press("滑走をはじめる");
        await expect(button(page, "前傾")).toBeVisible();
        await expect(button(page, "ブレーキ")).toBeVisible();
        await shot(page, "horizontal-" + width);
        await press("一時停止");
        expect(errors).toEqual([]);
        await save("gestures-" + width, {
          records,
          errors,
          final: await audio(page),
        });
      } finally {
        await ctx.close();
      }
    },
  );
}

test("162 settings are locked and exported separately through four real rides", async ({
  browser,
}, info) => {
  test.setTimeout(450000);
  const ctx = await browser.newContext({
    baseURL: info.project.use.baseURL,
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await ctx.newPage(),
      errors = observe(page);
    const press = (name: string) => tap(page, name);
    await installMeter(page);
    await page.goto(url);
    await press("操作・空・音の設定");
    await page.getByLabel("順序シード").fill("27019");
    await page.getByLabel("順序を反転").check();
    await page.locator("select[name=sky]").selectOption("blue");
    await press("設定を保存");
    await press("この設定で4本を評価");
    const notes = [];
    for (let i = 1; i <= 4; i++) {
      await expect(page.locator(".wd-pass")).toContainText("0" + i + " / 04");
      await expect(button(page, "操作・空・音の設定")).toHaveCount(0);
      await expect(button(page, "BGM切替")).toHaveCount(0);
      await expect(page.locator("a[download]")).toHaveCount(0);
      await page.locator("canvas").waitFor();
      await press("滑走をはじめる");
      await expect(page.getByTestId("cross-pad")).toBeVisible();
      await expect
        .poll(
          async () =>
            (await audio(page)).filter(
              (b) => b.state === "running" && b.rms > 0.0002,
            ).length,
        )
        .toBeGreaterThan(0);
      if (i === 1) {
        await press("ミュート");
        await press("ミュート");
      }
      await expect(page.getByTestId("white-descent")).toHaveAttribute(
        "data-phase",
        "finished",
        { timeout: 90000 },
      );
      const end = await page.evaluate(() =>
        window.__WHITE_DESCENT__!.snapshot(),
      );
      expect(end.z).toBe(360);
      await expect
        .poll(async () =>
          (await audio(page)).some((b) => b.state === "running"),
        )
        .toBe(false);
      notes.push({
        i,
        tick: end.tick,
        phase: end.phase,
        buses: await audio(page),
      });
      await press("評価へ");
      for (const group of await page.getByRole("group").all())
        await group.getByRole("radio", { name: "3", exact: true }).tap();
      await press(i === 4 ? "評価を完了" : "次の番号へ");
      await expect
        .poll(async () =>
          (await audio(page)).every((b) => b.state === "closed"),
        )
        .toBe(true);
    }
    const link = page.locator("a[download]");
    await expect(link).toHaveAttribute(
      "download",
      "white-descent-162-27019.json",
    );
    const output = async () =>
      JSON.parse(
        decodeURIComponent((await link.getAttribute("href"))!.split(",")[1]),
      );
    const blind = await output();
    expect(blind.order).toBeUndefined();
    expect(blind.version).toBe(162);
    expect(blind.ratings[0].muteHistory).toEqual([[false, true, false]]);
    expect(blind.reverse).toBe(true);
    expect(blind.seed).toBe(27019);
    expect(blind.ratings).toHaveLength(4);
    expect(blind.edition).toEqual({
      sky: "blue",
      music: 0.1,
      expert: false,
      cross: true,
    });
    await press("全端末の試遊を終えて対応表を開く");
    expect(new Set((await output()).order).size).toBe(4);
    expect(errors).toEqual([]);
    await save("sequence", {
      dummy: true,
      notes,
      edition: blind.edition,
      errors,
    });
  } finally {
    await ctx.close();
  }
});
