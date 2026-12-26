// AVALANCHE RUN: snowballs and avalanches from the side, eagles that come up
// the hill, and the leap over a gorge (comers.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, courses, avalancheRun: c, medal, CREEP } = core;
const { runBalls, runSlides, runEagles, runSerows, runGorge, runLeap, runRound, runRidge, runWay } = core;
const { runHares, rollerAt, slideFront, slideShare, eagleAt, serowAt, strikes } = core;
const { RivalRun, rivalOrder, Recorder, MoveRecorder, Replay } = core;
const seeds = [147, 1, 23, 100041, 339056];
const none = { steer: 0, tuck: false, brake: false };
const descent = (seed = 147, options = {}) => new Descent(seed, options, undefined, c);
const put = (r, x, z, speed) => {
  r.start();
  Object.assign(r, { x, z, speed, y: r.ground(x, z) });
};

// All but one are taken for met already, so that only this one counts.
const only = (r, o) => c.comers.forEach((k) => k !== o && r.touched.set(k, -9));

test("only AVALANCHE RUN has snowballs, avalanches, eagles and a leap; SECRET VALLEY has hares and owls of its own, AURORA PIPE its boarders", () => {
  for (const o of courses.filter((o) => o !== c)) {
    assert.equal(o.leap, undefined);
    const kinds = new Set((o.comers ?? []).map((k) => k.kind));
    assert.deepEqual([...kinds].sort(), o === core.secretValley ? ["hare", "owl"] : o === core.auroraCourse ? ["boarder"] : []);
    const r = new Descent(147, {}, undefined, o);
    assert.equal(r.leaping, null);
    assert.equal(r.rumble, 0);
    if (o !== core.secretValley && o !== core.auroraCourse) assert.ok(!("ball" in (r.snapshot().traps ?? {})));
  }
  assert.ok(c.secret && runBalls.length === 11 && runSlides.length === 3 && runEagles.length === 9);
});

test("everything comes from ahead and is in sight in time: over 2.5 s for a skier at full speed", () => {
  const time = 2.5 * c.cap.tuck;
  for (const b of runBalls) {
    assert.ok(b.meet.z - b.at > time, `ball ${b.meet.z}`);
    // It meets the skier at the same place whoever comes, and is ahead till then.
    const at = rollerAt(b, b.meet.z);
    if (b.end === "burst") assert.ok(Math.hypot(at.x - b.meet.x, at.z - b.meet.z) < 1e-6, `${b.meet.z}`);
    let last = rollerAt(b, null);
    assert.deepEqual([last.x, last.z], [b.from.x, b.from.z]);
    for (let p = b.at; p < b.meet.z; p += 0.5) {
      const now = rollerAt(b, p), step = Math.hypot(now.x - last.x, now.z - last.z);
      assert.ok(now.z - b.r > p - 6 || b.meet.z - p < 6, `${b.meet.z} ${p}`);
      assert.ok(step < 0.75, `${b.meet.z} ${p} ${step}`);
      last = now;
    }
  }
  for (const s of runSlides) {
    assert.ok(s.z - s.half - s.at > time);
    // It lies still before the skier gets there: what is closed can be seen.
    assert.ok(s.by < s.z - s.half - 12 && slideShare(s, s.by) === 1);
  }
  for (const e of runEagles) {
    assert.ok(e.z - e.at > time);
    assert.deepEqual([eagleAt(e, e.z).x, eagleAt(e, e.z).z, eagleAt(e, e.z).up], [e.x, e.z, e.up]);
    let last = eagleAt(e, e.at);
    for (let p = e.at; p < e.z + 40; p += 0.5) {
      const now = eagleAt(e, p);
      assert.ok(now.z <= last.z && Math.abs(now.up - last.up) < 0.5);
      last = now;
    }
  }
  // A serow runs before its ball does, down the slope and clear of the run.
  for (const s of runSerows) {
    assert.ok(runBalls.some((b) => s.at < b.at && Math.abs(b.from.z - s.z) < 12));
    for (let p = s.at; p < s.at + 90; p++) assert.ok(serowAt(s, p).x > 25);
  }
});

test("whoever stops is not held up: a ball rolls on, and the way is free again", () => {
  for (const b of runBalls.filter((b) => b.end === "burst")) {
    const r = descent();
    put(r, runRound, b.at + 1, 0);
    for (let i = 0; i < 120 * 14; i++) (r.step({ ...none, brake: true }), Object.assign(r, { speed: 0 }));
    assert.equal(rollerAt(b, r.come(b)).u, 1, `${b.meet.z}`);
    assert.ok(r.come(b) - r.z > CREEP * 10);
    r.start();
    assert.equal(r.come(b), null);
  }
});

