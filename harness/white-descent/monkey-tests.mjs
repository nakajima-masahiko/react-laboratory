// The macaques that throw snowballs (monkeys.ts) on the plain stretches of
// four hidden courses.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines } from "./course-lines.mjs";

const { Descent, courses, secretValley, bearHollow, mirrorLake, reindeerPass } = core;
const { aim, ballAt, seat, CREEP, THROW, BALL, DOWN, Recorder, MoveRecorder, Replay, readSaved, ENGINE_VERSION } = core;
const homes = [secretValley, bearHollow, mirrorLake, reindeerPass];
const none = { steer: 0, tuck: false, brake: false };
const each = homes.flatMap((c) => c.monkeys.map((m) => [c, m, `${c.id} ${m.x} ${m.z}`]));
// One ball at a time, straight down the middle: without the pits, which some
// of BEAR HOLLOW's cubs sit among.
const open = new Map([[bearHollow, { ...bearHollow, pits: [] }]]);
const put = (c, x, z, speed) => {
  const r = new Descent(147, {}, undefined, open.get(c) ?? c);
  r.start();
  Object.assign(r, { x, z, speed, y: r.ground(x, z) });
  return r;
};
// Past one monkey, whose ball comes down in the middle; the others count as
// having hit already. to: where the skier goes once it is thrown.
const pass = (c, m, to = () => 0, press = () => false) => {
  const { z } = aim(m, -m.off),
    r = put(c, -m.off, z - THROW - 1, 20);
  c.monkeys.forEach((o) => o !== m && r.pelt(o, -9));
  while (r.z < z + 6) {
    assert.ok(r.time < 20, `${c.id} ${m.x} ${m.z}: stuck`);
    r.step({ ...none, jump: press(r, z) });
    if (r.sincePelt(m) !== null) continue;
    Object.assign(r, { x: r.z > z - 30 ? to(r) : -m.off, speed: 20 });
  }
  assert.ok(r.thrown(m), `${c.id} ${m.x} ${m.z}`);
  assert.ok(Math.abs(r.thrown(m).to.x) < 0.5);
  return r;
};

test("four hidden courses have monkeys; no other snapshot tells of them", () => {
  for (const c of courses) {
    const r = new Descent(147, {}, undefined, c);
    assert.equal(Boolean(c.monkeys?.length), homes.includes(c));
    assert.equal("monkey" in r.snapshot(), homes.includes(c));
  }
});

test("a ball comes from diagonally ahead, at 45 degrees, in sight for over 2.5 s", () => {
  for (const [c, m, at] of each) {
    assert.ok(THROW / c.cap.tuck > 2.5, at);
    const x = -m.off, r = put(c, x, aim(m, x).z - THROW - 1, 20);
    while (!r.thrown(m)) (r.step(none), Object.assign(r, { x }));
    const { from, to } = r.thrown(m);
    assert.ok(Math.abs(Math.abs(from.x - to.x) - (from.z - to.z)) < 1e-9 && from.z > to.z, at);
    let last = null;
    for (let p = r.z; p < to.z; p += 0.5) {
      const b = ballAt({ ...r.thrown(m), at: r.z, p });
      assert.ok(b.z > p && b.up > 0.5, `${at} ${p}`);
      if (last) assert.ok(Math.hypot(b.x - last.x, b.z - last.z) < 0.5 && Math.abs(b.up - last.up) < 0.25, `${at} ${p}`);
      last = b;
    }
  }
});

test("in its way it hits: slower, never down, once; to either side or in a jump one is clear of it", () => {
  for (const [c, m, at] of each) {
    const r = pass(c, m);
    assert.deepEqual([r.pelts, r.falls, r.strikes], [1, 0, 0], at);
    assert.ok(r.snapshot().monkey && r.speed < 16, `${at} ${r.speed}`);
    // By the width of a skier and a ball.
    for (const side of [-1, 1]) assert.equal(pass(c, m, () => side * (1.2 + BALL)).pelts, 0, `${at} ${side}`);
    assert.equal(pass(c, m, () => 0, (r, z) => r.z > z - 11 && r.z < z - 5).pelts, 0, at);
  }
});

test("going straight on, also at a slant, one is hit; whoever turns after the throw is not", () => {
  const c = mirrorLake, m = c.monkeys[1], { z } = aim(m, 0);
  for (const slant of [-0.12, 0, 0.12])
    for (const turn of [0, 2.5, -2.5]) {
      const r = put(c, -slant * (THROW + 20), z - THROW - 20, 20);
      c.monkeys.forEach((o) => o !== m && r.pelt(o, -9));
      while (r.z < z + 6) {
        r.step(none);
        const part = Math.max(0, Math.min(1, (r.z - z + 60) / 40));
        Object.assign(r, { x: slant * (r.z - z) + turn * part, speed: 20 });
      }
      assert.equal(r.pelts, turn ? 0 : 1, `${slant} ${turn}`);
    }
});

