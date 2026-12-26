// The fork of BEAR HOLLOW, the bears asleep that one bounces off, and those
// that shake a tree (bear-tricks.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, courses, bearHollow: c, hollowLips, hollowWay, hollowRound, medal, pitAt } = core;
const { DASH, HASTE, dashAt, runInto, gallopPose, SHAKE, STARTLE, startler, startlePose, BACK, onBack, buried, shakerBear, snowfall, napPose, pitchPose, rubPose, tusslePose, broodAt, touchedKin, bodyOf, RUSH, bearBones: b, conditions, weatherOrder } = core;
const { Recorder, MoveRecorder, Replay, readSaved, ENGINE_VERSION, paced, paceOrder, RivalRun, rivalOrder } = core;
const none = { steer: 0, tuck: false, brake: false };
const seeds = [147, 1, 23, 100041, 339056];
const put = (x, z, speed, options = {}) => {
  const r = new Descent(147, options, undefined, c);
  r.start();
  Object.assign(r, { x, z, speed, y: r.ground(x, z) });
  return r;
};
const clean = (r) => [r.falls, r.drops, r.snapshot().collisions.strikes];
const { fork } = c;

test("only BEAR HOLLOW has them; no other course's snapshot changes", () => {
  for (const o of courses) {
    const has = o === c;
    assert.deepEqual([Boolean(o.fork), Boolean(o.sleepers), Boolean(o.shakers)], [has, has, has], o.id);
    assert.equal("bearTricks" in new Descent(147, {}, undefined, o).snapshot(), has, o.id);
  }
  assert.deepEqual([c.sleepers.length, c.shakers.length], [2, 3]);
});

test("cubs that romp: near each other, never through each other, their mother beside them, the middle and the clefts free", () => {
  for (const o of courses) assert.equal(Boolean(o.broods), o === c, o.id);
  assert.equal(c.broods.length, 2);
  for (const b of c.broods) {
    let last = null;
    const falls = [0, 0];
    for (let t = 0; t < 90; t += 1 / 30) {
      const { kin, romp } = broodAt(b, t, null), [m, one, two] = kin, at = `${b.z} ${t}`;
      const gap = Math.hypot(one.x - two.x, one.z - two.z);
      assert.ok(gap > 1 && gap < 1.6, `${at}: ${gap}`);
      assert.deepEqual([m.x, m.z, romp.sits, romp.play], [b.seat.x, b.seat.z, 1, 1]);
      for (const k of kin) {
        assert.ok(k.x > 6.5 && k.x < 17, at);
        assert.ok(c.cracks.every((o) => k.z < o.start - 6 || k.z > o.end + 6), at);
      }
      romp.down.forEach((d, i) => d === 1 && falls[i]++);
      if (last) kin.forEach((k, i) => assert.ok(Math.hypot(k.x - last[i].x, k.z - last[i].z) < 0.08, `${at}: ${i} jumps`));
      last = kin;
      for (const x of [-4, 0, 4]) for (let d = -6; d <= 6; d++) assert.equal(touchedKin(kin, x, b.z + d, 0), -1, at);
    }
    // Each has its turn on its back.
    assert.ok(falls[0] > 100 && falls[1] > 100);
  }
});

