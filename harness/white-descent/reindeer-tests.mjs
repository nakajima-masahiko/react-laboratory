// REINDEER PASS: rows of snowmen, three rope bridges, and reindeer that come
// running the other way (traps.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, courses, reindeerPass: c, medal, deerAt, snowmanSize, DEER, DEER_TALL } = core;
const { passBridges, passRows, passWay, passRound, passHoles, passBed, passDeer } = core;
const { RivalRun, rivalOrder, Recorder, MoveRecorder, Replay } = core;
const seeds = [147, 1, 23, 100041, 339056];
const none = { steer: 0, tuck: false, brake: false };
const descent = (seed = 147, options = {}) => new Descent(seed, options, undefined, c);
const put = (r, x, z, speed, heading = 0) => {
  r.start();
  Object.assign(r, { x, z, speed, heading, travelHeading: heading, y: r.ground(x, z) });
};

test("only REINDEER PASS has reindeer, snowmen and bridges; no other snapshot tells of them", () => {
  for (const o of courses.filter((o) => o !== c)) {
    assert.deepEqual([o.reindeer, o.snowmen, o.bridges, o.bed], [undefined, undefined, undefined, undefined]);
    const traps = new Descent(147, {}, undefined, o).snapshot().traps;
    assert.ok(!traps || !("reindeer" in traps || "snowman" in traps));
  }
  assert.ok(c.secret && c.bridges.length === 3 && c.reindeer.length === 13 && c.snowmen.length > 100);
});

test("a bridge: a level deck over a deep gorge, no step on or off it, and never too flat to get going", () => {
  for (const seed of seeds) {
    const r = descent(seed);
    for (const b of passBridges) {
      // (On the first row itself the snow still counts.)
      for (let z = b.start + 0.5; z < b.end; z += 0.5)
        for (const d of [-4.4, 0, 4.4]) {
          assert.ok(Math.abs(r.ground(b.x + d, z) - r.ground(b.x, z)) < 0.02, `${seed} ${z} ${d}`);
          assert.equal(r.overDrop(b.x + d, z), null);
        }
      for (let z = b.start - 5; z < b.end + 5; z += 0.5) {
        const slope = (r.ground(b.x, z) - r.ground(b.x, z + 0.5)) / 0.5;
        assert.ok(slope > 0.12 && slope < 0.5, `${seed} ${z} ${slope}`);
      }
      const mid = (b.start + b.end) / 2;
      for (const d of [-6, 6, 30]) {
        assert.ok(r.ground(b.x, mid) - r.ground(b.x + d, mid) > 30);
        assert.ok(r.overDrop(b.x + d, mid));
      }
      // What is drawn under the deck is the gorge, not a wall of snow.
      assert.ok(r.ground(b.x, mid) - passBed(b.x, mid, seed) > 30);
      // The way round is whole.
      for (let d = -20; d <= 16; d++)
        for (let z = b.start - 5; z < b.end + 5; z += 1) assert.equal(r.overDrop(passRound + d, z), null);
    }
  }
  for (const b of passBridges)
    for (const z of [b.start + 5, b.end - 5]) {
      const r = descent();
      put(r, b.x, z, 0);
      for (let i = 0; i < 360; i++) r.step(none);
      assert.ok(r.z > z + 3, `${z}: ${r.z}`);
    }
});

test("off a bridge: back before it, then before the way round, then past the gorge; never thrown up a wall", () => {
  const b = passBridges[0], r = descent();
  r.start();
  for (const [times, x, z] of [[1, b.x, b.start - 24], [2, passRound, b.start - 24], [3, passRound, b.end + 8]]) {
    Object.assign(r, { x: b.x + 4, z: b.start + 20, speed: 14, y: r.ground(b.x + 4, b.start + 20) });
    while (!r.fallRemaining) r.step({ ...none, steer: 1 });
    assert.deepEqual([r.drops, r.falls, r.x, r.z], [times, times, x, z]);
    while (r.fallRemaining) r.step(none);
  }
  // Every place near the edges of a deck, straight on and slantwise.
  let tried = 0;
  for (const b of passBridges)
    for (const side of [-1, 1])
      for (const z of [b.start - 1, b.start - 0.1, b.start + 0.4, b.end - 1.4, b.end - 0.1])
        for (let d = -1.2; d <= 1.2; d += 0.04)
          for (const h of [-0.8, 0, 0.8]) {
            const x = b.x + side * b.half + d;
            if (r.overDrop(x, z)) continue;
            put(r, x, z, 20, h);
            tried++;
            for (let i = 0; i < 60; i++) {
              r.step({ ...none, steer: h });
              assert.ok(r.verticalSpeed < 5, `${b.start} ${z} ${d} ${h}: ${r.verticalSpeed}`);
            }
          }
  assert.ok(tried > 2000);
});

