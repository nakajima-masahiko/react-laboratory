// #163 fanfare lifecycle probe. Usage:
//   URL_BASE=http://127.0.0.1:4197/react-laboratory/ node audio.mjs <scenario> <out-dir>
// scenario: repeat | mute | hidden | leave | retry | negative
// Every AudioContext and AudioBufferSourceNode is tracked individually: start,
// stop, ended (with context time and state), disconnect and context state.
// A fanfare is a one-shot 2 s buffer. "Released" means it either ended
// naturally (ended without stop) or was cancelled (stop -> ended) and has been
// disconnected, and no context is left running after the scenario.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
const [scenario = "repeat", out = "validation-artifacts/audio"] =
  process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const b = await chromium.launch(
  process.env.PW_EXECUTABLE_PATH
    ? { executablePath: process.env.PW_EXECUTABLE_PATH }
    : {},
);
const c = await b.newContext({ viewport: { width: 480, height: 320 } });
const p = await c.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await p.addInitScript(() => {
  const probe = (window.audioProbe = { contexts: [], sources: [], events: [] });
  const now = () => Math.round(performance.now());
  const Native = window.AudioContext;
  window.AudioContext = class extends Native {
    constructor(...a) {
      super(...a);
      const id = probe.contexts.length;
      probe.contexts.push({ id, states: [[now(), this.state]], closed: false });
      this.__id = id;
      this.addEventListener("statechange", () =>
        probe.contexts[id].states.push([now(), this.state, this.currentTime]),
      );
    }
  };
  const S = AudioBufferSourceNode.prototype;
  const log = (src, kind, extra = {}) => {
    const ctx = src.context;
    probe.events.push({
      src: src.__id,
      kind,
      t: now(),
      ctxTime: +ctx.currentTime.toFixed(3),
      state: ctx.state,
      ...extra,
    });
  };
  const wrap = (name, fn) => {
    const old = S[name];
    S[name] = function (...a) {
      fn(this, a);
      return old.apply(this, a);
    };
  };
  wrap("start", (src) => {
    if (src.__id === undefined) {
      src.__id = probe.sources.length;
      const fanfare = !src.loop && src.buffer?.duration === 2;
      probe.sources.push({
        id: src.__id,
        fanfare,
        loop: src.loop,
        duration: src.buffer?.duration,
        ctx: src.context.__id,
        started: true,
        stopped: false,
        ended: false,
        disconnected: false,
      });
      src.addEventListener("ended", () => {
        probe.sources[src.__id].ended = true;
        log(src, "ended");
      });
    }
    log(src, "start");
  });
  wrap("stop", (src) => {
    if (src.__id === undefined) return;
    probe.sources[src.__id].stopped = true;
    log(src, "stop");
  });
  const disconnect = AudioNode.prototype.disconnect;
  AudioNode.prototype.disconnect = function (...a) {
    if (this instanceof AudioBufferSourceNode && this.__id !== undefined) {
      probe.sources[this.__id].disconnected = true;
      log(this, "disconnect");
    }
    return disconnect.apply(this, a);
  };
  const close = Native.prototype.close;
  Native.prototype.close = function (...a) {
    if (this.__id !== undefined) probe.contexts[this.__id].closed = true;
    return close.apply(this, a);
  };
});
const snap = () => p.evaluate(() => window.__WHITE_DESCENT__.snapshot());
const probe = () =>
  p.evaluate(() => {
    const pr = window.audioProbe;
    return JSON.parse(JSON.stringify(pr));
  });
// Reach the finish quickly but through the real sync path: the test API steps
// the engine and calls sync, which is where the product calls finish().
async function ride(first) {
  await p
    .getByRole("button", { name: first ? /滑走をはじめる/ : /もう一本/ })
    .click();
  await p.waitForFunction(
    () => window.__WHITE_DESCENT__.snapshot().phase === "skiing",
  );
  await p.evaluate(() => {
    const api = window.__WHITE_DESCENT__;
    api.clock("manual");
    api.setInput({ steer: 1, tuck: true, brake: false });
    for (let i = 0; i < 400 && api.snapshot().phase === "skiing"; i++)
      api.stepTicks(15);
    api.setInput({ steer: 0, tuck: false, brake: false });
    api.clock("realtime");
  });
  const s = await snap();
  assert.equal(s.phase, "finished", "ride must finish");
  await p.getByRole("button", { name: /もう一本/ }).waitFor();
}
const settle = (ms) => p.waitForTimeout(ms);
const result = { scenario, version: b.version(), checkpoints: [] };
const checkpoint = async (name) => {
  const pr = await probe();
  const fan = pr.sources.filter((s) => s.fanfare);
  result.checkpoints.push({
    name,
    fanfareStarted: fan.length,
    fanfareEnded: fan.filter((s) => s.ended).length,
    fanfareStopped: fan.filter((s) => s.stopped).length,
    fanfareDisconnected: fan.filter((s) => s.disconnected).length,
    contexts: pr.contexts.map((x) => ({
      id: x.id,
      state: x.states.at(-1)[1],
      closed: x.closed,
    })),
  });
  return pr;
};
// A fanfare is released when its ended event fired and it was disconnected.
const unreleased = (pr) =>
  pr.sources.filter((s) => s.fanfare && !(s.ended && s.disconnected));