test("into a cub at play: slowed once, never down; its mother is there in a moment, stays, and goes back to sit", () => {
  for (const b of c.broods)
    for (const who of [1, 2])
      for (const speed of [6, 16, 26])
        for (const time of [30, 34, 38, 43]) {
          const k = broodAt(b, time + 3 / speed, null).kin[who], r = put(k.x, k.z - 3, speed), at = `${b.z} ${who} ${speed} ${time}`;
          r.time = time;
          while (!r.bumps && r.time < time + 2) (r.step(none), Object.assign(r, { x: k.x }));
          assert.equal(r.bumps, 1, at);
          const met = r.hug(b), s = r.snapshot().bearTricks;
          assert.equal(s.mother, met.who > 0, at);
          while (r.z < b.z + 9) (r.step(none), assert.ok(r.time < time + 14, `${at}: stuck`));
          assert.deepEqual([r.bumps, r.falls, r.drops], [1, 0, 0], at);
        }
  const [b] = c.broods, met = { who: 1, time: 30 }, far = (t) => Math.hypot(broodAt(b, t, met).kin[0].x - b.x, broodAt(b, t, met).kin[0].z - b.z);
  assert.ok(far(30) > 8 && far(30 + RUSH.there) < 2.8 && far(30 + RUSH.leaves) < 2.8 && far(30 + RUSH.back) > 8);
  let last = broodAt(b, 30, met), fast = 0;
  for (let t = 30; t < 45; t += 1 / 120) {
    const now = broodAt(b, t, met);
    now.kin.forEach((k, i) => {
      const v = Math.hypot(k.x - last.kin[i].x, k.z - last.kin[i].z) * 120;
      assert.ok(v < 9, `${t} ${i}: ${v} m/s`);
      if (!i) fast = Math.max(fast, v);
    });
    const [m, ...cubs] = now.kin;
    for (const k of cubs) assert.ok(Math.hypot(k.x - m.x, k.z - m.z) > bodyOf(0).half + 1, `${t}: into her cub`);
    last = now;
  }
  assert.ok(fast > 4.5 && last.romp.sits === 1 && last.romp.play === 1);
  // Run into herself, she stays where she is.
  assert.deepEqual([broodAt(b, 31, { who: 0, time: 30 }).kin[0].x, broodAt(b, 31, { who: 0, time: 30 }).romp.sits], [b.seat.x, 1]);
});

test("here cubs throw the snowballs, from where the macaques of the other courses would", () => {
  for (const o of courses) assert.equal(o.throwers, o === c ? "cubs" : undefined, o.id);
  assert.equal(c.monkeys.length, 9);
  // Three of them among the pits, none in one.
  const among = c.monkeys.filter((m) => m.z - Math.abs(m.x) > fork.split && m.z - Math.abs(m.x) < fork.join);
  assert.equal(among.length, 3);
  for (const m of among) assert.ok(c.pits.every((p) => Math.hypot(p.x - m.x, p.z - m.z) > p.r + 1.4), `${m.x} ${m.z}`);
  // They throw at whoever takes the short cut, and a clean line is missed.
  for (const seed of seeds) {
    const r = new Descent(seed, {}, undefined, c), press = lines.fast(c);
    r.start();
    while (r.z < fork.to) r.step(press(r));
    assert.ok(among.every((m) => r.thrown(m) && r.sincePelt(m) === null), `${seed}`);
    // None of them hits on the road.
    const q = new Descent(seed, {}, undefined, c), bend = lines.safe(c);
    q.start();
    while (q.z < fork.to) q.step(bend(q));
    assert.ok(among.every((m) => q.sincePelt(m) === null), `${seed} road`);
  }
  // The ball goes up behind the head, then over and forward.
  const [, ready] = pitchPose({ time: 0, raise: 1, swing: 0, rest: 0, glad: 0 }).arms, [, gone] = pitchPose({ time: 0, raise: 1, swing: 1, rest: 0, glad: 0 }).arms;
  assert.ok(ready.end[1] > ready.root[1] + 0.3 && ready.end[2] > ready.root[2] && gone.end[2] < gone.root[2] - 0.3);
});

test("the signs that warn of bears stand beside the way through the pits, clear of every pit and cub", () => {
  assert.equal(c.warnings.length, 4);
  for (const { x, z } of c.warnings) {
    assert.ok(z > fork.signs && z < fork.join && Math.abs(x - hollowWay(z)) > 5, `${z}`);
    assert.ok(c.pits.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + 1), `${z}`);
    assert.ok(c.monkeys.every((m) => Math.hypot(m.x - x, m.z - z) > 5), `${z}`);
  }
});

