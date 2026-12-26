// ALPEN BAHN (alpen-bahn.ts), the first course of the world tour.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, courses, alpenBahn: course, alpenLane, ARCH, BRIDGE, TUNNEL, railX, railUp, railEnd, railY, trainFront, wayAt, mateAt } = core;

test("the world tour is its five courses, none of them secret; only they have fences, and only this one a railway", () => {
  assert.ok(courses.includes(course) && course.world && !course.secret);
  assert.deepEqual(courses.filter((c) => c.world).map((c) => c.id), ["alpen-bahn", "snow-shrine", "fjord-run", "prayer-ridge", "ember-run"]);
  for (const c of courses.filter((c) => !c.world)) assert.deepEqual([c.lane, c.world], [undefined, undefined], c.id);
  for (const c of courses.filter((c) => c !== course)) assert.equal(c.railway, undefined, c.id);
});

test("every line comes to the finish without a fall, the clean ones in about a minute", () => {
  for (const seed of [147, 23, 9001])
    for (const name of Object.keys(lines)) {
      const o = ride(course, seed, name);
      assert.ok(o.finished, `${name} ${seed}`);
      if (["fast", "safe", "straight", "tuck"].includes(name)) assert.equal(o.falls + o.strikes, 0, JSON.stringify(o));
      if (seed === 147) console.log(o.line, o.score, "missed", o.missed, "falls", o.falls, "strikes", o.strikes, "air", o.air);
    }
  const fast = ride(course, 147, "fast");
  // Straight down the middle is not enough: the gates have to be skied.
  assert.ok(ride(course, 147, "tuck").missed >= 9);
  assert.ok(fast.missed === 0 && fast.time > 50 && fast.time < 60, JSON.stringify(fast));
});

test("no skier gets through the fence on to the railway, or is stopped by it", () => {
  for (const steer of [-1, 1]) {
    const r = new Descent(147, {}, undefined, course);
    r.start();
    while (r.phase === "skiing" && r.tick < 240 * 90) {
      r.step({ steer, tuck: true, brake: false });
      const [left, right] = alpenLane(r.z);
      assert.ok(r.x >= left - 1e-9 && r.x <= right + 1e-9, `${r.x} ${r.z}`);
      // Clear of the train, but where it is high overhead.
      const under = [BRIDGE, ARCH].some((b) => r.z > b.from && r.z < b.to) && railUp(r.z) > 7;
      if (r.z < railEnd && !under) assert.ok(Math.abs(railX(r.z) - r.x) > 2.4, `${r.x} ${r.z}`);
    }
    assert.equal(r.phase, "finished");
  }
});

test("there is room under the bridge, and the train is on it as the skier comes", () => {
  const r = new Descent(147, {}, undefined, course);
  for (let z = BRIDGE.from; z <= BRIDGE.to; z += 1)
    // The iron reaches 4.2 m below the rails at its ends.
    if (Math.abs(railX(z)) < 11) assert.ok(railY(z) - 4.2 - r.ground(railX(z), z) > 4.5, String(z));
  const front = trainFront(BRIDGE.z - 20);
  assert.ok(front > BRIDGE.z && front - 45 < BRIDGE.z);
});

test("the great arch spans the piste: room to both sides and overhead, with the train on it", () => {
  const r = new Descent(147, {}, undefined, course);
  let across = 0;
  for (let z = ARCH.from; z <= ARCH.to; z += 0.5) {
    const x = railX(z),
      [left, right] = alpenLane(z);
    // Its two piers, 4.6 m wide and set askew, stand outside the fence.
    if (Math.abs(Math.abs(x) - ARCH.half) < 0.3) assert.ok(x < left - 2.3 || x > right + 2.3, `${x} ${z}`);
    if (x < left || x > right) continue;
    across++;
    assert.ok(railY(z) - r.ground(x, z) > 9, String(z));
  }
  assert.ok(across > 20);
  const front = trainFront(925);
  assert.ok(front > 966 && front - 45 < 966, String(front));
});

test("the train is out of sight in the rock while the skier goes through the hamlet", () => {
  for (let z = 690; z < 800; z += 5) assert.ok(trainFront(z) - 45 > TUNNEL.from && trainFront(z) < TUNNEL.to, String(z));
  const r = new Descent(147, {}, undefined, course);
  // The rock is over the roof of the train all the way.
  for (let z = TUNNEL.from + 6; z < TUNNEL.to - 6; z += 2) assert.ok(r.ground(railX(z), z) > railY(z) + 5, String(z));
});

test("the train only goes forward, never far from the skier, and waits at the station", () => {
  let last = trainFront(0);
  for (let z = 0; z <= course.length; z += 0.5) {
    const at = trainFront(z);
    assert.ok(at >= last - 1e-9 && at - last < 1.1, String(z));
    assert.ok(at - z > -7 && at - z < 90, `${z} ${at}`);
    last = at;
  }
  assert.ok(last < railEnd);
});

test("the dogs keep to open snow", () => {
  const r = new Descent(147, {}, undefined, course),
    [mother] = course.company;
  assert.ok(mateAt(mother, 0) - 0 < 25);
  for (const m of course.company)
  for (let z = m.way[0].z; z <= m.way.at(-1).z; z += 0.5) {
    const x = wayAt(m, z),
      [left, right] = alpenLane(z);
    assert.ok(x > left + 1 && x < right - 1, `${x} ${z}`);
    for (const o of r.obstacles) assert.ok(Math.hypot(o.x - x, o.z - z) > o.radius + 1.3, `${x} ${z}`);
  }
});
