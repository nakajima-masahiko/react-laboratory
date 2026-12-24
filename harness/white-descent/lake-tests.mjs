// MIRROR LAKE: two frozen lakes with holes in the ice, ridges to jump and
// fish that leap across the way (traps.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, STEP, courses, mirrorLake: c, medal, pitAt, fishAt, leapTime, FISH } = core;
const { lakes, lakeHoles, lakeRidges, lakeRound, lakeWay, onLake, RivalRun, rivalOrder } = core;
const seeds = [147, 1, 23, 100041, 339056];
const none = { steer: 0, tuck: false, brake: false };
const descent = (seed = 147, options = {}) => new Descent(seed, options, undefined, c);
const put = (r, x, z, speed) => {
  r.start();
  Object.assign(r, { x, z, speed, y: r.ground(x, z) });
};

test("only MIRROR LAKE has a lake and fish; no other snapshot tells of one", () => {
  for (const o of courses.filter((o) => o !== c)) {
    assert.deepEqual([o.lake, o.fish], [undefined, undefined]);
    const traps = new Descent(147, {}, undefined, o).snapshot().traps;
    assert.ok(!traps || !("fish" in traps));
  }
  assert.ok(c.secret && c.fish.length > 30 && c.pits.length > 80 && c.cracks.length === 4);
});

test("the ice is level from side to side, tilted enough to get going on again, and holds every hole", () => {
  for (const seed of seeds) {
    const r = descent(seed);
    for (const { start, end } of lakes)
      for (let z = start + 25; z < end - 25; z += 5) {
        if (lakeRidges.some((l) => Math.abs(l - z) <= 10)) continue;
        for (let x = -62; x <= 62; x += 4)
          assert.ok(Math.abs(r.ground(x, z) - r.ground(0, z)) < 1e-6, `${seed} ${x} ${z}`);
        const slope = (r.ground(0, z) - r.ground(0, z + 10)) / 10;
        assert.ok(slope > 0.14 && slope < 0.26, `${z} ${slope}`);
      }
  }
  for (const p of c.pits) assert.ok(onLake(p.x, p.z) && c.snow(p.x, p.z) === "ice");
  // From a standstill anywhere on a lake.
  for (const x of [lakeRound, 0, 50])
    for (const z of [190, 340, 600, 780, 925]) {
      const r = descent();
      put(r, x, z, 0);
      for (let i = 0; i < 360; i++) r.step(none);
      assert.ok(r.speed > 2 || r.z > z + 3, `${x} ${z} ${r.speed}`);
    }
});

test("one way between the holes and one round them are whole; the large lake has no straight one", () => {
  for (const { from, to } of lakeHoles)
    for (let z = from; z < to; z += 0.5) {
      for (const d of [-2.4, 0, 2.4]) assert.equal(pitAt(c.pits, lakeWay(z) + d, z), null, `${z}`);
      for (let d = -15; d <= 14; d++) assert.equal(pitAt(c.pits, lakeRound + d, z), null);
    }
  const { from, to } = lakeHoles[1];
  for (let x = -14; x <= 60; x += 2) {
    const r = descent();
    put(r, x, from - 12, 22);
    while (r.z < to + 5 && !r.drops) r.step(none);
    assert.equal(r.drops, 1, `${x}`);
  }
});

test("into a hole: under the ice, out beside it, on down the hill", () => {
  for (const p of c.pits) {
    const r = descent();
    put(r, p.x + 0.5, p.z - p.r - 0.5, 12);
    while (!r.drops && r.z < p.z + 5) r.step(none);
    assert.ok(r.drops === 1 && r.snapshot().traps.pit && r.sunk);
    while (!r.fallRemaining) r.step(none);
    assert.ok(r.grounded && r.z > p.z && !r.sunk);
    assert.equal(pitAt(c.pits, r.x, r.z), null);
  }
});

test("a fish leaps from water to water, by the time of the run alone", () => {
  const wet = (at) =>
    pitAt(c.pits, at.x, at.z) ||
    c.cracks.some((k) => at.z > k.start && at.z < k.end && at.x > k.left && at.x < k.right);
  for (const f of c.fish) {
    assert.ok(wet(f.from) && wet(f.to));
    assert.ok(f.every > leapTime(f) + 0.7, "time to be seen coming");
    let up = 0, out = 0;
    for (let t = 0; t < f.every; t += STEP) {
      const at = fishAt(f, t);
      assert.deepEqual(at, fishAt(f, t));
      if (!at) continue;
      out++;
      up = Math.max(up, at.up);
      assert.ok(at.up >= 0);
    }
    assert.ok(Math.abs(out * STEP - leapTime(f)) < 0.03 && Math.abs(up - f.high) < 0.01);
  }
  // Some cross the way between the holes: they have to be watched for.
  assert.ok(
    c.fish.filter((f) => f.from.x < lakeWay(f.from.z) - 1 && f.to.x > lakeWay(f.to.z) + 1).length >= 3,
  );
});