test("the fork: a wood on both sides of the road, none on it, no pit on it, and a belt between the two ways", () => {
  const trees = c.obstacles(147).filter((o) => o.type === "tree" && o.z > fork.split - 5 && o.z < fork.join + 5);
  assert.ok(trees.length > 60);
  for (const o of trees) assert.ok(Math.abs(o.x - fork.road(o.z)) > fork.half + 1, `${o.x} ${o.z}`);
  for (let z = fork.split; z <= fork.join; z++)
    for (let d = -fork.half; d <= fork.half; d++) assert.equal(pitAt(c.pits, fork.road(z) + d, z), null);
  // Trees near either edge all the way, so that the bends show; where the road
  // comes near the edge of the run, the trees beyond that do it.
  for (let z = fork.split + 8; z < fork.join - 8; z += 4)
    for (const side of [-1, 1])
      if (Math.abs(fork.road(z) + side * fork.half) < c.half - 9) assert.ok(trees.some((o) => Math.abs(o.z - z) < 14 && (o.x - fork.road(o.z)) * side > 0 && Math.abs(o.x - fork.road(o.z)) < fork.half + 9), `${z} ${side}`);
  // Straight down on the left, as before there was a wood, is open too.
  assert.ok(trees.every((o) => Math.abs(o.x - hollowRound) > 2));
  // It bends, and the short cut stays clear of the wood.
  const xs = Array.from({ length: 175 }, (_, i) => fork.road(fork.split + i));
  assert.ok(Math.max(...xs) - Math.min(...xs) > 14);
  for (let z = fork.split; z <= fork.join; z++) assert.ok(trees.every((o) => Math.hypot(o.x - hollowWay(z), o.z - z) > 8));
});

test("the road is slower and safe, the short cut faster: the same tucked run through both", () => {
  for (const assistance of ["beginner", "expert"])
    for (const seed of seeds) {
      const time = {};
      for (const line of ["safe", "fast"]) {
        const r = new Descent(seed, { assistance }, undefined, c), press = lines[line](c);
        r.start();
        let from = 0;
        while (r.z < fork.to) {
          if (r.z < fork.signs) from = r.time;
          r.step(press(r));
        }
        assert.deepEqual(clean(r), [0, 0, 0], `${line} ${assistance} ${seed}`);
        time[line] = r.time - from;
      }
      assert.ok(time.safe > time.fast + 2, `${assistance} ${seed}: ${JSON.stringify(time)}`);
    }
});

test("onto a bear asleep: high up, over the next cleft, down before the lip after it, and never a fall", () => {
  for (const s of c.sleepers)
    for (const assistance of ["beginner", "expert"])
      for (const speed of [17, 20, 24, 28])
        for (const dx of [-2, 0, 2])
          for (const input of [none, { ...none, tuck: true }]) {
            const at = `${s.z} ${assistance} ${speed} ${dx}`, r = put(s.x + dx, s.z - 12, speed, { assistance });
            while (!r.bounces && r.z < s.z + 5) r.step(input);
            assert.equal(r.bounces, 1, at);
            assert.ok(r.snapshot().bearTricks.bounce, at);
            const from = r.z, start = r.time, v = r.speed;
            let top = 0;
            while (!r.grounded) (r.step(input), (top = Math.max(top, r.y - r.ground(r.x, r.z))));
            assert.ok(top > 3.5 && top < 7, `${at}: ${top} m`);
            assert.ok(r.time - start > 1.7 && r.time - start < 2.5, `${at}: ${r.time - start} s`);
            assert.ok(r.speed > v * 0.9, `${at}: ${v} to ${r.speed}`);
            assert.deepEqual(clean(r), [0, 0, 0], at);
            // At any speed one arrives with, the cleft lies behind.
            if (speed >= 20) {
              const lip = hollowLips.find((z) => z > s.z), next = hollowLips.find((z) => z > lip);
              assert.ok(r.z > lip + 6.5 && r.z < next - 3, `${at}: ${from} to ${r.z}`);
            }
          }
});