test("into a ball: one fall, and on down the hill; into an avalanche or an eagle: slower, never down", () => {
  for (const b of runBalls.filter((b) => b.end === "burst")) {
    const r = descent();
    put(r, b.meet.x, b.at - 2, 24);
    only(r, b);
    // Straight at where it will be, however the slope would turn the skis.
    while (r.z < b.meet.z + 8) (r.step(none), !r.fallRemaining && !r.touched.has(b) && Object.assign(r, { x: b.meet.x, speed: 24 }));
    assert.deepEqual([r.touched.has(b), r.falls], [true, 1], `${b.meet.z}`);
    assert.ok(r.snapshot().traps.ball === (r.since(b) < 1.6));
  }
  for (const [list, key] of [[runSlides, "slide"], [runEagles.filter((e) => e.up < 2), "eagle"]])
    for (const o of list) {
      const r = descent(), x = o.kind === "slide" ? o.x + o.side * 9 : o.x;
      put(r, x, o.z - 24, 20);
      r.approach(r.z, 0);
      let hit = false;
      only(r, o);
      while (r.z < o.z + 20) {
        r.step(none);
        if (!r.touched.has(o)) r.x = x;
        else hit ||= r.snapshot().traps[key];
      }
      assert.deepEqual([hit, r.falls, r.drops], [true, 0, 0], `${key} ${o.z}`);
    }
});

test("a high eagle: under it all is well, a jump runs into it, beside it one is clear", () => {
  const high = runEagles.find((e) => e.up === 2.7);
  assert.equal(strikes(high, high.z, high.x, high.z, 0), false);
  assert.equal(strikes(high, high.z, high.x, high.z, 1.2), true);
  assert.equal(strikes(high, high.z, high.x - 3, high.z, 1.2), false);
  for (const e of runEagles.filter((e) => e.up < 2)) assert.equal(strikes(e, e.z, e.x, e.z, 0), true);
});

test("a hare bounds across ahead of the skier, clear of the snow and the run-up; a brush costs speed, a jump clears it", () => {
  assert.equal(runHares.length, 3);
  for (const h of runHares) {
    assert.ok(h.meet.z - h.at > 2.5 * c.cap.tuck, `${h.meet.z}`);
    assert.ok(h.meet.z < runLeap.from - 100 || h.meet.z > runGorge.end + 100);
    for (const o of c.comers.filter((o) => o.kind === "ball" || o.kind === "slide")) assert.ok(Math.abs((o.z ?? o.meet.z) - h.meet.z) > 30);
    let last = rollerAt(h, null);
    for (let p = h.at; p < h.by + 5; p += 0.5) {
      const now = rollerAt(h, p), step = Math.hypot(now.x - last.x, now.z - last.z);
      assert.ok(step < 0.5 && (now.z > p + 2 || h.meet.z - p < 6), `${h.meet.z} ${p} ${step}`);
      last = now;
    }
    // It is there where the two ways meet, and touches nobody once it sits.
    assert.equal(strikes(h, h.meet.z, h.meet.x, h.meet.z, 0), true);
    assert.equal(strikes(h, h.meet.z, h.meet.x, h.meet.z, 1), false);
    assert.equal(strikes(h, h.by + 9, h.to.x, h.to.z, 0), false);
    const r = descent();
    put(r, h.meet.x, h.at - 2, 20);
    only(r, h);
    while (!r.touched.has(h) && r.z < h.meet.z + 5) (Object.assign(r, { x: h.meet.x, speed: 20 }), r.step(none));
    assert.ok(r.touched.has(h) && r.speed < 14 && r.snapshot().traps.hare, `${h.meet.z} ${r.speed}`);
    assert.deepEqual([r.falls, r.crashes, r.pecks], [0, 0, 0]);
  }
});

test("the way round and the quick way are free of everything, and the snow stops at the ridge", () => {
  for (const o of c.comers)
    for (let z = 90; z < c.length; z += 0.5) {
      // Any skier as fast as the snow creeps or faster is as far as it thinks.
      for (let d = -14; d <= 9; d += 3) assert.equal(strikes(o, z, runRound + d, z, 0), false, `${o.kind} ${z}`);
      if (z > 114 && z < 1196)
        for (const d of [-0.8, 0, 0.8])
          assert.equal(strikes(o, z, runWay(z) + d, z, z > runGorge.start && z < 1120 ? 3 : 0), false, `${o.kind} ${o.z ?? o.meet.z} ${z}`);
    }
  for (const b of runBalls) assert.ok(Math.min(b.from.x, b.to.x) - b.r > runRidge - 3, `${b.meet.z}`);
  for (const s of runSlides) for (let z = s.z - s.half; z < s.z + s.half; z++) assert.ok(slideFront(s, 1, z) > runRidge);
});

