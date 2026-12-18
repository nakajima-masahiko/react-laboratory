import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
const [mode = "phone", out = "validation-artifacts/adventure"] =
  process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE_PATH || "/usr/bin/chromium",
});
const pc = mode === "pc",
  repeat = mode === "repeat",
  tablet = mode === "tablet";
const [width, height] = pc
  ? [800, 450]
  : tablet
    ? [820, 640]
    : repeat
      ? [480, 320]
      : [390, 844];
const viewport = { width, height },
  errors = [],
  rides = [];
const c = await b.newContext({
  viewport,
  hasTouch: !pc,
  isMobile: !pc,
  reducedMotion: tablet ? "reduce" : "no-preference",
  ...(!repeat && !pc && !tablet ? { recordVideo: { dir: out, size: viewport } } : {}),
});
const p = await c.newPage(),
  cdp = await c.newCDPSession(p);
const snap = () => p.evaluate(() => window.__WHITE_DESCENT__.snapshot());
const at = (z) =>
  p.waitForFunction((z) => window.__WHITE_DESCENT__.snapshot().z >= z, z, {
    timeout: 150000,
  });
const capture = (name) =>
  p.screenshot({ path: out + "/" + mode + "-" + name + ".jpg", quality: 88 });
const touch = (type, touchPoints) =>
  cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