test("from the air too, while low enough; past it, or high over it, nothing; and a hard landing elsewhere is still a fall", () => {
  const [s] = c.sleepers;
  for (const up of [0.2, 1, 1.8]) {
    const r = put(s.x, s.z - BACK.deep - 0.3, 20);
    Object.assign(r, { grounded: false, y: r.ground(r.x, r.z) + up, verticalSpeed: -8 });
    while (!r.bounces && r.z < s.z + 3) r.step(none);
    assert.deepEqual([r.bounces, r.falls], [1, 0], `${up}`);
  }
  for (const [x, up] of [[s.x + BACK.half + 0.4, 0], [s.x - BACK.half - 0.4, 0], [s.x, 4]]) {
    const r = put(x, s.z - 3, 24);
    if (up) Object.assign(r, { grounded: false, y: r.ground(x, r.z) + up });
    while (r.z < s.z + 3) r.step(none);
    assert.equal(r.bounces, 0, `${x} ${up}`);
  }
  assert.ok(onBack(s, s.x, s.z, 0) && !onBack(s, s.x, s.z, BACK.tall));
  const r = put(-40, 700, 15);
  Object.assign(r, { grounded: false, y: r.ground(-40, 700) + 12 });
  while (!r.grounded) r.step(none);
  assert.equal(r.falls, 1);
  // Once down from a bear, the next landing counts as ever.
  const q = put(s.x, s.z - 6, 20);
  while (!q.landings) q.step(none);
  Object.assign(q, { grounded: false, y: q.ground(q.x, q.z) + 12, verticalSpeed: 0, x: -40 });
  while (!q.grounded) q.step(none);
  assert.equal(q.falls, 1);
});

test("the middle stays free: neither bears asleep nor falling snow for one who goes on between them", () => {
  for (const s of c.sleepers) {
    assert.ok(Math.abs(s.x) - BACK.half > 5);
    for (const f of c.families) assert.ok(Math.abs(f.z - s.z) > f.along + 10);
    for (const o of c.cracks) assert.ok(s.z - BACK.deep > o.end + 5 || s.z + BACK.deep < o.start - 5);
  }
  for (const w of weatherOrder)
    for (const seed of [147, 1, 23]) {
      const course = conditions(c, w);
      for (const line of ["safe", "fast"]) {
        const r = new Descent(seed, {}, undefined, course), press = lines[line](course);
        r.start();
        while (r.phase === "skiing") r.step(press(r));
        assert.deepEqual([r.dumps, r.bounces, r.bumps], [0, 0, 0], `${w} ${seed} ${line}`);
      }
      for (const id of rivalOrder) {
        const run = new RivalRun(id, course, seed);
        run.start();
        while (run.race.phase === "skiing") run.step();
        assert.deepEqual([run.race.dumps, run.race.bounces, run.race.bumps], [0, 0, 0], `${w} ${seed} ${id}`);
      }
    }
  for (const [line, prize] of [["safe", "silver"], ["fast", "gold"]])
    for (const seed of seeds) assert.equal(medal(ride(c, seed, line).score, c.medals), prize, `${line} ${seed}`);
});

test("a shaken tree: seen to shake for 2.5 s, its snow down on one side; under it slowed once, beside it never", () => {
  for (const s of c.shakers) {
    const start = Math.max(0, s.z - 85);
    // On the road one follows its bends.
    const lane = (x, z) => (s.z > fork.split && s.z < fork.join ? x + fork.road(Math.max(fork.split, z)) - fork.road(s.z) : x);
    for (const speed of [14, 21, 28]) {
      const at = `${s.z} ${speed}`;
      const go = (x) => {
        const r = put(lane(x, start), start, speed);
        let begun = null, before = 0, after = 0;
        while (r.z < s.z + s.to.r + 2) {
          assert.ok(r.time < 20, at);
          Object.assign(r, { x: lane(x, r.z), speed, heading: 0, travelHeading: 0 });
          before = r.speed;
          r.step(none);
          if (r.shakes && begun === null) begun = r.time;
          if (r.dumps && !after) (after = r.speed, assert.ok(r.time - begun >= 2.4 && r.snapshot().bearTricks.snow, `${at} ${r.time - begun}`), assert.ok(after < 0.65 * before, at));
        }
        return r;
      };
      assert.equal(go(s.to.x).dumps, 1, at);
      // The other side, a skier's width from the edge of it.
      const other = Math.sign(s.to.x - s.x);
      const r = go(s.to.x + other * (s.to.r + 0.7));
      assert.deepEqual([r.shakes, r.dumps, ...clean(r)], [1, 0, 0, 0, 0], at);
    }
    // Room to that side: for one on the road, half of it.
    const edge = s.to.x + Math.sign(s.to.x - s.x) * s.to.r;
    if (s.z > fork.split && s.z < fork.join) assert.ok(Math.abs(edge - (fork.road(s.z) + Math.sign(s.to.x - s.x) * fork.half)) > 7);
    // One who stops lets it come down, and goes on past it.
    const r = put(s.to.x, s.z - 30, 12);
    r.rustle(s.z - 60, 0);
    for (let i = 0; i < 120 * 8; i++) r.step({ ...none, brake: true });
    assert.equal(snowfall(s, r.shook(s)).down, 1);
    assert.equal(buried(s, r.shook(s), s.to.x, s.z), false);
    while (r.z < s.z + 4) r.step(none);
    assert.deepEqual([r.dumps, r.falls], [0, 0]);
  }
});

