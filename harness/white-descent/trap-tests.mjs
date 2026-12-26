// The traps a course can be furnished with (traps.ts), and BEAR HOLLOW, the
// first course that has them: bears, pits and clefts to jump in rhythm.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, STEP, courses, bearHollow: c, bearAt, pitAt, medal } = core;
const { BEAR, PIT_DEEP, PIT_IN, PIT_OUT, hollowWay, hollowLips, hollowRound, hollowBars } = core;
const seeds = [147, 1, 23, 100041, 339056];
const none = { steer: 0, tuck: false, brake: false };
const descent = (seed = 147, options = {}) => new Descent(seed, options, undefined, c);
const put = (r, x, z, speed) => {
  r.start();
  Object.assign(r, { x, z, speed, y: r.ground(x, z) });
};

test("only BEAR HOLLOW has bears, only it and MIRROR LAKE pits; no other course's snapshot changes", () => {
  for (const o of courses.filter((o) => o !== c && o !== core.mirrorLake)) {
    assert.deepEqual([o.bears, o.pits], [undefined, undefined]);
    const r = new Descent(147, {}, undefined, o);
    // The reindeer and snowmen of REINDEER PASS, the snow and birds of
    // AVALANCHE RUN and the hares and owls of SECRET VALLEY are told of there too.
    if (o !== core.secretValley && o !== core.reindeerPass && o !== core.avalancheRun && o !== core.auroraCourse) assert.equal(r.snapshot().traps, undefined);
  }
  assert.ok(c.secret && c.bears.length === 4 && c.pits.length > 60 && c.cracks.length === 7);
});

test("a bear follows the skier within its reach; both ways past every row stay open", () => {
  for (const b of c.bears) {
    for (let x = -60; x <= 60; x += 3)
      for (let ahead = -10; ahead < 120; ahead += 5)
        assert.ok(Math.abs(bearAt(b, x, b.z - ahead) - b.x) <= b.reach + 1e-9);
    assert.equal(bearAt(b, b.x + 30, b.z - 100), b.x);
    assert.ok(Math.abs(bearAt(b, b.x + 2, b.z - 5) - b.x - 2) < 1e-9, "right in front of the skier");
  }
  const rocks = c.obstacles(147);
  for (const { z, x, half } of hollowBars) {
    const row = c.bears.filter((b) => b.z === z);
    const free = (at) =>
      row.every((b) => Math.abs(bearAt(b, at, z) - at) >= BEAR) &&
      rocks.every((o) => Math.abs(o.z - z) > 8 || Math.abs(o.x - at) > o.radius + 0.42);
    // Every open way past, as one stretch (m).
    const ways = [];
    let from = null;
    for (let at = x - half; at <= x + half + 0.01; at += 0.05) {
      if (free(at)) from ??= at;
      else if (from !== null) (ways.push(at - from), (from = null));
    }
    if (from !== null) ways.push(x + half - from);
    assert.ok(ways.some((w) => w > 3), `${z}: ${ways}`);
    // Round everything on the left.
    for (let d = -10; d <= 10; d++) assert.ok(free(hollowRound + d));
  }
});

test("into a bear: slowed and turned aside, never down, never through it, on from every side", () => {
  for (const b of c.bears)
    for (const speed of [4, 14, 27])
      for (const off of [-1.5, 0, 0.4, 1.8]) {
        const r = descent(), at = `${b.z} ${speed} ${off}`;
        put(r, b.x + off, b.z - 12, speed);
        while (r.z < b.z + 4 && r.time < 12) {
          r.step(none);
          if (r.bumps && r.z < b.z)
            assert.ok(Math.hypot(r.x - r.bearX(b), r.z - b.z) > BEAR - 0.1, at);
        }
        assert.ok(r.z >= b.z + 4, at);
        assert.deepEqual([r.bumps, r.falls, r.drops], [1, 0, 0], at);
        assert.ok(r.snapshot().traps.bear || r.time > 1.6);
      }
});

test("a pit: down, out beside it, a little further down the hill, clear of every pit", () => {
  for (const p of c.pits)
    for (const off of [-1, 0.5]) {
      const r = descent();
      put(r, p.x + off, p.z - p.r - 0.5, 12);
      while (!r.drops && r.z < p.z + 5) r.step(none);
      assert.ok(r.drops === 1 && r.snapshot().traps.pit);
      let low = 0, last = { x: r.x, z: r.z }, ticks = 0;
      while (!r.fallRemaining) {
        r.step({ ...none, jump: true, steer: 1 });
        ticks++;
        low = Math.min(low, r.y - r.ground(r.x, r.z));
        // Hopping, never leaping: a ghost or a replay can follow it.
        assert.ok(Math.hypot(r.x - last.x, r.z - last.z) < 0.2);
        last = { x: r.x, z: r.z };
      }
      assert.equal(ticks, PIT_IN + PIT_OUT);
      assert.ok(low < -PIT_DEEP + 0.1);
      assert.ok(r.grounded && r.y === r.ground(r.x, r.z) && r.z > p.z);
      assert.equal(pitAt(c.pits, r.x, r.z), null);
    }
});

