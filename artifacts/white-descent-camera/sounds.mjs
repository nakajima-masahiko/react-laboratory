// #150 phase 3 effects probe on the full course. BGM is off, so everything
// reaching the output is the effects bus. Every connection to the output is
// tapped with one analyser per context, sampled every 40 ms with the run state.
// URL_BASE=... node sounds.mjs <out-dir>
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const [out = "artifacts/white-descent-camera"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL_BASE || "http://127.0.0.1:4197/react-laboratory/";
const b = await chromium.launch({
  ...(process.env.PW_EXECUTABLE_PATH ? { executablePath: process.env.PW_EXECUTABLE_PATH } : {}),
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const tap = () => {
  const probe = (window.soundProbe = { contexts: 0, samples: [] });
  const Native = window.AudioContext;
  window.AudioContext = class extends Native {
    constructor(...a) {
      super(...a);
      probe.contexts++;
      probe.last = this;
      this.__tap = this.createAnalyser();
      this.__tap.fftSize = 2048;
    }
  };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (target, ...rest) {
    if (target instanceof AudioDestinationNode && this.context.__tap)
      connect.call(this, this.context.__tap);
    return connect.call(this, target, ...rest);
  };
  probe.sample = (label) => {
    const ctx = probe.last;
    const api = window.__WHITE_DESCENT__;
    const s = api?.snapshot();
    const row = { t: Math.round(performance.now()), label, state: ctx?.state ?? "none" };
    if (ctx) {
      const wave = new Float32Array(ctx.__tap.fftSize);
      ctx.__tap.getFloatTimeDomainData(wave);
      row.rms = +Math.sqrt(wave.reduce((a, v) => a + v * v, 0) / wave.length).toFixed(4);
      const bins = new Float32Array(ctx.__tap.frequencyBinCount);
      ctx.__tap.getFloatFrequencyData(bins);
      const hz = ctx.sampleRate / ctx.__tap.fftSize;
      row.low = +Math.max(...bins.slice(1, Math.ceil(110 / hz))).toFixed(1);
      row.high = +Math.max(...bins.slice(Math.ceil(1800 / hz), Math.ceil(4000 / hz))).toFixed(1);
    }
    if (s) Object.assign(row, { phase: s.phase, speed: +s.speed.toFixed(1), grounded: s.grounded, landings: s.landings, falls: s.falls, snow: s.snow });
    probe.samples.push(row);
  };
};
async function page(sfx, music = "0") {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await c.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(tap);
  await p.goto(base + "?wdSeed=147#/experiments/white-descent");
  await p.getByRole("button", { name: "滑走をはじめる" }).waitFor();
  await p.getByLabel("BGM").selectOption(music);
  await p.getByLabel("効果音").selectOption(sfx);
  return { c, p, errors };
}
const record = (p, label, ms) =>
  p.evaluate(
    ([label, ms]) =>
      new Promise((done) => {
        const id = setInterval(() => window.soundProbe.sample(label), 40);
        setTimeout(() => (clearInterval(id), done()), ms);
      }),
    [label, ms],
  );
const report = {};
{
  // Standard effects: start, glide, tuck to speed with jumps, pause, resume,
  // mute, unmute, a hidden tab, then the finish.
  const { c, p, errors } = await page("1");
  await p.getByRole("button", { name: "滑走をはじめる" }).click();
  await p.evaluate(() => window.__WHITE_DESCENT__.setInput({ steer: 0, tuck: false, brake: false }));
  await record(p, "glide", 1500);
  await p.evaluate(() => window.__WHITE_DESCENT__.setInput({ steer: 0.2, tuck: true, brake: false }));
  await record(p, "tuck", 4000);
  for (let i = 0; i < 3; i++) {
    await p.evaluate(() => window.__WHITE_DESCENT__.setInput({ steer: 0, tuck: true, brake: false, jump: true }));
    await record(p, "jump", 1400);
    await p.evaluate(() => window.__WHITE_DESCENT__.setInput({ steer: 0, tuck: true, brake: false }));
    await record(p, "after-jump", 600);
  }
  await p.keyboard.press("Escape");
  await record(p, "paused", 800);
  await p.getByRole("button", { name: "滑走を再開" }).click();
  await p.evaluate(() => window.__WHITE_DESCENT__.setInput({ steer: 0, tuck: true, brake: false }));
  await record(p, "resumed", 1500);
  await p.getByRole("button", { name: "ミュート" }).click();
  await record(p, "muted", 800);
  await p.getByRole("button", { name: "ミュート" }).click();
  await record(p, "unmuted", 1200);
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await record(p, "hidden", 800);
  report.standard = { contexts: await p.evaluate(() => window.soundProbe.contexts), samples: await p.evaluate(() => window.soundProbe.samples), errors };
  await c.close();
}
{
  // Small effects: same ride, quieter bus.
  const { c, p, errors } = await page("0.6");
  await p.getByRole("button", { name: "滑走をはじめる" }).click();
  await p.evaluate(() => window.__WHITE_DESCENT__.setInput({ steer: 0.2, tuck: true, brake: false }));
  await record(p, "tuck", 5500);
  report.small = { contexts: await p.evaluate(() => window.soundProbe.contexts), samples: await p.evaluate(() => window.soundProbe.samples), errors };
  await c.close();
}
{
  // Both off: no audio context at all.
  const { c, p, errors } = await page("0");
  await p.getByRole("button", { name: "滑走をはじめる" }).click();
  await p.waitForTimeout(1500);
  report.silent = { contexts: await p.evaluate(() => window.soundProbe.contexts), errors };
  await c.close();
}
await b.close();
const summary = {};
for (const run of ["standard", "small"]) {
  const by = {};
  for (const s of report[run].samples) (by[s.label] ??= []).push(s);
  summary[run] = Object.fromEntries(
    Object.entries(by).map(([k, v]) => [
      k,
      {
        n: v.length,
        rmsMean: +(v.reduce((a, s) => a + (s.rms ?? 0), 0) / v.length).toFixed(4),
        rmsMax: Math.max(...v.map((s) => s.rms ?? 0)),
        lowMax: Math.max(...v.map((s) => s.low ?? -200)),
        speedMax: Math.max(...v.map((s) => s.speed ?? 0)),
        air: v.filter((s) => s.grounded === false).length,
        states: [...new Set(v.map((s) => s.state))],
      },
    ]),
  );
}
// Landing response: peak low-band level within 200 ms after each new landing.
const st = report.standard.samples;
summary.landings = [];
for (let i = 1; i < st.length; i++)
  if (st[i].landings > st[i - 1].landings) {
    const before = st.slice(Math.max(0, i - 5), i).map((s) => s.low);
    const after = st.slice(i, i + 5).map((s) => s.low);
    summary.landings.push({ t: st[i].t, before: Math.max(...before), after: Math.max(...after) });
  }
summary.contexts = { standard: report.standard.contexts, small: report.small.contexts, silent: report.silent.contexts };
summary.errors = [...report.standard.errors, ...report.small.errors, ...report.silent.errors];
writeFileSync(`${out}/sounds.json`, JSON.stringify({ summary, report }, null, 1));
console.log(JSON.stringify(summary, null, 1));