test("its partner across the run: up before one gets there, on the far side of the snow, with room between; into it slowed once", () => {
  for (const s of c.shakers) {
    const { scare } = s, side = Math.sign(s.to.x - s.x), free = side * (scare.x - s.to.x) - s.to.r - STARTLE;
    assert.ok(free > 4.5, `${s.z}: ${free} m`);
    assert.ok(side * (scare.from - scare.x) > 0);
    assert.equal(startler(s, null).up, 0);
    assert.equal(startler(s, s.z - SHAKE + 9).up, 1);
    // Where it stops it is a good way ahead of the skier.
    const at = startler(s, scare.z - 32);
    assert.ok(Math.abs(at.x - scare.x) < 0.1, `${s.z}: ${at.x}`);
    assert.ok(c.pits.every((p) => Math.hypot(p.x - scare.x, p.z - scare.z) > p.r + 2));
    assert.ok(c.obstacles(147).every((o) => Math.hypot(o.x - scare.x, o.z - scare.z) > 3));
    for (const speed of [6, 14, 26]) {
      const r = put(scare.x + 0.2, scare.z - 6, speed), at = `${s.z} ${speed}`;
      r.rustle(s.z - SHAKE, 0);
      r.shaking.set(s, scare.z - 6);
      while (r.z < scare.z + 5) (r.step(none), assert.ok(r.time < 12, `${at}: stuck`));
      assert.deepEqual([r.bumps, r.falls, r.drops], [1, 0, 0], at);
    }
    // Through the middle of the room between, nothing.
    const x = scare.x + side * -1 * (STARTLE + free / 2), r = put(x, scare.z - 60, 24);
    let told = false;
    while (r.z < s.z + 8) (Object.assign(r, { x: s.z > fork.split && s.z < fork.join && r.z < scare.z - 8 ? fork.road(r.z) : x, heading: 0, travelHeading: 0 }), r.step(none), (told ||= r.snapshot().bearTricks.roar));
    assert.deepEqual([told, r.bumps, r.dumps, r.falls], [true, 0, 0, 0], `${s.z}`);
  }
});

