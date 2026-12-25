// The mother bears that wander with two cubs between the jumps of BEAR HOLLOW
// (cubs.ts), and how they walk (bear-walk.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { core, ride } from "./course-lines.mjs";

const { Descent, courses, bearHollow: c, hollowLips, hollowRound, medal } = core;
const { kinAt, bodyOf, nearest, touchedKin, HALT, STROLL, Recorder, MoveRecorder, Replay, readSaved, ENGINE_VERSION, paced, paceOrder } = core;
const none = { steer: 0, tuck: false, brake: false };
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const put = (x, z, speed, time = 0) => {
  const r = new Descent(147, {}, undefined, c);
  r.start();
  Object.assign(r, { x, z, speed, time, y: r.ground(x, z) });
  return r;
};
const each = c.families.map((f) => [f, `family at ${f.z}`]);

test("only BEAR HOLLOW has them: four mothers with two cubs each, between the jumps", () => {
  for (const o of courses) assert.equal(Boolean(o.families?.length), o === c, o.id);
  assert.equal(c.families.length, 4);
  for (const [f, at] of each) {
    assert.equal(kinAt(f, 0).length, 3, at);
    assert.ok(f.z > hollowLips[0] && f.z < hollowLips.at(-1), at);
  }
});

test("they wander without a jerk, nose first, near each other and never through each other", () => {
  for (const [f, at] of each) {
    let last = kinAt(f, 0), slow = 9, fast = 0;
    for (let t = 1 / 30; t < 150; t += 1 / 30) {
      const kin = kinAt(f, t);
      kin.forEach((k, i) => {
        const d = { x: (k.x - last[i].x) * 30, z: (k.z - last[i].z) * 30 }, v = Math.hypot(d.x, d.z);
        assert.ok(v < (i ? 4.2 : 2.6), `${at} ${t} ${i}: ${v} m/s`);
        assert.ok(k.to.x * last[i].to.x + k.to.z * last[i].to.z > 0.94, `${at} ${t} ${i} turns too fast`);
        if (v > 0.8) assert.ok((d.x * k.to.x + d.z * k.to.z) / v > 0.6, `${at} ${t} ${i} walks sideways`);
        if (!i) (slow = Math.min(slow, v), fast = Math.max(fast, v));
      });
      const [m, a, b] = kin;
      for (const [k, i] of [[a, 1], [b, 2]]) {
        assert.ok(far(k, m) < 7, `${at} ${t} ${i} is lost`);
        // From the middle of a cub to its mother's body.
        assert.ok(far(k, nearest(m, 0, k.x, k.z)) > 0.9, `${at} ${t} ${i} in its mother`);
      }
      assert.ok(far(a, b) > 1.1, `${at} ${t} cubs`);
      last = kin;
    }
    assert.ok(slow < 0.6 && fast > 1.8 && STROLL > 1, `${at} ${slow} ${fast}`);
  }
});

test("off the clefts, the lips and the way round; past every one a wide way stays open at any time", () => {
  for (const [f, at] of each)
    for (let t = 0; t < 200; t += 0.25) {
      const kin = kinAt(f, t);
      kin.forEach((k, i) => {
        for (const s of [-1, 1]) {
          const end = { x: k.x + k.to.x * bodyOf(i).half * s, z: k.z + k.to.z * bodyOf(i).half * s };
          assert.ok(c.cracks.every((o) => end.z < o.start - 5 || end.z > o.end + 0.5), `${at} ${t} ${i}: ${end.z}`);
          assert.ok(end.x > hollowRound + 15 && Math.abs(end.x) < 19, `${at} ${t} ${i}`);
        }
      });
      // As wide as six skiers, within the lane of the jumps.
      let free = 0, widest = 0;
      for (let x = -18; x <= 18; x += 0.25) {
        const hit = [-6, -4.5, -3, -1.5, 0, 1.5, 3, 4.5, 6].some((d) => touchedKin(kin, x, f.z + d, 0) >= 0);
        widest = Math.max(widest, (free = hit ? 0 : free + 0.25));
      }
      assert.ok(widest > 6, `${at} ${t}: ${widest}`);
    }
});