test("a reindeer meets everyone at the same place, runs only as the skier comes, and leaves room to pass", () => {
  for (const d of passDeer) {
    assert.deepEqual(deerAt(d, d.z), { x: d.x, z: d.z });
    let last = deerAt(d, d.z - 200);
    assert.deepEqual(deerAt(d, d.z - 400), last, "it stands and waits");
    for (let z = d.z - 200; z < d.z + 60; z += 0.25) {
      const at = deerAt(d, z);
      assert.ok(at.z <= last.z && last.z - at.z < 0.16 && Math.abs(at.x - last.x) < 0.06, `${d.z} ${z}`);
      last = at;
    }
  }
  // On the bridge it keeps to one side: the skier has more than two metres.
  const b = passBridges[1], two = passDeer.filter((d) => d.z > b.start && d.z < b.end);
  assert.equal(two.length, 2);
  for (const d of two)
    for (let z = b.start; z < b.end; z += 0.5) {
      const at = deerAt(d, z);
      if (at.z < b.start || at.z > b.end) continue;
      const side = Math.sign(at.x - b.x), room = side * (at.x - side * DEER.across - (b.x - side * b.half));
      assert.ok(room > 5 && Math.abs(at.x - b.x) < b.half - 1, `${d.z}`);
    }
});

test("into a reindeer: slowed once, never down, and it is gone by; a high enough jump clears it", () => {
  for (const d of passDeer)
    for (const speed of [6, 14, 26]) {
      const r = descent();
      put(r, d.x, d.z - 12, speed);
      let before = r.speed, lost = 0;
      while (r.z < d.z + 6) {
        r.step(none);
        if (r.speed < before * 0.8) lost++;
        before = r.speed;
      }
      assert.deepEqual([r.nudges, lost, r.falls, r.drops], [1, 1, 0, 0], `${d.z} ${speed}`);
      r.start();
      assert.deepEqual([r.nudges, r.touched.size, r.snapshot().traps.reindeer], [0, 0, false]);
    }
  const d = passDeer[0], r = descent();
  assert.equal(r.touch(d.x, d.z, DEER_TALL + 0.1), null);
  assert.deepEqual(r.touch(d.x, d.z, 0), { deer: d });
});

test("into a snowman: it falls apart, once, and takes speed; nobody falls; a jump clears a small one", () => {
  for (const s of c.snowmen.filter((_, i) => i % 5 === 0)) {
    const r = descent();
    put(r, s.x, s.z - 4, 16);
    while (r.z < s.z + 1) r.step(none);
    assert.ok(r.touched.has(s) && r.since(s) >= 0 && r.falls === 0 && r.speed < 9, `${s.x} ${s.z}`);
    assert.ok(r.snapshot().traps.snowman);
    assert.equal(r.touch(s.x, s.z, 0)?.snowman === s, false);
  }
  const small = c.snowmen.filter((s) => s.s < 0.5);
  assert.ok(small.length >= 6);
  for (const s of small) {
    const r = descent();
    put(r, s.x, s.z - 14, 20);
    while (r.z < s.z + 3) r.step({ ...none, jump: r.z > s.z - 9 });
    assert.equal(r.knocks, 0, `${s.x} ${s.z}`);
  }
});

test("the gaps, the one way through the crowd and the way round are free; straight on they are not", () => {
  const free = (x, z) => c.snowmen.every((s) => Math.hypot(s.x - x, s.z - z) > snowmanSize(s).radius + 0.42);
  for (const { z, x, half } of passRows)
    for (let at = x - half + 1.5; at <= x + half - 1.5; at += 0.1) assert.ok(free(at, z) && free(at, z + 1.4));
  for (let z = 695; z < 828; z += 0.25)
    for (const d of [-1.4, 0, 1.4]) assert.ok(free(passWay(z) + d, z), `${z}`);
  for (let z = 0; z < c.length; z += 0.5) for (let d = -14; d <= 14; d += 2) assert.ok(free(passRound + d, z));
  for (let x = -12; x <= 45; x += 3) {
    const r = descent();
    put(r, x, 690, 20);
    while (r.z < 828 && !r.knocks) r.step(none);
    assert.ok(r.knocks, `${x}`);
  }
});

