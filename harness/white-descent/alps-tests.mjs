// ALPEN BAHN (alpen-bahn.ts), the first trial course of the world tour. It is
// not in the list of courses yet, so it is checked here on its own.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, courses, alpenBahn: course, alpenLane, BRIDGE, railX, railUp, railEnd, railY, trainFront, wayAt, mateAt } = core;

test("it is a trial: the game does not list it yet, and no listed course has a fence or a railway", () => {
  assert.ok(!courses.includes(course));
  for (const c of courses) assert.deepEqual([c.lane, c.railway], [undefined, undefined], c.id);
});

test("every line comes to the finish without a fall, the clean ones in about half a minute", () => {
  for (const seed of [147, 23, 9001])
    for (const name of Object.keys(lines)) {
      const o = ride(course, seed, name);
      assert.ok(o.finished, `${name} ${seed}`);
      if (["fast", "safe", "straight", "tuck"].includes(name)) assert.equal(o.falls + o.strikes, 0, JSON.stringify(o));
      if (seed === 147) console.log(o.line, o.score, "missed", o.missed, "falls", o.falls, "strikes", o.strikes, "air", o.air);
    }
  const fast = ride(course, 147, "fast");
  // Straight down the middle is not enough: the gates have to be skied.
  assert.ok(ride(course, 147, "tuck").missed >= 5);
  assert.ok(fast.missed === 0 && fast.time > 26 && fast.time < 36, JSON.stringify(fast));
});

test("no skier gets through the fence on to the railway, or is stopped by it", () => {
  for (const steer of [-1, 1]) {
    const r = new Descent(147, {}, undefined, course);
    r.start();
    while (r.phase === "skiing" && r.tick < 240 * 90) {
      r.step({ steer, tuck: true, brake: false });
      const [left, right] = alpenLane(r.z);
      assert.ok(r.x >= left - 1e-9 && r.x <= right + 1e-9, `${r.x} ${r.z}`);
      // Clear of the train, and of the piers and pillars under it.
      const under = r.z > BRIDGE.from && r.z < BRIDGE.to && railUp(r.z) > 7;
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

test("the dog keeps to open snow", () => {
  const r = new Descent(147, {}, undefined, course),
    [m] = course.company;
  assert.ok(mateAt(m, 0) - 0 < 25);
  for (let z = m.way[0].z; z <= m.way.at(-1).z; z += 0.5) {
    const x = wayAt(m, z),
      [left, right] = alpenLane(z);
    assert.ok(x > left + 1 && x < right - 1, `${x} ${z}`);
    for (const o of r.obstacles) assert.ok(Math.hypot(o.x - x, o.z - z) > o.radius + 1.3, `${x} ${z}`);
  }
});
