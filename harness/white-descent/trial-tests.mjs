import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadCore } from "./load-core.mjs";
import { attempt, missed, statusOf } from "./trial-runner.mjs";
import { actions, variants } from "./trial-inputs.mjs";
const core = loadCore();
const trial = { layout: "grove", variant: "B0" };
test("the anonymous order is a reproducible balanced permutation", () => {
  const orders = new Set();
  for (let seed = 0; seed < 24; seed++) {
    const a = core.assignment(seed, false);
    assert.deepEqual(new Set(a), new Set(["B0", "A", "B", "C"]));
    orders.add(a.join());
    assert.deepEqual(core.assignment(seed, true), a.reverse());
  }
  assert.equal(orders.size, 24);
});
test("no variant can generate energy on a level piste", () => {
  const flat = loadCore(null, { flat: true });
  for (const variant of variants) {
    const r = new flat.Descent(147, {}, { variant, layout: "open" });
    r.start();
    for (let i = 0; i < 480; i++) {
      const v = r.speed;
      r.step({ tuck: true, steer: Math.sin(i / 48), brake: false });
      assert.ok(r.speed < v);
    }
    r.speed = 0;
    for (let i = 0; i < 240; i++)
      r.step({ tuck: true, steer: 1, brake: false });
    assert.equal(r.speed, 0);
  }
});
test("time includes recovery, freezes at pause, finish once, identical on retry", () => {
  for (const variant of variants) {
    const s = new core.SkiSession(147, { ...trial, variant });
    const run = () => {
      s.touch(1, "tuck", 1);
      s.stepTicks(128);
      s.dispatch("resize");
      const saved = s.snapshot();
      s.stepTicks(120);
      assert.deepEqual(s.snapshot(), saved);
      s.dispatch("resume");
      s.touch(1, "tuck", 1);
      s.stepTicks(5400);
      assert.equal(s.race.z, 360);
      assert.equal(s.race.finishCount, 1);
      assert.equal(s.race.phase, "finished");
      return s.snapshot();
    };
    s.dispatch("start");
    const a = run();
    s.dispatch("retry");
    assert.deepEqual(run(), a);
  }
});
test("a centre collision cannot trap a skier against the next outcrop", () => {
  const f = JSON.parse(
    readFileSync("harness/white-descent/fixtures/grove-trap.json"),
  );
  // Replay the rejected dense layout in isolation. Same engine, same schedule.
  class Dense extends core.Descent {
    constructor(...args) {
      super(...args);
      for (const o of this.obstacles) {
        const i = Math.floor(o.id / 6), j = o.id % 6;
        o.x = (i === 1 ? 1 : -1) * [-2, 0, 4, 8, 12, 18][j];
        o.z = [94, 192, 290][i] + [5, 0, 1, 2, 5, -3][j];
        o.base = core.height(o.x, o.z, f.seed);
        if (j !== 5) o.radius = 2.15;
      }
    }
  }
  const red = attempt({ Descent: Dense }, f.seed, "tuck", f.layout, f.variant, f.events);
  assert.equal(red.status, "timeout");
  assert.ok(red.strikes > 20);
  const r = attempt(core, f.seed, "tuck", f.layout, f.variant, f.events);
  assert.equal(r.status, "valid");
  assert.equal(r.strikes, 1);
  assert.equal(r.falls, 1);
  assert.ok(r.time < 30);
});
test("swept passage, excursion and stopped run are separate from successful finish", () => {
  const o = { x: 0, z: 2, base: 0, height: 2, radius: 0.5 };
  assert.ok(missed({ x: 0, z: 0, y: 1 }, { x: 0, z: 4, y: 1 }, o));
  assert.ok(!missed({ x: 0, z: 0, y: 4 }, { x: 0, z: 4, y: 4 }, o));
  const r = new core.Descent(147, {}, trial);
  r.start();
  r.x = 64.99;
  r.travelHeading = 0.4;
  r.z = 359.99;
  r.step({ steer: 1, tuck: true, brake: false });
  assert.equal(r.phase, "finished");
  assert.equal(r.boundaryContacts, 1);
  assert.equal(statusOf(null, r, false), "excursion");
  assert.equal(statusOf(null, new core.Descent(), false), "timeout");
  assert.equal(
    attempt(
      core,
      147,
      "stop",
      "grove",
      "B0",
      actions("stop", 147, core.randomSequence),
    ).status,
    "stopped",
  );
});
test("presentation sub-factors are independent before combining", () => {
  const keys = ["spray", "sound", "camera", "C", "A", "B", "B0"];
  assert.deepEqual(
    keys.map((k) => Object.values(core.effects(k)).map(Number).join("")),
    ["100", "010", "001", "111", "000", "000", "000"],
  );
});