test("the missing planks: a press each clears them, a missed one stumbles, nobody falls through", () => {
  for (const speed of [15, 20, 26])
    for (const jumping of [true, false]) {
      const r = descent();
      put(r, 0, passBridges[2].start + 2, speed);
      let k = 0;
      while (r.z < passBridges[2].end) {
        const go = jumping && k < 2 && r.grounded && r.z > passHoles[k].start - 4;
        if (go) k++;
        r.step({ ...none, jump: go });
      }
      assert.deepEqual([r.drops, r.falls], [jumping ? 0 : 2, 0], `${speed} ${jumping}`);
    }
});

test("the autopilot: round for silver, through everything for gold, and nobody is ever stuck", () => {
  for (const assistance of ["beginner", "expert"])
    for (const seed of seeds) {
      const at = `${assistance} ${seed}`;
      for (const [name, prize] of [["safe", "silver"], ["fast", "gold"]]) {
        const r = ride(c, seed, name, { assistance });
        assert.deepEqual([r.finished, r.falls, r.strikes, r.drops, r.missed], [true, 0, 0, 0, 0], `${at} ${name}`);
        assert.equal(medal(r.score, c.medals), prize, `${at} ${name} ${r.score}`);
        assert.ok(r.impact < 8.5, `${at} ${r.impact}`);
        // Past every reindeer and snowman, too.
        const run = descent(seed, { assistance }), policy = lines[name](c, seed);
        run.start();
        while (run.phase === "skiing") run.step(policy(run));
        assert.equal(run.touched.size, 0, `${at} ${name}`);
      }
      for (const name of ["straight", "random", "crash", "boundary", "no-jump"])
        assert.ok(ride(c, seed, name, { assistance }).finished, `${at} ${name}`);
    }
  for (const id of rivalOrder) {
    const run = new RivalRun(id, c, 147);
    run.start();
    while (run.race.phase === "skiing" && run.race.tick < 120 * 120) run.step();
    assert.deepEqual([run.race.phase, run.race.drops, run.race.falls, run.race.touched.size], ["finished", 0, 0, 0], id);
  }
});

test("a retry is the same run again, and its replay runs into the same ones at the same time", () => {
  const r = descent(), policy = lines.straight(c, 147), tape = new Recorder(), moves = new MoveRecorder();
  const run = (record) => {
    r.start();
    while (r.phase === "skiing") {
      const input = policy(r);
      r.step(input);
      if (record) (tape.sample(r, input), moves.sample(r, null));
    }
    return [r.time, r.nudges, r.knocks, [...r.touched.values()]];
  };
  const first = run(false);
  assert.ok(first[1] > 1 && first[2] > 1);
  assert.deepEqual(run(true), first);
  const live = new Map(r.touched), again = descent();
  const saved = { tape: tape.tape(r.time, r.time), moves: moves.moves };
  const replay = new Replay(saved, again, { ...none });
  assert.equal(again.touched.size, live.size);
  for (const [o, time] of live) {
    assert.ok(Math.abs(again.touched.get(o) - time) < 0.1);
    replay.seek(time - 0.3);
    assert.equal(again.since(o), null, "whole until then");
    replay.seek(time + 0.3);
    assert.ok(again.since(o) > 0.1);
  }
});

test("the drawn reindeer: no bone stretches, no hoof goes under the snow, and nothing jumps", () => {
  const { deerPose, deerBones } = core;
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let before;
  for (let i = 0; i < 900; i++) {
    const run = Math.min(1, i / 200), pose = deerPose(i / 90, run);
    for (const kind of ["fore", "hind"])
      for (const l of pose[kind]) {
        const { upper, lower, cannon } = deerBones[kind];
        assert.ok(Math.abs(far(l.root, l.bend) - upper) < 1e-9 && Math.abs(far(l.bend, l.heel) - lower) < 1e-9);
        assert.ok(Math.abs(far(l.heel, l.hoof) - cannon) < 1e-9);
        assert.ok(l.hoof[1] > -0.02 && l.hoof[1] < 0.6, `${i} ${kind} ${l.hoof[1]}`);
      }
    const joints = [...pose.fore, ...pose.hind].flatMap((l) => [l.bend, l.heel, l.hoof]);
    if (before) joints.forEach((j, k) => assert.ok(far(j, before[k]) < 0.1, `${i} ${k}: ${far(j, before[k])}`));
    before = joints;
  }
});