try {
  await p.goto(base + "#/experiments/white-descent/play");
  await p.waitForFunction(() => !!window.__WHITE_DESCENT__);
  if (scenario === "repeat" || scenario === "retry") {
    for (let i = 0; i < 10; i++) {
      await ride(i === 0);
      // retry: press again 0.4 s into the fanfare; repeat: immediately.
      if (scenario === "retry") await settle(400);
      await checkpoint("ride" + (i + 1));
    }
    await settle(2600);
    const pr = await checkpoint("after-last-fanfare");
    const fan = pr.sources.filter((s) => s.fanfare);
    assert.equal(fan.length, 10, "10 fanfares started");
    assert.deepEqual(unreleased(pr), [], "every fanfare released");
    // Earlier ones are cancelled by the retry, the last ends on its own.
    assert.ok(fan.slice(0, 9).every((s) => s.stopped));
    assert.equal(fan[9].stopped, false, "last fanfare ends naturally");
    // Exactly one context, reused, suspended once idle (not running).
    assert.equal(pr.contexts.length, 1);
    assert.equal(pr.contexts[0].states.at(-1)[1], "suspended");
    // Long-lived loops are only the friction bed and, if any, music.
    const live = pr.sources.filter((s) => !s.ended);
    assert.ok(live.every((s) => s.loop), "only loop sources stay alive");
    assert.ok(live.length <= 2);
  } else if (scenario === "mute" || scenario === "hidden" || scenario === "leave") {
    await ride(true);
    await settle(300);
    if (scenario === "mute") await p.getByRole("button", { name: "ミュート" }).click();
    if (scenario === "hidden") {
      await p.evaluate(() => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
        document.dispatchEvent(new Event("visibilitychange"));
      });
    }
    if (scenario === "leave") await p.evaluate(() => (location.hash = "#/"));
    await settle(400);
    const pr = await checkpoint("after-" + scenario);
    const fan = pr.sources.filter((s) => s.fanfare);
    assert.equal(fan.length, 1);
    assert.ok(fan[0].stopped, scenario + " stops the fanfare at once");
    assert.ok(fan[0].disconnected, "fanfare disconnected");
    // A closed context may drop the ended event; closing frees its nodes.
    if (scenario !== "leave") assert.deepEqual(unreleased(pr), [], "fanfare released");
    const state = pr.contexts[0].states.at(-1)[1];
    if (scenario === "leave") assert.ok(pr.contexts[0].closed && state === "closed");
    else assert.equal(state, "suspended");
  } else if (scenario === "negative") {
    // The checker must flag a fanfare that is never stopped nor disconnected.
    await ride(true);
    await p.evaluate(async () => {
      const ctx = new AudioContext();
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 48000, 24000);
      src.connect(ctx.destination);
      src.start();
      await ctx.suspend(); // a suspended context never reaches ended
    });
    await settle(2600);
    const pr = await checkpoint("negative");
    const bad = unreleased(pr);
    assert.equal(bad.length, 1, "the leaked fanfare is detected");
    result.detected = bad;
  }
  assert.deepEqual(errors, []);
  result.status = "passed";
} catch (e) {
  result.status = "failed";
  result.error = String(e.message || e);
  process.exitCode = 1;
} finally {
  result.errors = errors;
  try {
    result.probe = await probe();
  } catch {
    /* page gone */
  }
  writeFileSync(out + "/audio-" + scenario + ".json", JSON.stringify(result, null, 1));
  console.log(scenario, result.status, result.error ?? "", JSON.stringify(result.checkpoints.at(-1)));
  await c.close();
  await b.close();
}
