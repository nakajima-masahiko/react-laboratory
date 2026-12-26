// PRAYER RIDGE (prayer-ridge.ts), the fourth course of the world tour.
import test from "node:test";
import assert from "node:assert/strict";
import { core, lines, ride } from "./course-lines.mjs";

const { Descent, courses, prayerRidge: course, ridgeLane, ridgeX, STUPA, CARAVAN, WHEELS, icicles, piles, wayAt } = core;

test("the game lists it with the world tour, and its scenery is on no other course", () => {
  assert.ok(courses.includes(course) && course.world && !course.secret);
  for (const o of courses) assert.equal(Boolean(o.himal), o === course, o.id);
});

test("every line comes to the finish, the clean ones without a fall in about 55 seconds", () => {
  for (const seed of [147, 23, 9001])
    for (const name of Object.keys(lines)) {
      const o = ride(course, seed, name);
      assert.ok(o.finished, `${name} ${seed}`);
      if (["fast", "safe"].includes(name)) assert.equal(o.falls + o.strikes + o.missed, 0, JSON.stringify(o));
    }
  const { time } = ride(course, 147, "fast");
  assert.ok(time > 50 && time < 60, String(time));
});

test("the ropes keep one on the crest, off the stupa and the yaks, and above the clouds", () => {
  for (const steer of [-1, 1]) {
    const r = new Descent(147, {}, undefined, course);
    r.start();
    while (r.phase === "skiing" && r.tick < 240 * 90) {
      r.step({ steer, tuck: false, brake: false });
      const [left, right] = ridgeLane(r.z);
      assert.ok(r.x >= left - 1e-9 && r.x <= right + 1e-9);
      if (Math.abs(r.z - STUPA.z) < 6) assert.ok(r.x - ridgeX(r.z) < STUPA.off - 4.4, `${r.x} ${r.z}`);
      if (Math.abs(r.z - CARAVAN.z) < 40) assert.ok(r.x - ridgeX(r.z) > CARAVAN.off + 1.5, `${r.x} ${r.z}`);
      assert.ok(r.ground(r.x, r.z) > 50, String(r.z));
    }
    assert.equal(r.phase, "finished");
  }
  // The mountain goes down into the clouds on every side.
  const r = new Descent(147, {}, undefined, course);
  for (let z = 0; z < course.length; z += 20) for (const s of [-1, 1]) assert.ok(r.ground(ridgeX(z) + s * 400, z) < -8, String(z));
});

test("the calf and the yeti go round all that stands on the way and stay on the crest", () => {
  const r = new Descent(147, {}, undefined, course);
  for (const m of course.company) for (let z = m.way[0].z; z <= m.way.at(-1).z; z += 0.5) {
    for (const o of r.obstacles) assert.ok(Math.hypot(o.x - wayAt(m, z), o.z - z) > o.radius + 1.2, `${m.kind} ${z}`);
    const [left, right] = ridgeLane(z);
    assert.ok(wayAt(m, z) > left + 1 && wayAt(m, z) < right - 1, `lane ${z}`);
  }
});

test("the ice and the piles of the camp leave a way round, and the ropes keep one off the wheels", () => {
  const r = new Descent(147, {}, undefined, course);
  for (const c of [...icicles, ...piles]) {
    const o = r.obstacles.find((o) => o.x === c.x && o.z === c.z),
      [left, right] = ridgeLane(c.z);
    assert.ok(o && Math.max(c.x - o.radius - left, right - c.x - o.radius) >= 7.5, String(c.z));
  }
  for (let z = WHEELS.from; z <= WHEELS.to; z++) for (const edge of ridgeLane(z)) assert.ok(Math.abs(edge - ridgeX(z)) < WHEELS.off - 1.3, String(z));
});