test("a fish in the face costs a fifth of the speed, once, and nobody falls; under or over it nothing", () => {
  let met = 0;
  for (const f of c.fish.filter((f) => f.to.x - f.from.x > 6))
    for (const u of [0.15, 0.5]) {
      const x = f.from.x + (f.to.x - f.from.x) * u, z = f.from.z + (f.to.z - f.from.z) * u;
      if (pitAt(c.pits, x, z)) continue;
      const r = descent();
      put(r, x, z, 0.5);
      // Just before it comes by.
      r.time = f.every * 4 - f.offset + u * leapTime(f) - 2 * STEP;
      const up = fishAt(f, r.time + 2 * STEP).up;
      let before = r.speed, lost = 0;
      for (let i = 0; i < 60; i++) {
        r.step(none);
        if (r.speed < before * 0.9) lost++;
        before = r.speed;
      }
      assert.equal(r.falls + r.strikes, 0);
      if (up < 2) {
        met++;
        assert.deepEqual([r.slaps, lost], [1, 1], `${z} ${u} ${up}`);
        assert.ok(r.snapshot().traps.fish);
      }
      r.start();
      assert.deepEqual([r.slaps, r.snapshot().traps.fish], [0, false]);
    }
  assert.ok(met > 5 && FISH > 1);
});

test("the ridges: one press each clears the water, a missed one stumbles; the snow on the left is whole", () => {
  for (const speed of [15, 20, 26]) {
    const r = descent();
    put(r, 0, 785, speed);
    let k = 1;
    while (r.z < 925) {
      const go = r.grounded && r.z > lakeRidges[k] - 5;
      if (go) k++;
      r.step({ ...none, tuck: true, jump: go });
    }
    assert.deepEqual([r.jumps, r.drops, r.falls], [3, 0, 0], `${speed}`);
  }
  for (const [x, drops] of [[0, 3], [40, 3], [lakeRound, 0]]) {
    const r = descent();
    put(r, x, 785, 18);
    while (r.z < 925) r.step(none);
    assert.deepEqual([r.drops, r.falls], [drops, 0], `${x}`);
  }
});

test("the autopilot: round for silver without a slip, between the holes for gold, straight on is late but there", () => {
  for (const assistance of ["beginner", "expert"])
    for (const seed of seeds) {
      const at = `${assistance} ${seed}`;
      for (const [name, prize] of [["safe", "silver"], ["fast", "gold"]]) {
        const r = ride(c, seed, name, { assistance });
        assert.deepEqual([r.finished, r.falls, r.strikes, r.drops, r.missed], [true, 0, 0, 0, 0], `${at} ${name}`);
        assert.equal(medal(r.score, c.medals), prize, `${at} ${name} ${r.score}`);
        assert.ok(r.impact < 8.5, `${at} ${r.impact}`);
      }
      const r = ride(c, seed, "straight", { assistance });
      assert.ok(r.finished && r.drops > 4 && r.time < 110, `${at} ${r.time}`);
      for (const name of ["random", "crash", "boundary", "no-jump"])
        assert.ok(ride(c, seed, name, { assistance }).finished, `${at} ${name}`);
    }
  for (const id of rivalOrder) {
    const run = new RivalRun(id, c, 147);
    run.start();
    while (run.race.phase === "skiing" && run.race.tick < 120 * 120) run.step();
    assert.deepEqual([run.race.phase, run.race.drops, run.race.falls], ["finished", 0, 0], id);
  }
});

test("a retry is the same run again, fish and all", () => {
  const r = descent(), policy = lines.random(c, 5);
  const inputs = [];
  const run = (next) => {
    r.start();
    const seen = [];
    while (r.phase === "skiing" && r.tick < 120 * 90) {
      r.step(next(r.tick));
      if (r.tick % 60 === 0) seen.push([r.x, r.y, r.z, r.speed]);
    }
    return [seen, r.slaps, r.drops];
  };
  const first = run((t) => (inputs[t] = policy(r)));
  assert.deepEqual(run((t) => inputs[t]), first);
});