test("whoever stops is missed, and the ball does not hang in the air", () => {
  for (const [c, m, at] of each) {
    const x = -m.off, r = put(c, x, aim(m, x).z - THROW - 0.5, 20);
    while (!r.thrown(m)) (r.step(none), Object.assign(r, { x }));
    for (let t = 0; t < THROW / CREEP + 1; t += 1 / 120) (r.step({ ...none, brake: true }), Object.assign(r, { speed: 0 }));
    assert.ok(ballAt(r.thrown(m)).u >= DOWN && r.sincePelt(m) === null, at);
  }
});

test("the way round is out of reach where there is one, and nobody runs into a monkey", () => {
  for (const [c, m, at] of each) {
    if (m.up) {
      // Up in a tree: out of reach over any skier, on a trunk one steers round.
      assert.ok(m.up > 3 && seat(m, m.x, m.z) === m.x, at);
      assert.ok(c.obstacles().some((o) => o.type === "tree" && o.height > m.up + 3 && o.z === m.z && Math.abs(Math.abs(o.x - m.x) - 1) < 0.1), at);
      assert.ok(m.z < c.length, at);
      continue;
    }
    for (let x = -55; x <= 55; x += 0.5)
      for (let dz = -7; dz <= 7; dz++)
        assert.ok(Math.abs(seat(m, x, m.z + dz) - x) > 4.9, `${at} ${x}`);
    // Smoothly out of the way.
    for (let x = -55; x < 55; x += 0.25)
      for (let dz = -30; dz < 30; dz += 0.25)
        assert.ok(Math.abs(seat(m, x + 0.25, m.z + dz + 0.25) - seat(m, x, m.z + dz)) < 0.8);
    assert.equal(seat(m, 0, m.z - 40), m.x);
    const r = new Descent(147, {}, undefined, c);
    for (const o of r.obstacles) assert.ok(Math.hypot(o.x - m.x, o.z - m.z) > o.radius + 3, at);
    assert.equal(r.overDrop(m.x, m.z), null, at);
    assert.ok(m.z < c.length, at);
  }
});

test("a retry is the same run; its replay has every ball where it was; a run from before has none", () => {
  for (const c of homes) {
    const r = new Descent(147, {}, undefined, c), line = c === secretValley ? lines.fast : lines.straight;
    // (Straight on in SECRET VALLEY one drifts out of their reach.)
    const tape = new Recorder(), moves = new MoveRecorder(), live = [];
    const run = (record) => {
      const policy = line(c, 147);
      r.start();
      while (r.phase === "skiing") {
        const input = policy(r);
        r.step(input);
        if (record) (tape.sample(r, input), moves.sample(r, null), r.tick % 240 || live.push([r.time, c.monkeys.map((m) => r.thrown(m))]));
      }
      return [r.time, r.throws, r.pelts];
    };
    const first = run(false);
    assert.ok(first[1] > 1, `${c.id} ${first}`);
    assert.deepEqual(run(true), first, c.id);
    const met = c.monkeys.filter((m) => r.sincePelt(m) !== null), race = new Descent(147, {}, undefined, c);
    const saved = {
      v: 1, at: 1, engine: ENGINE_VERSION, course: c.id, weather: "clear", seed: 147, mode: "race", tricks: 0,
      run: { score: r.time, time: r.time, missed: 0, topSpeed: 90, falls: r.falls, splits: [] },
      tape: tape.tape(r.time, r.time), moves: moves.moves, monkeys: true,
    };
    const replay = new Replay(readSaved(JSON.parse(JSON.stringify(saved))), race, { ...none });
    replay.seek(r.time);
    assert.deepEqual(c.monkeys.filter((m) => race.sincePelt(m) !== null), met, c.id);
    for (const [time, balls] of [...live, ...[...live].reverse()]) {
      replay.seek(time);
      c.monkeys.forEach((m, i) => {
        const now = race.thrown(m), then = balls[i];
        assert.equal(now === null, then === null, `${c.id} ${time} ${i}`);
        if (now) assert.ok(Math.abs(now.p - then.p) < 1.5 && Math.abs(now.to.x - then.to.x) < 0.3, `${c.id} ${time} ${i}`);
      });
    }
    const older = { ...saved, monkeys: undefined }, old = new Descent(147, {}, undefined, c);
    new Replay(readSaved(older), old, { ...none }).seek(r.time);
    assert.ok(c.monkeys.every((m) => old.thrown(m) === null && old.sincePelt(m) === null), c.id);
  }
});