const button = (name) => p.getByRole("button", { name });
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
try {
  await p.addInitScript(() => {
    const stats = (window.probe = {
      presses: [],
      starts: 0,
      ends: 0,
      peak: 0,
      frames: [],
      maxLive: 0,
      live: 0,
    });
    let last;
    addEventListener(
      "pointerdown",
      () => {
        const s = window.__WHITE_DESCENT__?.snapshot();
        if (s) stats.presses.push([s.tick, s.z]);
      },
      true,
    );
    function frame(t) {
      if (last) stats.frames.push(t - last);
      last = t;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (!this.loop && this.buffer?.duration === 2) {
        stats.starts++;
        for (const v of this.buffer.getChannelData(0))
          stats.peak = Math.max(stats.peak, Math.abs(v));
        // Audio clock per fanfare: start, stop (cancel) and ended are kept apart.
        const ctx = this.context,
          rec = { start: ctx.currentTime, wall: performance.now() };
        (stats.fanfares ??= []).push(rec);
        const stop = this.stop;
        this.stop = (...a) => {
          rec.stop = ctx.currentTime;
          return stop.apply(this, a);
        };
        this.addEventListener("ended", () => {
          stats.ends++;
          rec.ended = ctx.currentTime;
          rec.endedWall = performance.now() - rec.wall;
          rec.state = ctx.state;
        });
        window.wdContext = ctx;
      }
      return start.apply(this, args);
    };
    const proto = WebGL2RenderingContext.prototype;
    for (const name of ["createBuffer", "deleteBuffer"]) {
      const old = proto[name];
      proto[name] = function (...args) {
        stats.live += name === "createBuffer" ? 1 : -1;
        stats.maxLive = Math.max(stats.live, stats.maxLive);
        return old.apply(this, args);
      };
    }
  });
  await p.goto(
    (process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/") +
      "#/experiments/white-descent/play",
  );
  await p.waitForFunction(() => !!window.__WHITE_DESCENT__);
  if(mode==="phone")await p.waitForTimeout(2000);
  if (tablet) {
    await button("ミュート").tap();
    await p.getByLabel("低モーション").check();
  }
  let stats0;
  for (let i = 0; i < (repeat ? 10 : 1); i++) {
    const go = button(i ? /もう一本/ : /滑走をはじめる/);
    if (pc) await go.click();
    else await go.tap();
    await p.waitForFunction(
      () => window.__WHITE_DESCENT__.snapshot().phase === "skiing",
    );
    const log = [];
    const mark = async (name) => {
      const s = await snap();
      log.push([name, s.tick, s.z, s.x, s.jumps, s.input]);
      console.log(mode, i, ...log.at(-1).slice(0, 5));
    };
    let point, jump;
    if (pc) await p.keyboard.down("ArrowUp");
    else {
      const box = await p.getByTestId("cross-pad").boundingBox(),
        j = await p.locator(".wd-jump").boundingBox();
      point = {
        id: 1,
        x: box.x + box.width * (repeat ? 0.84 : tablet ? 0.8 : 0.5),
        y: box.y + box.height * 0.22,
      };
      jump = { id: 2, x: j.x + j.width / 2, y: j.y + j.height / 2 };
      await touch("touchStart", [point]);
    }
    await at(30);
    await mark("input");
    if (repeat) {
      await at(115);
    } else if (tablet) {
      await at(82);
      point.x -= (await p.getByTestId("cross-pad").boundingBox()).width * 0.3;
      await touch("touchMove", [point]);
      await at(96);
      await capture("detour");
    } else if (pc) {
      await at(100);
      await capture("fall");
      await p.waitForFunction(() => window.__WHITE_DESCENT__.snapshot().z < 95);
      await capture("return");
    } else {
      for (const z of [87, 179]) {
        if (!repeat) {
          await at(z - 21);
          await capture("approach" + z);
        }
        await at(z);
        await touch("touchStart", [point, jump]);
        if (!repeat) {
          await at(z + 10);
          await capture("air" + z);
        }
        await at(z + 35);
        await touch("touchEnd", []);
        await touch("touchStart", [point]);
        await mark("jump");
      }
      if (!repeat) {
        await at(242);
        await capture("fox");
      }
    }
    if (!repeat) {
      await at(330);
      await capture("gate");
    }
    await at(360);
    if (!repeat) await capture("finish");
    if (pc) await p.keyboard.up("ArrowUp");
    else await touch("touchEnd", []);
    await button(/もう一本/).waitFor();
    if (!repeat) {
      await p.waitForTimeout(620);
      await capture("turn");
      await p.waitForTimeout(850);
      await capture("win");
      await p.waitForTimeout(1000);
    }
    if (repeat && i === 9) {
      // Judge the last fanfare on the audio clock, not wall time: wait until
      // the context has rendered past its 2 s buffer, then require ended.
      await p.waitForFunction(
        () => {
          const f = window.probe.fanfares.at(-1);
          return f.ended !== undefined || window.wdContext.currentTime > f.start + 2.5;
        },
        null,
        { timeout: 60000 },
      );
      await p.waitForTimeout(200);
      stats0 = await p.evaluate(() => ({
        state: window.wdContext.state,
        time: window.wdContext.currentTime,
      }));
    }
    const s = await snap();
    const stats = await p.evaluate(() => {
      const { frames, ...stats } = window.probe;
      frames.sort((a, b) => a - b);
      const perf = {
        ...stats,
        n: frames.length,
        p50: frames[Math.floor(frames.length * 0.5)],
        p95: frames[Math.floor(frames.length * 0.95)],
      };
      frames.length = 0;
      return perf;
    });
    rides.push({ log, s, stats, ...(stats0 ? { context: stats0 } : {}) });
    console.log(s.time, s.adventure, s.collisions, stats);
    writeFileSync(
      out + "/" + mode + ".json",
      JSON.stringify(
        { mode, viewport, version: b.version(), errors, rides },
        null,
        2,
      ),
    );
    assert.equal(s.finishCount, 1);
    assert.equal(s.adventure.drops, pc ? 1 : 0);
    assert.equal(s.collisions.strikes, 0);
    assert.equal(stats.starts, tablet ? 0 : i + 1);
    assert.equal(s.input.tuck, false);
    if (tablet) assert.ok(s.options.lowMotion && !s.adventure.startled);
    if (!tablet && !pc && !repeat) assert.equal(s.jumps, 2);
    if (repeat && i === 9) {
      assert.equal(stats.ends, 10);
      const f = stats.fanfares;
      assert.ok(f.slice(0, 9).every((x) => x.stop !== undefined && x.ended >= x.stop));
      assert.ok(f[9].stop === undefined && f[9].ended - f[9].start >= 1.99);
      assert.equal(stats0.state, "suspended");
      assert.equal(stats.live, rides[1].stats.live);
    }
    assert.deepEqual(errors, []);
  }
} finally {
  await c.close();
  if (p.video()) await p.video().saveAs(out + "/" + mode + ".webm");
  await b.close();
}
