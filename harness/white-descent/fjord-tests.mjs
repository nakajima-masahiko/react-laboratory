// FJORD RUN (fjord-run.ts), the trial of the third course of the world tour.
// It is not in the list of courses yet, so it is checked on its own.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, courses, fjordRun: course, fjordLane, RACK, QUAY, whaleAt, wayAt } = core;

test("it is a trial: the game does not list it yet", () => {
  assert.ok(!courses.includes(course) && course.world);
});

test("every line comes to the finish, the clean ones without a fall in about half a minute", () => {
  for (const seed of [147, 23, 9001])
    for (const name of Object.keys(lines)) {
      const o = ride(course, seed, name);
      assert.ok(o.finished, `${name} ${seed}`);
      if (["fast", "safe"].includes(name)) assert.equal(o.falls + o.strikes + o.missed, 0, JSON.stringify(o));
    }
  const { time } = ride(course, 147, "fast");
  assert.ok(time > 28 && time < 36, String(time));
});

test("the ropes keep one on the ridge, between the posts of the rack and above the sea", () => {
  for (const steer of [-1, 1]) {
    const r = new Descent(147, {}, undefined, course);
    r.start();
    while (r.phase === "skiing" && r.tick < 240 * 90) {
      r.step({ steer, tuck: false, brake: false });
      const [left, right] = fjordLane(r.z);
      assert.ok(r.x >= left - 1e-9 && r.x <= right + 1e-9);
      if (r.z > RACK.from && r.z < RACK.to) assert.ok(Math.abs(r.x) <= RACK.half + 0.1, `${r.x} ${r.z}`);
      assert.ok(r.ground(r.x, r.z) > 2, String(r.z));
    }
    assert.equal(r.phase, "finished");
  }
  // The land ends in the sea on every side.
  const r = new Descent(147, {}, undefined, course);
  for (let z = 0; z < QUAY; z += 20) for (const s of [-1, 1]) assert.ok(r.ground(s * 399, z) < 0, String(z));
  assert.ok(r.ground(0, QUAY + 10) < 0);
});

test("the eagle flies round every rock, and the whale leaps twice on the way", () => {
  const r = new Descent(147, {}, undefined, course),
    [m] = course.company;
  for (let z = m.way[0].z; z <= m.way.at(-1).z; z += 0.5) for (const o of r.obstacles) assert.ok(Math.hypot(o.x - wayAt(m, z), o.z - z) > o.radius + 2.5, `${z}`);
  let leaps = 0;
  for (let z = 0; z < course.length + 20; z++) if (whaleAt(z) >= 0.5 && whaleAt(z - 1) < 0.5) leaps++;
  assert.equal(leaps, 2);
});