test("three keep out of the middle; over the one behind the cleft a jump carries, whenever and however fast", () => {
  for (const [f, at] of each) {
    if (f.x) {
      for (let t = 0; t < 200; t += 0.1)
        for (let d = -7; d <= 7; d += 0.5) for (const x of [-2.5, 0, 2.5]) assert.equal(touchedKin(kinAt(f, t), x, f.z + d, 0), -1, `${at} ${t}`);
      continue;
    }
    const lip = hollowLips.filter((z) => z < f.z).at(-1);
    for (const speed of [16, 20, 24, 28])
      for (let t = 0; t < 60; t += 2.5) {
        const r = put(0, lip - 12, speed, t);
        while (r.z < f.z + 8) r.step({ ...none, tuck: true, jump: r.grounded && r.z > lip - 4 && r.z < lip });
        assert.deepEqual([r.bumps, r.drops, r.falls], [0, 0, 0], `${at} ${speed} ${t}`);
      }
  }
});

test("into one of them: slowed, once, never down, never stuck; it sits, all wait, and they walk on", () => {
  for (const [f, at] of each)
    for (const who of [0, 1, 2])
      for (const speed of [5, 14, 26])
        for (let t = 0; t < 60; t += 6.5) {
          const name = `${at} ${who} ${speed} ${t}`, k = kinAt(f, t + 3 / speed)[who], r = put(k.x, k.z - 3, speed, t);
          while (!r.bumps && r.time < t + 2) (r.step(none), Object.assign(r, { x: k.x }));
          // Another of the three may have been in the way.
          assert.equal(r.bumps, 1, name);
          assert.ok(r.snapshot().traps.bear && r.speed < 0.65 * Math.max(speed, 8), name);
          const met = r.hug(f), then = r.kin(f);
          while (r.z < f.z + 9) {
            r.step(none);
            assert.ok(r.time < t + 14, `${name}: stuck at ${r.x} ${r.z}`);
            if (r.time < met.time + HALT) assert.deepEqual(r.kin(f), then, name);
          }
          assert.deepEqual([r.bumps, r.falls, r.drops], [1, 0, 0], name);
          r.time = met.time + HALT + 1;
          assert.ok(far(r.kin(f)[0], then[0]) < 3.5, name);
        }
});

test("the autopilot meets none of them, on the safe way, over the jumps, and with every assistance", () => {
  for (const assistance of ["beginner", "expert"])
    for (const seed of [147, 1, 23, 100041, 339056])
      for (const [line, prize] of [["safe", "silver"], ["fast", "gold"]]) {
        const r = ride(c, seed, line, { assistance }), at = `${assistance} ${seed} ${line}`;
        assert.deepEqual([r.finished, r.falls, r.drops], [true, 0, 0], at);
        assert.equal(medal(r.score, c.medals), prize, at);
      }
  // Down the middle, pressing jump at every lip.
  for (const speed of [15, 20, 26])
    for (let t = 30; t < 60; t += 2) {
      const r = put(0, 676, speed, t);
      while (r.z < 1010) r.step({ ...none, tuck: true, jump: r.grounded && hollowLips.some((z) => r.z > z - 4 && r.z < z) });
      assert.deepEqual([r.jumps, r.bumps, r.drops, r.falls], [7, 0, 0, 0], `${speed} ${t}`);
    }
});

