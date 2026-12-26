// AURORA PIPE, stage 1: the half-pipe on its own (half-pipe.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { core } from "./course-lines.mjs";

const { HalfPipe, PIPE_STEP, PIPE_LENGTH, LIP, LIP_N, LIP_X, PERFECT, section, sheet, bend } = core.halfPipe;
const none = { steer: 0, tuck: false, brake: false };
// Rides to the end. before: seconds from the lip at which jump is tapped.
const ride = (act = () => none, before = null, each) => {
  const r = new HalfPipe();
  r.start();
  let tapped = false;
  while (r.phase === "riding" && r.time < 180) {
    const left = r.toLip;
    if (before !== null && left !== null && left < before && !tapped) {
      r.jump();
      tapped = true;
    }
    if (r.mode === "air") tapped = false;
    r.step(act(r));
    each?.(r);
  }
  return r;
};
const across = (r) => ({ ...none, steer: r.mode === "snow" ? Math.sign(r.vs) : 0 });
const air = (what, from, to) => (r) =>
  r.mode === "air" ? (r.aloft > from && r.aloft < to ? { ...none, ...what } : none) : across(r);
const highs = (r) => r.flights.filter((f) => f.height > 0).map((f) => f.height);
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

test("the snow unrolls without stretching, and a place on it is found again", () => {
  for (let s = -LIP; s < LIP - 0.01; s += 0.01) {
    const a = section(s),
      b = section(s + 0.01);
    assert.ok(Math.abs(Math.hypot(b.x - a.x, b.n - a.n) - 0.01) < 1e-4);
    assert.ok(Math.abs(sheet(a.x) - s) < 1e-6);
  }
  assert.ok(Math.abs(section(LIP).x - LIP_X) < 1e-9 && Math.abs(section(LIP).n - LIP_N) < 1e-9);
});

test("nobody has to do anything: from wall to wall to the end, a little over the lip", () => {
  const r = ride();
  assert.equal(r.phase, "finished");
  assert.equal(r.falls, 0);
  assert.ok(highs(r).length >= 6 && r.best > 1 && r.best < 3.5, `${highs(r)}`);
});

test("the nearer the lip the jump, the higher; and it stays within reason", () => {
  const [late, good, early, never] = [0.08, 0.3, 0.6, null].map((b) => mean(highs(ride(across, b)).slice(0, 6)));
  assert.ok(late > good + 0.5 && good > early + 0.3 && early > never + 0.3, `${[late, good, early, never]}`);
  const best = ride((r) => ({ ...across(r), tuck: r.mode === "snow" }), 0.02).best;
  assert.ok(best > 6 && best < 13, `${best}`);
  for (const f of ride(across, PERFECT - 0.03).flights) assert.equal(f.timing, "perfect");
});

test("a tap just after the lip still counts", () => {
  const r = new HalfPipe();
  r.start();
  while (r.mode !== "air") r.step(none);
  for (let i = 0; i < 6; i++) r.step(none);
  r.jump();
  r.step(none);
  assert.equal(r.timing, "perfect");
});

test("a rider stays on or over the snow, never jumps in place, and never comes down on the deck", () => {
  for (const act of [() => none, across, air({ steer: 1 }, 0.1, 9), () => ({ ...none, steer: 1 }), () => ({ ...none, tuck: true })])
    for (const before of [null, 0.08]) {
      let was = null;
      ride(act, before, (r) => {
        assert.ok(Number.isFinite(r.x + r.n + r.d + r.speed) && Math.abs(r.x) <= LIP_X + 1e-9);
        assert.ok(r.n >= section(sheet(r.x)).n - 0.25, `${r.mode} ${r.x} ${r.n}`);
        if (was) assert.ok(Math.hypot(r.x - was.x, r.n - was.n, r.d - was.d) < 0.4, `${r.tick} ${r.mode}`);
        was = { x: r.x, n: r.n, d: r.d };
      });
    }
});

test("a direction pressed in the air turns; let go in time, it always lands clean", () => {
  for (const [what, name] of [
    [{ steer: 1 }, "360"],
    [{ steer: -1 }, "360"],
    [{ tuck: true }, "フロントフリップ"],
    [{ brake: true }, "バックフリップ"],
  ]) {
    const r = ride(air(what, 0.1, 0.6), 0.08);
    assert.equal(r.falls, 0);
    assert.ok(r.flights.slice(1).every((f) => f.landing === "clean" && f.name === name), r.flights.map((f) => f.name).join());
  }
  // Twice round, once it goes high enough.
  const twice = ride((r) => (r.flights.length > 2 ? air({ steer: 1 }, 0.1, 1.2)(r) : r.mode === "air" ? none : across(r)), 0.08);
  assert.ok(twice.falls === 0 && twice.flights.slice(3).every((f) => f.name === "720"), twice.flights.map((f) => f.name).join());
  for (let to = 0.15; to < 1; to += 0.05) assert.equal(ride(air({ steer: 1 }, 0.1, to), 0.08).falls, 0, `${to}`);
});

test("held to the ground a turn can end in a fall, and the ride goes on", () => {
  const r = ride(air({ brake: true }, 0.1, 9), 0.08);
  assert.ok(r.falls > 0);
  assert.equal(r.phase, "finished");
});

test("a turn held up the wall is no trick", () => {
  const r = ride((r) => (r.mode === "snow" ? across(r) : { ...none, steer: r.wall }), 0.08);
  assert.ok(r.flights.every((f) => f.spins === 0));
});

test("the same input is the same ride at any frame rate, and pausing stops it", () => {
  const at = (fps) => {
    const r = new HalfPipe();
    r.start();
    for (let i = 0; i < 10 * fps; i++) r.advance(1 / fps, none);
    return [r.s, r.d, r.tick];
  };
  for (const fps of [30, 60, 120]) assert.ok(at(fps).every((v, i) => Math.abs(v - at(240)[i]) <= (i === 2 ? 1 : 0.3)));
  const r = new HalfPipe();
  r.start();
  r.advance(0.1, none);
  r.pause();
  const { tick } = r;
  r.advance(1, none);
  assert.equal(r.tick, tick);
  assert.ok(PIPE_STEP * r.tick > 0 && Math.abs(bend(LIP)) > 1.4 && PIPE_LENGTH > 300);
});