test("bears run across before the finish: never faster than a bear, off the lane as one comes, and a wide way through both", () => {
  for (const o of courses) assert.equal(Boolean(o.dashers), o === c, o.id);
  assert.equal(c.dashers.length, 2);
  for (const d of c.dashers) {
    const { z } = d.way, at = `${z}`;
    assert.ok(z > hollowLips.at(-1) + 40 && z < c.length - 8, at);
    let last = null, crossed = 0;
    for (let p = z - DASH; p < z + 60; p += 0.25) {
      const k = dashAt(d, p);
      assert.ok(Math.abs(k.x) < 17.5 && Math.abs(k.z - z) < 2.3, at);
      if (last) {
        assert.ok(Math.hypot(k.x - last.x, k.z - last.z) < 0.25 * 0.6, `${at} ${p}: jumps`);
        if (p < z && Math.sign(k.x) !== Math.sign(last.x)) crossed++;
      }
      last = k;
    }
    // A brown bear does 15 m/s; the fastest skier 28.
    assert.ok(HASTE * c.cap.tuck < 15.5);
    assert.ok(crossed >= 2, `${at}: ${crossed}`);
    // Into it, whatever the speed: slowed once, never down, never stuck.
    for (const speed of [6, 14, 26]) {
      const r = put(dashAt(d, z).x, z - 12, speed);
      r.gallop(z - 12, 0);
      while (r.z < z + 5) (Object.assign(r, { x: dashAt(d, r.dashed(d)).x }), r.step(none), assert.ok(r.time < 15, at));
      assert.deepEqual([r.bumps, r.falls, r.drops], [1, 0, 0], `${at} ${speed}`);
    }
  }
  // One who holds a line anywhere in the middle passes both. (Slower than
  // CREEP the bears run on by themselves, in full view.)
  for (let x = -11; x <= 5; x += 0.5)
    for (const speed of [15, 21, 28]) {
      const r = put(x, 1040, speed);
      while (r.phase === "skiing" && r.z < 1104) (Object.assign(r, { x, speed, heading: 0, travelHeading: 0 }), r.step(none));
      assert.deepEqual([r.bumps, r.dashes], [0, 2], `${x} ${speed}`);
    }
  // Or jumps over it.
  const [d] = c.dashers, k = dashAt(d, d.way.z);
  assert.ok(runInto(k, k.x, k.z, 0) && !runInto(k, k.x, k.z, 1.6));
  // They do not wait for one who stops.
  const r = put(-3, 1070, 10);
  let from = null, to = null;
  for (let i = 0; i < 120 * 6; i++) (r.step({ ...none, brake: true }), Object.assign(r, { speed: 0 }), i === 240 && (from = dashAt(d, r.dashed(d)).walked), i === 360 && (to = dashAt(d, r.dashed(d)).walked));
  assert.ok(to - from > 5);
});

test("into the bear by its tree: turned aside, never stuck", () => {
  for (const s of c.shakers)
    for (const speed of [4, 14, 26]) {
      const b = shakerBear(s), r = put(b.x, b.z - 4, speed);
      while (r.z < b.z + 4) {
        r.step(none);
        assert.ok(r.time < 9, `${s.z} ${speed}`);
      }
    }
});