test("a jump clears a pit; the one way through the field is clear of them all", () => {
  const p = c.pits.find((p) => p.z > 450), r = descent();
  put(r, p.x, p.z - 9, 18);
  while (r.z < p.z + p.r) r.step({ ...none, jump: r.z > p.z - 7 });
  assert.equal(r.drops, 0);
  for (let z = 395; z < 566; z += 0.5) {
    for (const d of [-1.9, 0, 1.9]) assert.equal(pitAt(c.pits, hollowWay(z) + d, z), null, `${z}`);
    for (let d = -12; d <= 14; d++) assert.equal(pitAt(c.pits, hollowRound + d, z), null);
  }
  // Straight on there is no way.
  for (const x of [-12, -4, 0, 4, 12, 24, 36]) {
    const s = descent();
    put(s, x, 385, 20);
    while (s.z < 570 && !s.drops) s.step(none);
    assert.equal(s.drops, 1, `${x}`);
  }
});

test("the jumps: one press a lip, seven in a row; a missed one stumbles and can go on", () => {
  for (const speed of [15, 20, 26]) {
    const r = descent();
    put(r, 0, 676, speed);
    let k = 0;
    while (r.z < 1010) {
      const go = r.grounded && r.z > hollowLips[k] - 5;
      if (go) k++;
      r.step({ ...none, tuck: true, jump: go });
    }
    assert.deepEqual([r.jumps, r.drops, r.falls], [7, 0, 0], `${speed}`);
  }
  const r = descent();
  put(r, 0, 676, 20);
  let k = 1;
  while (r.z < 1010) {
    const go = r.grounded && r.z > hollowLips[k] - 3;
    if (go) k++;
    r.step({ ...none, tuck: true, jump: go });
  }
  assert.deepEqual([r.drops, r.falls], [1, 0]);
});

test("the autopilot: the safe way for silver without a slip, the traps for gold, straight on is late but there", () => {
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
      assert.ok(r.finished && r.drops > 5 && r.time < 140, `${at} ${r.time}`);
    }
});

test("a new run starts with every bear awake and nobody in a pit", () => {
  const r = descent(), policy = lines.straight(c, 147);
  const run = () => {
    r.start();
    const seen = [];
    while (r.phase === "skiing") {
      r.step(policy(r));
      if (r.tick % 60 === 0) seen.push([r.x, r.y, r.z]);
    }
    return [seen, r.bumps, r.drops];
  };
  const first = run();
  assert.ok(first[1] > 0 && first[2] > 0);
  assert.deepEqual(run(), first);
  put(r, 0, 390, 20);
  while (!r.snapshot().traps.pit) r.step(none);
  r.start();
  assert.deepEqual([r.snapshot().traps.pit, r.bumps, r.y], [false, 0, r.ground(0, 0)]);
  assert.ok(STEP > 0);
});

test("the drawn bear: no bone stretches, elbows and knees bend one way only, the soles stay on the snow", () => {
  const { bearPose, bearBones, ANKLE } = core;
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let before;
  for (let i = 0; i < 1200; i++) {
    // Standing, walking sideways, sitting down and getting up again.
    const down = Math.max(0, Math.min(1, Math.sin(i / 60) * 1.5)),
      moving = down ? 0 : Math.max(0, Math.sin(i / 23));
    const s = bearPose({ time: i / 60, walk: i / 9, moving, down });
    for (const [limbs, a, b] of [[s.arms, bearBones.humerus, bearBones.forearm], [s.legs, bearBones.femur, bearBones.shin]])
      for (const l of limbs) {
        assert.ok(Math.abs(far(l.root, l.bend) - a) < 1e-9 && Math.abs(far(l.bend, l.end) - b) < 1e-9, `${i}`);
      }
    // A knee points forward of the line from hip to ankle, an elbow back or down.
    for (const { root, bend, end } of s.legs) assert.ok(bend[2] < (root[2] + end[2]) / 2, `${i} knee`);
    for (const { root, bend, end } of s.arms) assert.ok(bend[1] < (root[1] + end[1]) / 2, `${i} elbow`);
    if (!down) {
      const lows = s.legs.map((l) => l.end[1]);
      assert.ok(Math.abs(Math.min(...lows) - ANKLE) < 0.02 && Math.max(...lows) < ANKLE + 0.14, `${i} ${lows}`);
    }
    const joints = [...s.arms, ...s.legs].flatMap((l) => [l.bend, l.end]);
    if (before) joints.forEach((j, k) => assert.ok(far(j, before[k]) < 0.12, `${i}: a joint jumps`));
    before = joints;
  }
});