test("at every pace a retry is the same run; its replay has them where they were, the bump and all; one from before has none", () => {
  for (const p of paceOrder) for (const at of [0, 1, 2]) {
    const home = paced(c, p), r = new Descent(147, {}, undefined, home), tape = new Recorder(), moves = new MoveRecorder(), live = [];
    const run = (record) => {
      r.start();
      while (r.phase === "skiing") {
        // At this one of every family, over the clefts.
        const f = c.families.find((f) => f.z + 4 > r.z && f.z - 60 < r.z), aim = f ? r.kin(f)[at].x : hollowRound;
        const input = {
          ...none,
          steer: Math.max(-1, Math.min(1, (Math.atan2(aim - r.x, 16) - r.heading) * 3)),
          jump: r.grounded && hollowLips.some((z) => r.z > z - 4 && r.z < z),
        };
        r.step(input);
        if (record) (tape.sample(r, input), moves.sample(r, null), r.tick % 120 || live.push([r.time, c.families.map((f) => r.kin(f)[0])]));
      }
      return [r.time, r.bumps];
    };
    const first = run(false);
    assert.ok(first[1] > 0, `${at} ${first}`);
    assert.deepEqual(run(true), first);
    const saved = {
      v: 1, at: 1, engine: ENGINE_VERSION, course: c.id, weather: "clear", ...(home.pace ? { pace: p } : {}), seed: 147, mode: "race", tricks: 0,
      run: { score: r.time / r.pace, time: r.time / r.pace, missed: 0, topSpeed: 90, falls: r.falls, splits: [] },
      tape: tape.tape(r.time / r.pace, r.time), moves: moves.moves, monkeys: true, families: true,
    };
    const race = new Descent(147, {}, undefined, home), replay = new Replay(readSaved(JSON.parse(JSON.stringify(saved))), race, { ...none });
    replay.seek(r.time / r.pace);
    for (const [f, name] of each) assert.equal(race.hug(f)?.who, r.hug(f)?.who, `${name} ${at} ${p}`);
    for (const [time, mothers] of [...live, ...[...live].reverse()]) {
      replay.seek(time / r.pace);
      c.families.forEach((f, i) => assert.ok(far(race.kin(f)[0], mothers[i]) < 0.6, `${at} ${time} ${f.z}`));
    }
    const old = new Descent(147, {}, undefined, home);
    new Replay(readSaved({ ...saved, families: undefined }), old, { ...none }).seek(r.time / r.pace);
    assert.ok(old.absent && c.families.every((f) => old.hug(f) === null));
  }
});

test("the drawn walk: no bone stretches, joints bend the right way, standing feet stay put on the snow", () => {
  const { walkPose, bearBones: b, ANKLE, WRIST, BEAR_STRIDE } = core;
  const len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  let before;
  for (let i = 0; i < 1500; i++) {
    const down = i < 700 ? 0 : Math.max(0, Math.min(1, Math.sin(i / 60) * 1.5)), stride = i / 90;
    const s = walkPose({ time: i / 60, stride, moving: 1 - down, down, look: 0, sniff: 0 });
    for (const [limbs, one, two] of [[s.arms, b.humerus, b.forearm], [s.legs, b.femur, b.shin]])
      for (const l of limbs) assert.ok(Math.abs(len(l.root, l.bend) - one) < 1e-9 && Math.abs(len(l.bend, l.end) - two) < 1e-9, `${i}`);
    if (!down) {
      for (const { root, bend, end } of s.legs) assert.ok(bend[2] < (root[2] + end[2]) / 2, `${i} knee`);
      for (const { root, bend, end } of s.arms) assert.ok(bend[2] > (root[2] + end[2]) / 2, `${i} elbow`);
      const feet = [...s.legs.map((l) => [l.end, ANKLE]), ...s.arms.map((l) => [l.end, WRIST])];
      assert.ok(feet.filter(([e, h]) => e[1] < h + 0.015).length >= 2, `${i}: on the snow`);
      // What stands goes back exactly as fast as the bear goes on.
      if (before?.feet) feet.forEach(([e, h], k) => {
        const [o] = before.feet[k];
        if (e[1] < h + 1e-6 && o[1] < h + 1e-6 && e[2] > o[2]) assert.ok(Math.abs(e[2] - o[2] - BEAR_STRIDE / 90) < 1e-3, `${i} ${k} slides`);
      });
      before = { feet, joints: null };
    }
    const joints = [...s.arms, ...s.legs].flatMap((l) => [l.bend, l.end]);
    if (before?.last) joints.forEach((j, k) => assert.ok(len(j, before.last[k]) < 0.12, `${i}: a joint jumps`));
    before = { ...before, last: joints, ...(down ? { feet: null } : {}) };
  }
});