test("at every pace a retry is the same run, and its replay shows the bounces and the snow; one from before has neither", () => {
  for (const p of paceOrder) {
    const home = paced(c, p), r = new Descent(147, {}, undefined, home), tape = new Recorder(), moves = new MoveRecorder(), live = [];
    const goals = [...home.broods.map((b) => ({ x: b.x, z: b.z })), ...home.sleepers.map((s) => ({ x: s.x, z: s.z })), ...home.shakers.map((s) => ({ x: s.to.x, z: s.z }))].sort((a, b) => a.z - b.z);
    const run = (record) => {
      r.start();
      while (r.phase === "skiing") {
        const t = goals.find((g) => g.z + 2 > r.z && g.z - 75 < r.z) ?? { x: r.z < 380 || r.z > 560 ? -8 : fork.road(r.z + 14), z: r.z + 20 };
        const x = r.z > 350 && r.z < 555 && r.z < 465 ? fork.road(Math.max(fork.split, r.z + 14)) : t.x;
        const input = { ...none, steer: Math.max(-1, Math.min(1, (Math.atan2(x - r.x, Math.max(12, Math.min(24, t.z - r.z))) - r.heading) * 3)), jump: r.grounded && hollowLips.some((z) => r.z > z - 4 && r.z < z) };
        r.step(input);
        if (record) (tape.sample(r, input), moves.sample(r, null), r.tick % 60 || live.push([r.time, home.shakers.map((s) => r.shook(s)), home.dashers.map((d) => r.dashed(d))]));
      }
      return [r.time, r.bounces, r.shakes, r.dumps];
    };
    const first = run(false);
    assert.ok(first[1] === 2 && first[2] === 3 && first[3] >= 2, `${p} ${first}`);
    assert.deepEqual(run(true), first);
    const saved = {
      v: 1, at: 1, engine: ENGINE_VERSION, course: c.id, weather: "clear", ...(home.pace ? { pace: p } : {}), seed: 147, mode: "race", tricks: 0,
      run: { score: r.time / r.pace, time: r.time / r.pace, missed: 0, topSpeed: 90, falls: r.falls, splits: [] },
      tape: tape.tape(r.time / r.pace, r.time), moves: moves.moves, monkeys: true, families: true, bearTricks: true,
    };
    const race = new Descent(147, {}, undefined, home), replay = new Replay(readSaved(JSON.parse(JSON.stringify(saved))), race, { ...none });
    replay.seek(r.time / r.pace);
    const near = (a, b, at) => (b === null ? assert.equal(a, null, at) : assert.ok(a !== null && Math.abs(a - b) < 0.2, `${at}: ${a} ${b}`));
    for (const b of home.broods) assert.equal(race.hug(b)?.who, r.hug(b)?.who, `${p} ${b.z}`);
    for (const s of home.sleepers) near(race.sinceBounce(s), r.sinceBounce(s), `${p} bounce ${s.z}`);
    for (const s of home.shakers) near(race.sinceDump(s), r.sinceDump(s), `${p} snow ${s.z}`);
    for (const [time, come, ran] of [...live, ...[...live].reverse()]) {
      replay.seek(time / r.pace);
      home.dashers.forEach((d, i) => assert.ok(ran[i] === null || Math.abs((race.dashed(d) ?? ran[i] - 1) - ran[i]) < 1.5, `${p} ${time} ${d.way.z}`));
      home.shakers.forEach((s, i) => assert.ok(come[i] === null || Math.abs((race.shook(s) ?? come[i] - 1) - come[i]) < 1.5, `${p} ${time} ${s.z}`));
    }
    assert.ok(home.broods.some((b) => r.hug(b)));
    const old = new Descent(147, {}, undefined, home);
    new Replay(readSaved({ ...saved, bearTricks: undefined }), old, { ...none }).seek(r.time / r.pace);
    assert.ok(old.alone && home.sleepers.every((s) => old.sinceBounce(s) === null) && home.shakers.every((s) => old.shook(s) === null && old.sinceDump(s) === null));
  }
});

test("the drawn bears: no bone stretches, asleep nothing is under the snow, and the feet of the one that rubs its back stay put", () => {
  const len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  let feet;
  for (let i = 0; i <= 200; i++) {
    const push = Math.sin(i / 9), nap = napPose({ time: i / 20, up: i / 200 }), rub = rubPose({ time: i / 20, push, look: 0 });
    const u = i / 200, throws = pitchPose({ time: i / 20, raise: Math.min(1, u * 4), swing: Math.max(0, Math.min(1, u * 8 - 3)), rest: Math.max(0, u * 2 - 1), glad: i % 3 ? 0 : u });
    const romps = tusslePose({ time: i / 20, down: u, play: 1, upon: 0 }), upon = tusslePose({ time: i / 20, down: 0, play: 1, upon: u });
    const starts = startlePose({ time: i / 20, walk: i / 5, moving: 1, up: u });
    for (const s of [nap, rub, gallopPose({ time: i / 20, bound: i / 40, moving: 1, look: 0 }), throws, romps, upon, starts])
      for (const [limbs, one, two] of [[s.arms, b.humerus, b.forearm], [s.legs, b.femur, b.shin]])
        for (const l of limbs) assert.ok(Math.abs(len(l.root, l.bend) - one) < 1e-9 && Math.abs(len(l.bend, l.end) - two) < 1e-9, `${i}`);
    for (const l of [...nap.arms, ...nap.legs]) for (const at of [l.root, l.bend, l.end]) assert.ok(at[1] > 0.05, `${i}: ${at}`);
    const now = rub.legs.map((l) => l.end);
    if (feet) now.forEach((e, k) => assert.ok(len(e, feet[k]) < 1e-6, `${i}: a foot slips`));
    feet = now;
  }
});