test("the leap: a press anywhere before the lip takes off at the lip and clears the gorge, landing on the skis", () => {
  for (const seed of seeds)
    for (const assistance of ["beginner", "expert"])
      for (const speed of [21, 24, 27])
        for (const early of [2, 12, 25, 40]) {
          const at = `${seed} ${assistance} ${speed} ${early}`, r = descent(seed, { assistance });
          put(r, -6, runLeap.z - early, speed);
          r.step({ ...none, tuck: speed > 24, jump: true });
          assert.equal(r.leaping, early > 1 ? "poised" : null, at);
          let air = 0;
          while (r.z < runGorge.end + 60) {
            r.step({ ...none, tuck: speed > 24 });
            if (!r.grounded) air = Math.max(air, r.airTime);
            else assert.ok(r.z < runLeap.z || r.z > runGorge.end, at);
          }
          assert.deepEqual([r.drops, r.falls, r.jumps], [0, 0, 1], at);
          assert.ok(air > 1.5 && r.lastImpactSpeed < 8.7, `${at} ${air} ${r.lastImpactSpeed}`);
        }
});

test("without a jump: into the gorge, back with room to gather speed, then the way round, then past it", () => {
  const r = descent();
  put(r, 0, runLeap.z - 30, 24);
  only(r, null);
  const seen = [];
  for (const back of c.narrows[0].back) {
    while (!r.fallRemaining) r.step(none);
    seen.push([r.x, r.z]);
    assert.deepEqual(seen.at(-1), [back.x, back.z]);
    while (r.fallRemaining) r.step(none);
    r.x = 0;
  }
  assert.equal(r.drops, 3);
  // From the first of them a jump is enough.
  const again = descent();
  put(again, 0, c.narrows[0].back[0].z, 0);
  while (again.z < runGorge.end + 50) again.step({ ...none, jump: again.z > runLeap.from + 5 && again.z < runLeap.z });
  assert.equal(again.drops, 0);
});

test("the way round has no drop, and nobody is thrown up by the ridge or the walls of the gorge", () => {
  for (const seed of seeds) {
    const r = descent(seed);
    for (let z = 0; z < c.length; z += 2)
      for (let x = -60; x <= -22; x += 2) assert.equal(r.overDrop(x, z), null);
    for (let z = 100; z < 1230; z += 2) {
      const slope = r.ground(runRound, z) - r.ground(runRound, z + 1);
      assert.ok(slope > 0.05 && slope < 0.62, `${seed} ${z} ${slope}`);
    }
  }
  const r = descent();
  for (const z of [140, 300, 420, 600, 760, 900, 1030, 1049, 1050.5, 1070, 1081, 1090])
    for (const side of [-1, 1])
      for (let d = 0; d < 5; d += 0.4) {
        const x = (z > 1000 ? runGorge.bank : runRidge) + side * d;
        if (r.overDrop(x, z)) continue;
        put(r, x, z, 24);
        r.heading = r.travelHeading = -side * 0.8;
        for (let i = 0; i < 60; i++) {
          r.step({ ...none, steer: -side });
          assert.ok(r.verticalSpeed < 6, `${z} ${x} ${r.verticalSpeed}`);
        }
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
        const run = descent(seed, { assistance }), policy = lines[name](c, seed);
        run.start();
        while (run.phase === "skiing") run.step(policy(run));
        assert.equal(run.touched.size, 0, `${at} ${name}`);
      }
      for (const name of ["straight", "random", "crash", "boundary", "no-jump"])
        assert.ok(ride(c, seed, name, { assistance }).finished, `${at} ${name}`);
    }
  const times = rivalOrder.map((id) => {
    const run = new RivalRun(id, c, 147);
    run.start();
    while (run.race.phase === "skiing" && run.race.tick < 120 * 120) run.step();
    assert.deepEqual([run.race.phase, run.race.drops, run.race.falls, run.race.touched.size], ["finished", 0, 0, 0], id);
    return run.race.time;
  });
  assert.deepEqual([...times].sort((a, b) => a - b), times);
});

test("a retry is the same run again, and in its replay all that came is where it was", () => {
  const r = descent(), policy = lines.straight(c, 147), tape = new Recorder(), moves = new MoveRecorder();
  const live = [];
  const run = (record) => {
    r.start();
    while (r.phase === "skiing") {
      const input = policy(r);
      r.step(input);
      if (record) (tape.sample(r, input), moves.sample(r, null), r.tick % 240 || live.push([r.time, c.comers.map((o) => r.come(o))]));
    }
    return [r.time, r.crashes, r.pecks, [...r.touched.values()]];
  };
  const first = run(false);
  assert.ok(first[1] > 3 && first[2] > 0);
  assert.deepEqual(run(true), first);
  const met = new Map(r.touched), again = descent();
  const replay = new Replay({ tape: tape.tape(r.time, r.time), moves: moves.moves }, again, { ...none });
  assert.deepEqual([...again.touched.keys()], [...met.keys()]);
  for (const [o, time] of met) assert.ok(Math.abs(again.touched.get(o) - time) < 0.1);
  // Forward and back again.
  for (const [time, fronts] of [...live, ...[...live].reverse()]) {
    replay.seek(time);
    c.comers.forEach((o, i) => {
      const p = again.come(o);
      assert.equal(p === null, fronts[i] === null, `${time} ${i}`);
      if (p !== null) assert.ok(Math.abs(p - fronts[i]) < 1.5, `${time} ${i}: ${p} ${fronts[i]}`);
    });
  }
});
